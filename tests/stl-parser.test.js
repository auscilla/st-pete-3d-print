import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseStl, StlParseError } from "../js/stl-parser.js";
import {
  cubeTriangles,
  encodeAsciiStl,
  encodeBinaryStl,
} from "./helpers/stl-fixtures.js";

describe("binary STL parsing", () => {
  it("computes exact volume and bounding box for a 20 mm cube", () => {
    const buffer = encodeBinaryStl(cubeTriangles(20));
    const result = parseStl(buffer);

    assert.equal(result.format, "binary");
    assert.equal(result.triangleCount, 12);
    assert.equal(result.volumeCm3, 8);
    assert.equal(result.volumeMm3, 8000);
    assert.equal(result.boundingBox.sizeX, 20);
    assert.equal(result.boundingBox.sizeY, 20);
    assert.equal(result.boundingBox.sizeZ, 20);
  });

  it("still reports positive volume when triangle winding is inverted", () => {
    const buffer = encodeBinaryStl(cubeTriangles(20, [0, 0, 0], true));
    const result = parseStl(buffer);
    assert.equal(result.volumeCm3, 8);
  });
});

describe("ASCII STL parsing", () => {
  it("computes exact volume and bounding box for a 20 mm cube", () => {
    const ascii = encodeAsciiStl(cubeTriangles(20));
    const result = parseStl(ascii);

    assert.equal(result.format, "ascii");
    assert.equal(result.triangleCount, 12);
    assert.equal(result.volumeCm3, 8);
    assert.equal(result.boundingBox.sizeX, 20);
    assert.equal(result.boundingBox.sizeY, 20);
    assert.equal(result.boundingBox.sizeZ, 20);
  });

  it("handles inverted ASCII normals/winding", () => {
    const ascii = encodeAsciiStl(cubeTriangles(20, [0, 0, 0], true), "inverted");
    const result = parseStl(ascii);
    assert.equal(result.format, "ascii");
    assert.equal(result.volumeCm3, 8);
    assert.equal(result.boundingBox.sizeX, 20);
  });
});

describe("invalid STL rejection", () => {
  it("rejects empty files", () => {
    assert.throws(() => parseStl(new ArrayBuffer(0)), (error) => {
      assert.equal(error instanceof StlParseError, true);
      assert.equal(error.code, "EMPTY_FILE");
      assert.match(error.message, /empty/i);
      return true;
    });
  });

  it("rejects non-STL text", () => {
    assert.throws(() => parseStl("this is not an stl file, just a note about printing"), (error) => {
      assert.equal(error instanceof StlParseError, true);
      assert.match(error.message, /not a readable|too small|truncated/i);
      return true;
    });
  });

  it("rejects truncated binary STL data", () => {
    const full = new Uint8Array(encodeBinaryStl(cubeTriangles(20)));
    const truncated = full.subarray(0, 120);
    assert.throws(() => parseStl(truncated), (error) => {
      assert.equal(error instanceof StlParseError, true);
      assert.equal(error.code, "TRUNCATED_FILE");
      assert.match(error.message, /truncated/i);
      return true;
    });
  });

  it("rejects corrupt ASCII STL with incomplete vertices", () => {
    const corrupt = `solid bad
  facet normal 0 0 0
    outer loop
      vertex 0 0 0
      vertex 1 0 0
    endloop
  endfacet
endsolid bad`;
    assert.throws(() => parseStl(corrupt), (error) => {
      assert.equal(error instanceof StlParseError, true);
      assert.match(error.message, /truncated|corrupt|vertex/i);
      return true;
    });
  });

  it("rejects zero-volume meshes", () => {
    const flat = encodeAsciiStl([
      { v1: [0, 0, 0], v2: [10, 0, 0], v3: [10, 10, 0] },
      { v1: [0, 0, 0], v2: [10, 10, 0], v3: [0, 10, 0] },
    ]);
    assert.throws(() => parseStl(flat), (error) => {
      assert.equal(error instanceof StlParseError, true);
      assert.equal(error.code, "ZERO_VOLUME");
      assert.match(error.message, /zero/i);
      return true;
    });
  });
});
