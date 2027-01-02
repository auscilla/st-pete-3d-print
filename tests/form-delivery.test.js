import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONFIG } from "../js/config.js";
import {
  buildQuoteSubject,
  canAttachStl,
  interpretFormResponse,
  successStatusMessage,
} from "../js/form-delivery.js";

describe("quote form delivery", () => {
  it("points the shop inbox and GForms AJAX endpoint at aaron@uscilla.com", () => {
    assert.equal(CONFIG.business.contactEmail, "aaron@uscilla.com");
    assert.equal(CONFIG.business.formEndpoint, "https://gforms.org/ajax/aaron@uscilla.com");
    assert.equal(CONFIG.business.formAttachmentMaxBytes, 10 * 1024 * 1024);
  });

  it("builds the requested subject line from the customer name", () => {
    assert.equal(
      buildQuoteSubject("Mina Park"),
      "New St. Pete 3D Print quote request - Mina Park",
    );
    assert.equal(buildQuoteSubject("  "), "New St. Pete 3D Print quote request - customer");
  });

  it("attaches an STL only when it is within the 10 MB GForms limit", () => {
    assert.equal(canAttachStl({ size: 1024 }), true);
    assert.equal(canAttachStl({ size: 10 * 1024 * 1024 }), true);
    assert.equal(canAttachStl({ size: 10 * 1024 * 1024 + 1 }), false);
    assert.equal(canAttachStl(null), false);
  });

  it("treats a successful send and a pending activation as received", () => {
    assert.deepEqual(interpretFormResponse({ success: true, message: "ok" }), {
      ok: true,
      activation: false,
      message: "ok",
    });
    assert.equal(interpretFormResponse({ success: false, activation: true }).ok, true);
    assert.equal(interpretFormResponse({ success: false, message: "nope" }).ok, false);
  });

  it("uses a clear confirmation after a successful send", () => {
    assert.match(successStatusMessage({ attached: true, activation: false }), /Rush request sent/);
    assert.match(successStatusMessage({ attached: false, activation: false }), /email the STL/);
  });
});
