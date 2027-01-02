import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONFIG, headFrameSrc } from "../js/config.js";

describe("head viewer frames", () => {
  it("expects 24 zero-padded webp frames in images/head", () => {
    assert.equal(CONFIG.headViewer.frameCount, 24);
    assert.equal(headFrameSrc(0), "images/head/frame-00.webp");
    assert.equal(headFrameSrc(9), "images/head/frame-09.webp");
    assert.equal(headFrameSrc(23), "images/head/frame-23.webp");
    assert.equal(headFrameSrc(24), "images/head/frame-00.webp");
    assert.equal(headFrameSrc(-1), "images/head/frame-23.webp");
  });
});
