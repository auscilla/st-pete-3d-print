/**
 * Client- and Node-safe STL parser.
 * Supports binary STL and ASCII STL. Volume uses signed tetrahedra:
 *   V = Σ v1 · (v2 × v3) / 6
 * Absolute value is taken so inverted winding still yields a positive volume.
 */

import { CONFIG } from "./config.js";

export class StlParseError extends Error {
  constructor(message, code = "STL_PARSE_ERROR") {
    super(message);
    this.name = "StlParseError";
    this.code = code;
  }
}

const BINARY_HEADER_BYTES = 80;
const BINARY_COUNT_BYTES = 4;
const BINARY_TRIANGLE_BYTES = 50;
const MIN_BINARY_BYTES = BINARY_HEADER_BYTES + BINARY_COUNT_BYTES;

export function parseStl(input, options = {}) {
  const bytes = toUint8Array(input);
  const minVolumeMm3 = options.minVolumeMm3 ?? CONFIG.quote.minVolumeMm3;

  if (bytes.byteLength === 0) {
    throw new StlParseError(
      "This file is empty. Upload a binary or ASCII .stl mesh with triangle data.",
      "EMPTY_FILE",
    );
  }

  const looksAscii = startsWithSolid(bytes) || looksLikeAsciiStl(bytes);
  const binaryInfo = inspectBinaryLayout(bytes);

  let parsed;
  if (binaryInfo.exactMatch) {
    parsed = parseBinaryStl(bytes, binaryInfo.triangleCount);
  } else if (looksAscii) {
    parsed = parseAsciiStl(bytes);
  } else if (binaryInfo.truncated && looksBinaryish(bytes)) {
    throw new StlParseError(
      `This binary STL is truncated. The header lists ${binaryInfo.triangleCount} triangles, but the file ends early.`,
      "TRUNCATED_FILE",
    );
  } else if (binaryInfo.emptyMesh) {
    throw new StlParseError(
      "This STL contains no triangles. Re-export the model as a closed mesh and try again.",
      "NO_TRIANGLES",
    );
  } else if (binaryInfo.plausible) {
    parsed = parseBinaryStl(bytes, binaryInfo.triangleCount);
  } else if (bytes.byteLength < MIN_BINARY_BYTES) {
    throw new StlParseError(
      "This file is too small to be a valid STL. It may be truncated or not an STL at all.",
      "TRUNCATED_FILE",
    );
  } else {
    throw new StlParseError(
      "This file is not a readable binary or ASCII STL. Export a standard .stl from your CAD tool and try again.",
      "NOT_STL",
    );
  }

  if (parsed.triangleCount === 0) {
    throw new StlParseError(
      "This STL contains no triangles. Re-export the model as a closed mesh and try again.",
      "NO_TRIANGLES",
    );
  }

  const stats = computeMeshStats(parsed.triangles);
  if (!(stats.volumeMm3 >= minVolumeMm3)) {
    throw new StlParseError(
      "This STL has zero (or near-zero) volume. Upload a closed solid mesh, not a flat surface or empty shell.",
      "ZERO_VOLUME",
    );
  }

  return {
    format: parsed.format,
    triangleCount: parsed.triangleCount,
    triangles: parsed.triangles,
    volumeMm3: stats.volumeMm3,
    volumeCm3: stats.volumeCm3,
    boundingBox: stats.boundingBox,
  };
}

export function computeMeshStats(triangles) {
  let signedVolumeMm3 = 0;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const tri of triangles) {
    const [ax, ay, az] = tri.v1;
    const [bx, by, bz] = tri.v2;
    const [cx, cy, cz] = tri.v3;

    signedVolumeMm3 += signedTetrahedronVolume(ax, ay, az, bx, by, bz, cx, cy, cz);

    minX = Math.min(minX, ax, bx, cx);
    minY = Math.min(minY, ay, by, cy);
    minZ = Math.min(minZ, az, bz, cz);
    maxX = Math.max(maxX, ax, bx, cx);
    maxY = Math.max(maxY, ay, by, cy);
    maxZ = Math.max(maxZ, az, bz, cz);
  }

  const volumeMm3 = roundTo(Math.abs(signedVolumeMm3), 6);
  return {
    signedVolumeMm3,
    volumeMm3,
    volumeCm3: roundTo(volumeMm3 / 1000, 6),
    boundingBox: {
      minX,
      minY,
      minZ,
      maxX,
      maxY,
      maxZ,
      sizeX: roundTo(maxX - minX, 6),
      sizeY: roundTo(maxY - minY, 6),
      sizeZ: roundTo(maxZ - minZ, 6),
    },
  };
}

export function signedTetrahedronVolume(ax, ay, az, bx, by, bz, cx, cy, cz) {
  // v1 · (v2 × v3) / 6
  const crossX = by * cz - bz * cy;
  const crossY = bz * cx - bx * cz;
  const crossZ = bx * cy - by * cx;
  return (ax * crossX + ay * crossY + az * crossZ) / 6;
}

