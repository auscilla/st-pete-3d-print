/**
 * Builds the plain-text quote summary attached to the rush-job form.
 */

import { CONFIG } from "./config.js";
import { formatCm3, formatGrams, formatMm } from "./pricing.js";

export function buildQuoteSummary({
  filename,
  parseResult,
  fitResult,
  quote,
  customer = {},
  stlAttached = false,
  config = CONFIG,
} = {}) {
  const lines = [
    `${config.business.name} — rush quote request`,
    `Service area: ${config.business.serviceArea}`,
    "",
    "Customer",
    `Name: ${customer.name || "—"}`,
    `Email: ${customer.email || "—"}`,
    `Phone: ${customer.phone || "—"}`,
    `Needed by: ${formatNeededBy(customer.neededBy)}`,
    `Notes: ${customer.notes || "—"}`,
    `Promo code: ${customer.promoCode || "—"}`,
    "",
    "STL",
    `File: ${filename || "—"}`,
  ];

  if (parseResult) {
    const box = parseResult.boundingBox;
    lines.push(
      `Format: ${parseResult.format} STL`,
      `Triangles: ${parseResult.triangleCount}`,
      `Bounding box: ${formatMm(box.sizeX)} × ${formatMm(box.sizeY)} × ${formatMm(box.sizeZ)}`,
      `Mesh volume: ${formatCm3(parseResult.volumeCm3)} (${parseResult.volumeMm3.toFixed(2)} mm³)`,
    );
  }

  if (fitResult) {
    lines.push(`Build volume fit: ${fitResult.fits ? "Fits P2S 256 × 256 × 256 mm" : "OVERSIZED — does not fit"}`);
    lines.push(fitResult.message);
  }

  if (quote && fitResult?.fits) {
    const quoteHeading = quote.friendPricing
      ? "Instant quote (friend pricing: material cost only)"
      : "Instant quote (material + 150% markup)";
    const markupLine = quote.friendPricing
      ? `Markup: ${quote.display.markupAmountFormatted} (waived)`
      : `Markup (${quote.markupPercent}%): ${quote.display.markupAmountFormatted}`;
    lines.push(
      "",
      quoteHeading,
      `Material: ${quote.material.name}`,
      `Preset: ${quote.preset.name} (effective fill ${Math.round(quote.preset.effectiveFillFactor * 100)}%)`,
      `Estimated filament: ${formatGrams(quote.weightGrams)}`,
      `Material cost: ${quote.display.materialCostFormatted}`,
      markupLine,
      `Instant quote total: ${quote.display.totalQuoteFormatted}`,
    );
    if (quote.friendPricing) {
      lines.push("Friend pricing applied: material cost only.");
    }
  } else if (fitResult && !fitResult.fits) {
    lines.push("", "Instant quote: unavailable because the part exceeds the 256 × 256 × 256 mm P2S build volume.");
  }

  lines.push(
    "",
    stlAttached
      ? "The uploaded .stl is attached to this request when it is 10 MB or smaller."
      : "Please attach the .stl file if it was not included with this request.",
  );

  return lines.join("\n");
}

function formatNeededBy(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function buildMailtoUrl({ email, subject, body }) {
  if (!email) return "";
  const params = new URLSearchParams({
    subject,
    body,
  });
  return `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}?${params.toString()}`;
}
