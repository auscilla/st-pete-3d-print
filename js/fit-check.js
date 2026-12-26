/**
 * Build-volume fit checks for the Bambu Lab P2S (256 × 256 × 256 mm).
 *
 * Checks, in order:
 *  1. Direct fit in the uploaded orientation
 *  2. Axis permutations (the part can be laid on a different face)
 *  3. Diagonal XY rotation for long slender parts
 *
 * A part fits the printer only if some orientation's axis-aligned bounding box
 * is within the build volume. Oversized parts report exact millimetre overage.
 */

import { CONFIG } from "./config.js";

const AXIS_PERMUTATIONS = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

export function checkBuildVolumeFit(boundingBox, options = {}) {
  const buildVolumeMm = options.buildVolumeMm ?? CONFIG.printer.buildVolumeMm;
  const epsilon = options.fitEpsilonMm ?? CONFIG.quote.fitEpsilonMm;
  const sizes = sizesFromBoundingBox(boundingBox);
  const [bedX, bedY, bedZ] = buildVolumeMm;

  const currentOverage = {
    x: overageMm(sizes[0], bedX, epsilon),
    y: overageMm(sizes[1], bedY, epsilon),
    z: overageMm(sizes[2], bedZ, epsilon),
  };
  const fitsDirectly =
    currentOverage.x === 0 && currentOverage.y === 0 && currentOverage.z === 0;

  const axisFit = findAxisAlignedFit(sizes, buildVolumeMm, epsilon);
  const diagonalFit = findDiagonalFit(sizes, buildVolumeMm, epsilon);

  const fits = Boolean(fitsDirectly || axisFit || diagonalFit);
  const fitsWithAxisRotation = Boolean(!fitsDirectly && axisFit);
  const fitsWithDiagonalRotation = Boolean(!fitsDirectly && !axisFit && diagonalFit);
  const rotationNeeded = fits && !fitsDirectly;

  let orientation = "direct";
  let message;
  if (fitsDirectly) {
    message = `Fits the P2S build volume of ${bedX} × ${bedY} × ${bedZ} mm in the uploaded orientation.`;
  } else if (fitsWithAxisRotation) {
    orientation = "axis-rotation";
    message = `Does not fit as uploaded, but fits the ${bedX} × ${bedY} × ${bedZ} mm P2S volume after rotating the part onto another face.`;
  } else if (fitsWithDiagonalRotation) {
    orientation = "diagonal-rotation";
    message = `Does not fit axis-aligned, but a long slender orientation fits the ${bedX} × ${bedY} × ${bedZ} mm P2S volume after diagonal XY rotation.`;
  } else {
    orientation = "oversize";
    message = buildOversizeMessage(sizes, currentOverage, buildVolumeMm);
  }

  return {
    fits,
    fitsDirectly,
    fitsWithAxisRotation,
    fitsWithDiagonalRotation,
    rotationNeeded,
    orientation,
    sizesMm: { x: sizes[0], y: sizes[1], z: sizes[2] },
    buildVolumeMm: { x: bedX, y: bedY, z: bedZ },
    overageMm: currentOverage,
    bestFit: diagonalFit || axisFit || (fitsDirectly ? { sizesMm: sizes, rotationDeg: 0 } : null),
    message,
  };
}

export function rectangleFitsSquare(width, height, square, epsilon = 0) {
  return Boolean(findRectangleRotation(width, height, square, square, epsilon));
}

function findAxisAlignedFit(sizes, buildVolumeMm, epsilon) {
  for (const perm of AXIS_PERMUTATIONS) {
    const oriented = [sizes[perm[0]], sizes[perm[1]], sizes[perm[2]]];
    if (
      oriented[0] <= buildVolumeMm[0] + epsilon &&
      oriented[1] <= buildVolumeMm[1] + epsilon &&
      oriented[2] <= buildVolumeMm[2] + epsilon
    ) {
      return { type: "axis", permutation: perm, sizesMm: oriented, rotationDeg: 0 };
    }
  }
  return null;
}

