import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONFIG, getPriceMultiplier } from "../js/config.js";
import { calculateQuote, formatUsdFromCents, resolvePromoCode } from "../js/pricing.js";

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

describe("friend promo code pricing", () => {
  it("treats AUSTIN as a case-insensitive material-only code", () => {
    assert.equal(CONFIG.friendPricingCode, "AUSTIN");
    assert.deepEqual(resolvePromoCode("AUSTIN"), { status: "applied", friendPricing: true });
    assert.deepEqual(resolvePromoCode("austin"), { status: "applied", friendPricing: true });
    assert.deepEqual(resolvePromoCode("  AuStIn  "), { status: "applied", friendPricing: true });
    assert.deepEqual(resolvePromoCode(""), { status: "empty", friendPricing: false });
    assert.deepEqual(resolvePromoCode("   "), { status: "empty", friendPricing: false });
    assert.deepEqual(resolvePromoCode("FRIEND"), { status: "invalid", friendPricing: false });
  });

  it("quotes material cost only when friend pricing is applied", () => {
    const meshVolumeCm3 = 8;
    const normal = calculateQuote({
      meshVolumeCm3,
      materialId: "pla",
      presetId: "standard",
    });
    const friend = calculateQuote({
      meshVolumeCm3,
      materialId: "pla",
      presetId: "standard",
      friendPricing: true,
    });

    assert.equal(normal.friendPricing, false);
    assert.equal(friend.friendPricing, true);
    assert.ok(Math.abs(friend.materialCost - normal.materialCost) < 1e-12);
    assert.equal(friend.markupPercent, 0);
    assert.equal(friend.markupAmount, 0);
    assert.equal(friend.priceMultiplier, 1);
    assert.ok(Math.abs(friend.totalQuote - friend.materialCost) < 1e-12);
    assert.ok(Math.abs(normal.totalQuote - 2.5 * normal.materialCost) < 1e-12);
    assert.equal(friend.display.markupCents, 0);
    assert.equal(friend.display.totalCents, friend.display.materialCents);
    assert.equal(friend.display.totalQuoteFormatted, friend.display.materialCostFormatted);
    assert.equal(normal.display.totalCents, Math.round(normal.totalQuote * 100));
  });

  it("leaves default quotes unchanged when friendPricing is omitted or false", () => {
    const omitted = calculateQuote({ meshVolumeCm3: 8, materialId: "petg", presetId: "strong" });
    const explicitFalse = calculateQuote({
      meshVolumeCm3: 8,
      materialId: "petg",
      presetId: "strong",
      friendPricing: false,
    });

    assert.equal(omitted.markupPercent, 150);
    assert.equal(omitted.priceMultiplier, 2.5);
    assert.equal(omitted.friendPricing, false);
    assert.deepEqual(omitted.display, explicitFalse.display);
    assert.equal(omitted.totalQuote, explicitFalse.totalQuote);
  });
});
