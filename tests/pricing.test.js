import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONFIG, getPriceMultiplier } from "../js/config.js";
import { calculateQuote } from "../js/pricing.js";

describe("transparent 150% markup pricing", () => {
  it("uses markupPercent 150 and a 2.5× price multiplier", () => {
    assert.equal(CONFIG.markupPercent, 150);
    assert.equal(getPriceMultiplier(), 2.5);
  });

  it("applies materialCost + 150% markup = 2.5 × materialCost for every material and preset", () => {
    const meshVolumeCm3 = 8;

    for (const material of CONFIG.materials) {
      for (const preset of CONFIG.presets) {
        const quote = calculateQuote({
          meshVolumeCm3,
          materialId: material.id,
          presetId: preset.id,
        });

        const effectiveVolumeCm3 = meshVolumeCm3 * preset.effectiveFillFactor;
        const weightGrams = effectiveVolumeCm3 * material.densityGPerCm3;
        const materialCost = (weightGrams / 1000) * material.costPerKg;
        const markupAmount = materialCost * 1.5;
        const totalQuote = materialCost + markupAmount;

        assert.equal(quote.effectiveVolumeCm3, effectiveVolumeCm3);
        assert.equal(quote.weightGrams, weightGrams);
        assert.ok(Math.abs(quote.materialCost - materialCost) < 1e-12);
        assert.ok(Math.abs(quote.markupAmount - markupAmount) < 1e-12);
        assert.ok(Math.abs(quote.totalQuote - totalQuote) < 1e-12);
        assert.ok(Math.abs(quote.totalQuote - 2.5 * quote.materialCost) < 1e-12);
        assert.ok(Math.abs(quote.markupAmount - quote.materialCost * 1.5) < 1e-12);
        assert.equal(quote.markupPercent, 150);
        assert.equal(quote.priceMultiplier, 2.5);
      }
    }
  });
});