function parseBinaryStl(bytes, triangleCount) {
  const expected = MIN_BINARY_BYTES + triangleCount * BINARY_TRIANGLE_BYTES;
  if (bytes.byteLength < expected) {
    throw new StlParseError(
      `This binary STL is truncated. The header lists ${triangleCount} triangles, but the file ends early.`,
      "TRUNCATED_FILE",
    );
  }
  if (triangleCount === 0) {
    throw new StlParseError(
      "This STL contains no triangles. Re-export the model as a closed mesh and try again.",
      "NO_TRIANGLES",
    );
  }
  if (triangleCount < 0 || !Number.isFinite(triangleCount)) {
    throw new StlParseError(
      "This binary STL has an invalid triangle count in its header.",
      "CORRUPT_FILE",
    );
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triangles = new Array(triangleCount);
  let offset = MIN_BINARY_BYTES;

  for (let i = 0; i < triangleCount; i += 1) {
    const nx = view.getFloat32(offset, true);
    const ny = view.getFloat32(offset + 4, true);
    const nz = view.getFloat32(offset + 8, true);
    const v1 = [
      view.getFloat32(offset + 12, true),
      view.getFloat32(offset + 16, true),
      view.getFloat32(offset + 20, true),
    ];
    const v2 = [
      view.getFloat32(offset + 24, true),
      view.getFloat32(offset + 28, true),
      view.getFloat32(offset + 32, true),
    ];
    const v3 = [
      view.getFloat32(offset + 36, true),
      view.getFloat32(offset + 40, true),
      view.getFloat32(offset + 44, true),
    ];
    offset += BINARY_TRIANGLE_BYTES;

    if (![nx, ny, nz, ...v1, ...v2, ...v3].every(Number.isFinite)) {
      throw new StlParseError(
        `This binary STL is corrupt: triangle ${i + 1} contains a non-numeric coordinate.`,
        "CORRUPT_FILE",
      );
    }

    triangles[i] = { normal: [nx, ny, nz], v1, v2, v3 };
  }

  return { format: "binary", triangleCount, triangles };
}

function parseAsciiStl(bytes) {
  const text = decodeAscii(bytes);
  const vertexPattern =
    /vertex\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/gi;

  const vertices = [];
  let match;
  while ((match = vertexPattern.exec(text)) !== null) {
    const x = Number(match[1]);
    const y = Number(match[2]);
    const z = Number(match[3]);
    if (![x, y, z].every(Number.isFinite)) {
      throw new StlParseError(
        "This ASCII STL is corrupt: a vertex coordinate is not a finite number.",
        "CORRUPT_FILE",
      );
    }
    vertices.push([x, y, z]);
  }

  if (vertices.length === 0) {
    if (/facet|solid|endsolid/i.test(text)) {
      throw new StlParseError(
        "This ASCII STL has no vertex data. The file looks incomplete or corrupt.",
        "CORRUPT_FILE",
      );
    }
    throw new StlParseError(
      "This file is not a readable binary or ASCII STL. Export a standard .stl from your CAD tool and try again.",
      "NOT_STL",
    );
  }

  if (vertices.length % 3 !== 0) {
    throw new StlParseError(
      "This ASCII STL is truncated or corrupt: vertices are not grouped into complete triangles.",
      "TRUNCATED_FILE",
    );
  }

  const triangleCount = vertices.length / 3;
  const triangles = new Array(triangleCount);
  for (let i = 0; i < triangleCount; i += 1) {
    triangles[i] = {
      normal: [0, 0, 0],
      v1: vertices[i * 3],
      v2: vertices[i * 3 + 1],
      v3: vertices[i * 3 + 2],
    };
  }

  return { format: "ascii", triangleCount, triangles };
}

function inspectBinaryLayout(bytes) {
  if (bytes.byteLength < MIN_BINARY_BYTES) {
    return { exactMatch: false, plausible: false, triangleCount: 0 };
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triangleCount = view.getUint32(BINARY_HEADER_BYTES, true);
  const expected = MIN_BINARY_BYTES + triangleCount * BINARY_TRIANGLE_BYTES;
  const exactMatch = triangleCount > 0 && expected === bytes.byteLength;
  const truncated = triangleCount > 0 && expected > bytes.byteLength && triangleCount < 50_000_000;
  const emptyMesh = bytes.byteLength === MIN_BINARY_BYTES && triangleCount === 0;
  const plausible =
    triangleCount > 0 &&
    expected <= bytes.byteLength &&
    expected >= MIN_BINARY_BYTES &&
    triangleCount < 50_000_000;
  return { exactMatch, truncated, emptyMesh, plausible, triangleCount, expected };
}

function looksBinaryish(bytes) {
  const start = Math.min(bytes.byteLength, 84);
  const end = Math.min(bytes.byteLength, 256);
  let suspicious = 0;
  for (let i = start; i < end; i += 1) {
    const value = bytes[i];
    if (value === 0 || value > 126) suspicious += 1;
  }
  return suspicious >= 4 || end === start;
}

function looksLikeAsciiStl(bytes) {
  const sample = decodeAscii(bytes.subarray(0, Math.min(bytes.byteLength, 512))).toLowerCase();
  return sample.includes("facet") && sample.includes("vertex");
}

function startsWithSolid(bytes) {
  const sample = decodeAscii(bytes.subarray(0, Math.min(bytes.byteLength, 80)))
    .replace(/^\uFEFF/, "")
    .trimStart()
    .slice(0, 5)
    .toLowerCase();
  return sample === "solid";
}

function decodeAscii(bytes) {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function roundTo(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  if (typeof input === "string") {
    return new TextEncoder().encode(input);
  }
  throw new StlParseError(
    "No STL data was provided. Choose a .stl file and try again.",
    "EMPTY_FILE",
  );
}
