import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONFIG } from "../js/config.js";
import {
  buildZapierFields,
  buildZapierFormData,
  isZapierSuccess,
  postZapierForm,
  successStatusMessage,
} from "../js/form-delivery.js";
import { calculateQuote } from "../js/pricing.js";
import { buildQuoteSummary } from "../js/quote-summary.js";

const ZAPIER_ENDPOINT = "https://hooks.zapier.com/hooks/catch/4797279/9vQ7H6fyHnlg18vQ/";

describe("quote form delivery", () => {
  it("points the shop inbox at aaron@uscilla.com and the form at the Zapier hook", () => {
    assert.equal(CONFIG.business.contactEmail, "aaron@uscilla.com");
    assert.equal(CONFIG.business.formEndpoint, ZAPIER_ENDPOINT);
    assert.equal(CONFIG.business.formAttachmentMaxBytes, undefined);
  });

  it("builds the Zapier fields without an STL binary", () => {
    const quote = calculateQuote({
      meshVolumeCm3: 125,
      materialId: "pla",
      presetId: "standard",
      friendPricing: true,
    });
    const summary = buildQuoteSummary({
      filename: "cube.stl",
      fitResult: { fits: true, message: "Fits P2S bed" },
      quote,
      customer: { name: "Mina Park", email: "mina@example.com", promoCode: "AUSTIN" },
    });
    const fields = buildZapierFields({
      customer: {
        name: "Mina Park",
        email: "mina@example.com",
        phone: "7275550100",
        neededBy: "2027-01-10T12:00",
        notes: "Need it Friday",
        promoCode: "AUSTIN",
      },
      quote,
      parseResult: {
        volumeCm3: 125,
        boundingBox: { sizeX: 50, sizeY: 50, sizeZ: 50 },
      },
      filename: "cube.stl",
      quoteSummary: summary,
    });

    assert.deepEqual(Object.keys(fields), [
      "name",
      "email",
      "phone",
      "deadline",
      "notes",
      "promo_code",
      "friend_pricing",
      "material",
      "preset",
      "dimensions",
      "volume_cm3",
      "weight_g",
      "material_cost",
      "markup",
      "total",
      "quote_summary",
      "stl_filename",
    ]);
    assert.equal(fields.deadline, "2027-01-10T12:00");
    assert.equal(fields.promo_code, "AUSTIN");
    assert.equal(fields.friend_pricing, "yes");
    assert.equal(fields.material, "PLA");
    assert.equal(fields.preset, "Standard");
    assert.equal(fields.dimensions, "50 mm × 50 mm × 50 mm");
    assert.equal(fields.volume_cm3, "125");
    assert.equal(fields.material_cost, quote.display.materialCostFormatted);
    assert.equal(fields.markup, "$0.00 (waived)");
    assert.equal(fields.total, quote.display.totalQuoteFormatted);
    assert.equal(fields.stl_filename, "cube.stl");
    assert.match(fields.quote_summary, /Friend pricing applied: material cost only\./);
    assert.equal("stl" in fields, false);

    const payload = buildZapierFormData(fields);
    assert.equal(payload.get("stl_filename"), "cube.stl");
    assert.equal(payload.get("stl"), null);
  });

  it("treats any 2xx response or status success as a successful send", () => {
    assert.equal(isZapierSuccess({ status: 200 }, null), true);
    assert.equal(isZapierSuccess({ status: 204 }, { status: "error" }), true);
    assert.equal(isZapierSuccess({ status: 500 }, { status: "success" }), true);
    assert.equal(isZapierSuccess({ status: 400 }, { status: "error" }), false);
  });

  it("posts multipart FormData with no custom headers and never calls the live hook", async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
      calls.push({ url, options });
      return {
        status: 200,
        async json() {
          return { status: "success", id: "mock-request" };
        },
      };
    };

    const fields = buildZapierFields({
      customer: { name: "Mina Park", email: "mina@example.com" },
      filename: "cube.stl",
      quoteSummary: "summary",
    });
    const result = await postZapierForm({
      endpoint: ZAPIER_ENDPOINT,
      fields,
      fetchImpl,
    });

    assert.equal(result.ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, ZAPIER_ENDPOINT);
    assert.equal(calls[0].options.method, "POST");
    assert.equal(calls[0].options.body instanceof FormData, true);
    assert.equal("headers" in calls[0].options, false);
    assert.equal(calls[0].options.body.get("email"), "mina@example.com");
    assert.equal(calls[0].options.body.get("stl_filename"), "cube.stl");
    assert.equal(calls[0].options.body.get("stl"), null);
  });

  it("uses a clear confirmation that includes the customer email", () => {
    assert.equal(
      successStatusMessage("mina@example.com"),
      "Thanks! Your rush quote request was sent. We'll follow up at mina@example.com shortly.",
    );
  });
});