function findDiagonalFit(sizes, buildVolumeMm, epsilon) {
  // Choose each axis as vertical (Z). The remaining rectangle may rotate on the bed.
  for (let zAxis = 0; zAxis < 3; zAxis += 1) {
    const height = sizes[zAxis];
    if (height > buildVolumeMm[2] + epsilon) continue;
    const others = sizes.filter((_, index) => index !== zAxis);
    const rotation = findRectangleRotation(
      others[0],
      others[1],
      buildVolumeMm[0],
      buildVolumeMm[1],
      epsilon,
    );
    if (rotation) {
      return {
        type: "diagonal",
        zAxis,
        heightMm: height,
        rotationDeg: rotation.rotationDeg,
        bedFootprintMm: rotation.footprintMm,
      };
    }
  }
  return null;
}

function findRectangleRotation(width, height, bedX, bedY, epsilon) {
  if (width <= bedX + epsilon && height <= bedY + epsilon) {
    return { rotationDeg: 0, footprintMm: { x: width, y: height } };
  }
  if (width <= bedY + epsilon && height <= bedX + epsilon) {
    return { rotationDeg: 90, footprintMm: { x: height, y: width } };
  }

  let best = null;
  for (let step = 0; step <= 180; step += 1) {
    const deg = step * 0.5;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const footX = width * cos + height * sin;
    const footY = width * sin + height * cos;
    if (footX <= bedX + epsilon && footY <= bedY + epsilon) {
      const score = Math.max(footX / bedX, footY / bedY);
      if (!best || score < best.score) {
        best = {
          rotationDeg: deg,
          footprintMm: { x: footX, y: footY },
          score,
        };
      }
    }
  }
  return best;
}

function sizesFromBoundingBox(boundingBox) {
  if (Array.isArray(boundingBox)) {
    return boundingBox.map(Number);
  }
  if (boundingBox && typeof boundingBox === "object") {
    if ("sizeX" in boundingBox) {
      return [Number(boundingBox.sizeX), Number(boundingBox.sizeY), Number(boundingBox.sizeZ)];
    }
    if ("x" in boundingBox) {
      return [Number(boundingBox.x), Number(boundingBox.y), Number(boundingBox.z)];
    }
  }
  throw new Error("Bounding box must include sizeX/sizeY/sizeZ or x/y/z millimetre extents.");
}

function overageMm(size, limit, epsilon) {
  const extra = size - limit;
  return extra > epsilon ? extra : 0;
}

function buildOversizeMessage(sizes, overage, buildVolumeMm) {
  const axes = [
    ["X", overage.x, sizes[0]],
    ["Y", overage.y, sizes[1]],
    ["Z", overage.z, sizes[2]],
  ];
  const current = axes
    .filter(([, extra]) => extra > 0)
    .map(([axis, extra, size]) => `${axis} is ${formatMm(size)} mm (${formatMm(extra)} mm over ${buildVolumeMm[0]} mm)`);

  const sorted = [...sizes].sort((a, b) => b - a);
  const bestOverage = sorted
    .map((size, index) => overageMm(size, buildVolumeMm[index], 0))
    .filter((extra) => extra > 0);

  const currentText =
    current.length > 0
      ? `Uploaded orientation exceeds the bed: ${current.join("; ")}.`
      : "Uploaded orientation exceeds the P2S build volume.";

  const bestText =
    bestOverage.length > 0
      ? ` Even after rotation, the longest extents still overflow by ${bestOverage.map(formatMm).join(" mm, ")} mm.`
      : "";

  return `${currentText} This part cannot fit the ${buildVolumeMm.join(" × ")} mm Bambu Lab P2S volume in any checked orientation.${bestText} Standard quotes are blocked for oversized parts.`;
}

function formatMm(value) {
  return Number(value.toFixed(2)).toString();
}
