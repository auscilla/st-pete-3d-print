/** Generate known STL meshes for parser tests. Units are millimetres. */

export function cubeTriangles(size = 20, origin = [0, 0, 0], invert = false) {
  const [ox, oy, oz] = origin;
  const s = size;
  const v = [
    [ox, oy, oz],
    [ox + s, oy, oz],
    [ox + s, oy + s, oz],
    [ox, oy + s, oz],
    [ox, oy, oz + s],
    [ox + s, oy, oz + s],
    [ox + s, oy + s, oz + s],
    [ox, oy + s, oz + s],
  ];

  const faces = [
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
    [4, 5, 6, 7],
    [0, 3, 2, 1],
  ];

  const triangles = [];
  for (const [a, b, c, d] of faces) {
    triangles.push(makeTri(v[a], v[b], v[c], invert));
    triangles.push(makeTri(v[a], v[c], v[d], invert));
  }
  return triangles;
}

export function boxTriangles(sizeX, sizeY, sizeZ, invert = false) {
  const triangles = cubeTriangles(1, [0, 0, 0], invert);
  return triangles.map((tri) => ({
    normal: tri.normal,
    v1: [tri.v1[0] * sizeX, tri.v1[1] * sizeY, tri.v1[2] * sizeZ],
    v2: [tri.v2[0] * sizeX, tri.v2[1] * sizeY, tri.v2[2] * sizeZ],
    v3: [tri.v3[0] * sizeX, tri.v3[1] * sizeY, tri.v3[2] * sizeZ],
  }));
}

export function encodeBinaryStl(triangles, headerText = "st-pete-3d-print test") {
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const header = new TextEncoder().encode(headerText);
  bytes.set(header.subarray(0, 80), 0);
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (const tri of triangles) {
    writeVec(view, offset, tri.normal ?? [0, 0, 0]);
    writeVec(view, offset + 12, tri.v1);
    writeVec(view, offset + 24, tri.v2);
    writeVec(view, offset + 36, tri.v3);
    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }
  return buffer;
}

export function encodeAsciiStl(triangles, name = "cube") {
  const lines = [`solid ${name}`];
  for (const tri of triangles) {
    const n = tri.normal ?? [0, 0, 0];
    lines.push(`  facet normal ${n[0]} ${n[1]} ${n[2]}`);
    lines.push("    outer loop");
    lines.push(`      vertex ${tri.v1[0]} ${tri.v1[1]} ${tri.v1[2]}`);
    lines.push(`      vertex ${tri.v2[0]} ${tri.v2[1]} ${tri.v2[2]}`);
    lines.push(`      vertex ${tri.v3[0]} ${tri.v3[1]} ${tri.v3[2]}`);
    lines.push("    endloop");
    lines.push("  endfacet");
  }
  lines.push(`endsolid ${name}`);
  return lines.join("\n");
}

function makeTri(v1, v2, v3, invert) {
  if (invert) {
    return { normal: [0, 0, 0], v1, v2: v3, v3: v2 };
  }
  return { normal: [0, 0, 0], v1, v2, v3 };
}

function writeVec(view, offset, vec) {
  view.setFloat32(offset, vec[0], true);
  view.setFloat32(offset + 4, vec[1], true);
  view.setFloat32(offset + 8, vec[2], true);
}
