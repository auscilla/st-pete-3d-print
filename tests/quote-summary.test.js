import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateQuote } from "../js/pricing.js";
import { buildQuoteSummary } from "../js/quote-summary.js";

const fitResult = {
  fits: true,
  rotationNeeded: false,
  message: "Fits P2S bed",
};

describe("quote summary pricing copy", () => {
  it("keeps the standard material-plus-markup summary when friend pricing is off", () => {
    const quote = calculateQuote({
      meshVolumeCm3: 8,
      materialId: "pla",
      presetId: "standard",
    });
    const summary = buildQuoteSummary({
      filename: "cube.stl",
      fitResult,
      quote,
      customer: { promoCode: "FRIEND" },
    });

    assert.match(summary, /Instant quote \(material \+ 150% markup\)/);
    assert.match(summary, /Markup \(150%\):/);
    assert.match(summary, /Promo code: FRIEND/);
    assert.doesNotMatch(summary, /Friend pricing applied/);
    assert.match(summary, new RegExp(`Instant quote total: \\${quote.display.totalQuoteFormatted}`));
  });

  it("records material-only friend pricing in the copied summary", () => {
    const quote = calculateQuote({
      meshVolumeCm3: 8,
      materialId: "pla",
      presetId: "standard",
      friendPricing: true,
    });
    const summary = buildQuoteSummary({
      filename: "cube.stl",
      fitResult,
      quote,
      customer: { promoCode: "AUSTIN" },
      stlAttached: true,
    });

    assert.match(summary, /Instant quote \(friend pricing: material cost only\)/);
    assert.match(summary, /Markup: \$0\.00 \(waived\)/);
    assert.match(summary, /Promo code: AUSTIN/);
    assert.match(summary, /Friend pricing applied: material cost only\./);
    assert.match(summary, /uploaded \.stl is attached/);
    assert.match(summary, new RegExp(`Instant quote total: \\${quote.display.materialCostFormatted}`));
    assert.doesNotMatch(summary, /friend of|personal/i);
  });
});
