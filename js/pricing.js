/**
 * Transparent material-plus-markup quote math.
 *
 *   effectiveVolumeCm3 = meshVolumeCm3 * effectiveFillFactor
 *   weightGrams        = effectiveVolumeCm3 * densityGPerCm3
 *   materialCost       = (weightGrams / 1000) * costPerKg
 *   markupAmount       = materialCost * (markupPercent / 100)
 *   totalQuote         = materialCost + markupAmount
 */

import {
  CONFIG,
  getMaterialById,
  getPresetById,
  getPriceMultiplier,
} from "./config.js";

export function calculateQuote({
  meshVolumeCm3,
  materialId,
  presetId,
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

  const markupPercent = config.markupPercent;
  const priceMultiplier = getPriceMultiplier(config);
  const effectiveVolumeCm3 = meshVolumeCm3 * preset.effectiveFillFactor;
  const weightGrams = effectiveVolumeCm3 * material.densityGPerCm3;
  const materialCost = (weightGrams / 1000) * material.costPerKg;
  const markupAmount = materialCost * (markupPercent / 100);
  const totalQuote = materialCost + markupAmount;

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
  };
}

export function formatUsd(amount) {
  if (!Number.isFinite(amount)) return "—";
  const abs = Math.abs(amount);
  const digits = abs > 0 && abs < 0.01 ? 4 : 2;
  return `$${amount.toFixed(digits)}`;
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
