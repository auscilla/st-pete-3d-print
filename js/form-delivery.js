/**
 * Quote-form delivery helpers for Aaron's Zapier catch hook.
 * Browser and Node tests both import this file. Keep it free of DOM APIs.
 */

import { formatCm3, formatGrams, formatMm } from "./pricing.js";

export function formatDimensions(boundingBox) {
  if (!boundingBox) return "";
  return `${formatMm(boundingBox.sizeX)} × ${formatMm(boundingBox.sizeY)} × ${formatMm(boundingBox.sizeZ)}`;
}

export function buildZapierFields({
  customer = {},
  quote,
  parseResult,
  filename = "",
  quoteSummary = "",
} = {}) {
  const friendPricing = Boolean(quote?.friendPricing);
  return {
    name: String(customer.name || "").trim(),
    email: String(customer.email || "").trim(),
    phone: String(customer.phone || "").trim(),
    deadline: String(customer.neededBy || "").trim(),
    notes: String(customer.notes || "").trim(),
    promo_code: String(customer.promoCode || "").trim(),
    friend_pricing: friendPricing ? "yes" : "no",
    material: quote?.material?.name || "",
    preset: quote?.preset?.name || "",
    dimensions: formatDimensions(parseResult?.boundingBox),
    volume_cm3: Number.isFinite(parseResult?.volumeCm3) ? String(parseResult.volumeCm3) : "",
    weight_g: Number.isFinite(quote?.weightGrams) ? formatGrams(quote.weightGrams) : "",
    material_cost: quote?.display?.materialCostFormatted || "",
    markup: friendPricing
      ? `${quote?.display?.markupAmountFormatted || "$0.00"} (waived)`
      : quote?.display?.markupAmountFormatted || "",
    total: quote?.display?.totalQuoteFormatted || "",
    quote_summary: String(quoteSummary || ""),
    stl_filename: String(filename || ""),
  };
}

export function buildZapierFormData(fields) {
  const payload = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    payload.set(key, value ?? "");
  }
  return payload;
}

export function isZapierSuccess(response, body) {
  if (response && response.status >= 200 && response.status < 300) return true;
  return body?.status === "success";
}

export function successStatusMessage(email) {
  const safeEmail = String(email || "").trim() || "the email you provided";
  return `Thanks! Your rush quote request was sent. We'll follow up at ${safeEmail} shortly.`;
}

export async function postZapierForm({ endpoint, fields, fetchImpl = fetch }) {
  const payload = buildZapierFormData(fields);
  const response = await fetchImpl(endpoint, {
    method: "POST",
    body: payload,
  });
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return {
    ok: isZapierSuccess(response, body),
    response,
    body,
    payload,
  };
}
