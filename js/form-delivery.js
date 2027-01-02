/**
 * Quote-form delivery helpers for the GForms AJAX endpoint.
 * Browser and Node tests both import this file. Keep it free of DOM APIs.
 */

export const FORM_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export function buildQuoteSubject(name) {
  const safeName = String(name || "")
    .trim()
    .replace(/\s+/g, " ");
  return `New St. Pete 3D Print quote request - ${safeName || "customer"}`;
}

export function canAttachStl(file, maxBytes = FORM_ATTACHMENT_MAX_BYTES) {
  return Boolean(file) && Number.isFinite(file.size) && file.size > 0 && file.size <= maxBytes;
}

export function interpretFormResponse(answer) {
  if (answer && answer.success === true) {
    return { ok: true, activation: false, message: String(answer.message || "") };
  }
  if (answer && answer.activation === true) {
    return { ok: true, activation: true, message: String(answer.message || "") };
  }
  return {
    ok: false,
    activation: false,
    message: String(answer?.message || ""),
  };
}

export function successStatusMessage({ attached, activation }) {
  if (activation) {
    return attached
      ? "Rush request received, including your STL. We will follow up at the email you provided."
      : "Rush request received. We will follow up at the email you provided.";
  }
  return attached
    ? "Rush request sent, including your STL. We will follow up at the email you provided."
    : "Rush request sent. We will follow up at the email you provided. Please email the STL if it was too large to attach.";
}
