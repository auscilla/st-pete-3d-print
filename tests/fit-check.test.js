import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONFIG } from "../js/config.js";
import { checkBuildVolumeFit } from "../js/fit-check.js";

describe("P2S build volume fit check", () => {
  it("accepts a part that fits in the uploaded orientation", () => {
    const result = checkBuildVolumeFit({ sizeX: 20, sizeY: 30, sizeZ: 40 });
    assert.equal(result.fits, true);
    assert.equal(result.fitsDirectly, true);
    assert.equal(result.rotationNeeded, false);
    assert.deepEqual(result.overageMm, { x: 0, y: 0, z: 0 });
    assert.deepEqual(CONFIG.printer.buildVolumeMm, [256, 256, 256]);
  });

  it("accepts a part that needs an axis permutation on a shorter Z envelope", () => {
    // P2S is cubic, so axis permutation is redundant there. The checker still
    // supports a shorter Z limit so rotation-to-fit remains testable.
    const result = checkBuildVolumeFit(
      { sizeX: 40, sizeY: 40, sizeZ: 250 },
      { buildVolumeMm: [256, 256, 200] },
    );
    assert.equal(result.fitsDirectly, false);
    assert.equal(result.fits, true);
    assert.equal(result.fitsWithAxisRotation, true);
    assert.equal(result.rotationNeeded, true);
    assert.equal(result.overageMm.z, 50);
  });

  it("accepts a long slender part that needs diagonal XY rotation", () => {
    const result = checkBuildVolumeFit({ sizeX: 300, sizeY: 40, sizeZ: 20 });
    assert.equal(result.fitsDirectly, false);
    assert.equal(result.fits, true);
    assert.equal(result.rotationNeeded, true);
    assert.equal(result.fitsWithDiagonalRotation, true);
    assert.equal(result.overageMm.x, 44);
    assert.match(result.message, /diagonal/i);
  });

  it("rejects an oversized part with exact millimetre overage on X, Y, and Z", () => {
    const result = checkBuildVolumeFit({ sizeX: 300, sizeY: 270, sizeZ: 260 });
    assert.equal(result.fits, false);
    assert.equal(result.orientation, "oversize");
    assert.equal(result.overageMm.x, 44);
    assert.equal(result.overageMm.y, 14);
    assert.equal(result.overageMm.z, 4);
    assert.match(result.message, /44/);
    assert.match(result.message, /14/);
    assert.match(result.message, /4/);
    assert.match(result.message, /256/);
  });
});
