/**
 * Transparent material-plus-markup quote math.
 *
 *   effectiveVolumeCm3 = meshVolumeCm3 * effectiveFillFactor
 *   weightGrams        = effectiveVolumeCm3 * densityGPerCm3
 *   materialCost       = (weightGrams / 1000) * costPerKg
 *   markupAmount       = materialCost * (markupPercent / 100)
 *   totalQuote         = materialCost + markupAmount
 *
 * Display cents stay internally consistent:
 *   totalCents    = Math.round(rawTotal * 100)
 *   materialCents = Math.round(rawMaterialCost * 100)
 *   markupCents   = totalCents - materialCents
 */

import {
  CONFIG,
  getMaterialById,
  getPresetById,
  getPriceMultiplier,
} from "./config.js";

export function normalizePromoCode(code) {
  return String(code ?? "")
    .trim()
    .toUpperCase();
}

/**
 * Resolve a typed promo code.
 * Empty input is not an error. Unknown codes are invalid and must not change pricing.
 */
export function resolvePromoCode(code, config = CONFIG) {
  const normalized = normalizePromoCode(code);
  if (!normalized) {
    return { status: "empty", friendPricing: false };
  }

  const expected = normalizePromoCode(config.friendPricingCode);
  if (expected && normalized === expected) {
    return { status: "applied", friendPricing: true };
  }

  return { status: "invalid", friendPricing: false };
}

export function calculateQuote({
  meshVolumeCm3,
  materialId,
  presetId,
  friendPricing = false,
  config = CONFIG,
} = {}) {
  if (!Number.isFinite(meshVolumeCm3) || meshVolumeCm3 <= 0) {
    throw new Error("Mesh volume must be a positive number of cubic centimetres.");
  }

  const material = getMaterialById(materialId ?? config.defaultMaterialId, config);
  if (!material) {
    throw new Error(`Unknown material: ${materialId}`);
  }

  const preset = getPresetById(presetId ?? config.defaultPresetId, config);
  if (!preset) {
    throw new Error(`Unknown strength preset: ${presetId}`);
  }

  const friendPricingApplied = Boolean(friendPricing);
  const markupPercent = friendPricingApplied ? 0 : config.markupPercent;
  const priceMultiplier = friendPricingApplied ? 1 : getPriceMultiplier(config);
  const effectiveVolumeCm3 = meshVolumeCm3 * preset.effectiveFillFactor;
  const weightGrams = effectiveVolumeCm3 * material.densityGPerCm3;
  const materialCost = (weightGrams / 1000) * material.costPerKg;
  const markupAmount = materialCost * (markupPercent / 100);
  const totalQuote = materialCost + markupAmount;
  const display = buildDisplayMoney(materialCost, markupAmount, totalQuote);

  return {
    meshVolumeCm3,
    material,
    preset,
    effectiveFillFactor: preset.effectiveFillFactor,
    effectiveVolumeCm3,
    weightGrams,
    costPerKg: material.costPerKg,
    densityGPerCm3: material.densityGPerCm3,
    materialCost,
    markupPercent,
    markupAmount,
    priceMultiplier,
    totalQuote,
    friendPricing: friendPricingApplied,
    display,
  };
}

export function buildDisplayMoney(materialCost, markupAmount, totalQuote) {
  const totalCents = Math.round(totalQuote * 100);
  const materialCents = Math.round(materialCost * 100);
  const markupCents = totalCents - materialCents;
  return {
    materialCost,
    markupAmount,
    totalQuote,
    materialCents,
    markupCents,
    totalCents,
    materialCostFormatted: formatUsdFromCents(materialCents),
    markupAmountFormatted: formatUsdFromCents(markupCents),
    totalQuoteFormatted: formatUsdFromCents(totalCents),
  };
}

export function formatUsdFromCents(cents) {
  if (!Number.isFinite(cents)) return "—";
  const sign = cents < 0 ? "-" : "";
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function formatUsd(amount) {
  if (!Number.isFinite(amount)) return "—";
  return formatUsdFromCents(Math.round(amount * 100));
}

export function formatGrams(grams) {
  if (!Number.isFinite(grams)) return "—";
  return `${grams.toFixed(2)} g`;
}

export function formatCm3(volume) {
  if (!Number.isFinite(volume)) return "—";
  return `${volume.toFixed(3)} cm³`;
}

export function formatMm(value) {
  if (!Number.isFinite(value)) return "—";
  return `${Number(value.toFixed(2))} mm`;
}
