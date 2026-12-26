import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONFIG, getPriceMultiplier } from "../js/config.js";
import { calculateQuote, formatUsdFromCents } from "../js/pricing.js";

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

  it("keeps displayed cents consistent across materials, presets, and fractional volumes", () => {
    const volumes = [
      0.013, 0.37, 0.505, 1.005, 1.015, 2.5, 3.333, 7.125, 8, 8.001, 12.345, 19.995, 42.42, 99.99,
    ];

    let combinations = 0;
    for (const meshVolumeCm3 of volumes) {
      for (const material of CONFIG.materials) {
        for (const preset of CONFIG.presets) {
          const quote = calculateQuote({
            meshVolumeCm3,
            materialId: material.id,
            presetId: preset.id,
          });
          const { display } = quote;
          combinations += 1;

          assert.equal(display.totalCents, Math.round(quote.totalQuote * 100));
          assert.equal(display.materialCents, Math.round(quote.materialCost * 100));
          assert.equal(display.markupCents, display.totalCents - display.materialCents);
          assert.equal(display.materialCents + display.markupCents, display.totalCents);
          assert.equal(display.materialCostFormatted, formatUsdFromCents(display.materialCents));
          assert.equal(display.markupAmountFormatted, formatUsdFromCents(display.markupCents));
          assert.equal(display.totalQuoteFormatted, formatUsdFromCents(display.totalCents));
        }
      }
    }

    assert.equal(combinations, volumes.length * CONFIG.materials.length * CONFIG.presets.length);
    assert.ok(combinations >= 105);
  });
});
