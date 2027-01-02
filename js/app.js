import { CONFIG } from "./config.js";
import { checkBuildVolumeFit } from "./fit-check.js";
import { calculateQuote, formatCm3, formatGrams, formatMm, resolvePromoCode } from "./pricing.js";
import {
  buildQuoteSubject,
  canAttachStl,
  interpretFormResponse,
  successStatusMessage,
} from "./form-delivery.js";
import { buildMailtoUrl, buildQuoteSummary } from "./quote-summary.js";
import { parseStl, StlParseError } from "./stl-parser.js";

const state = {
  file: null,
  parseResult: null,
  fitResult: null,
  quote: null,
  friendPricing: false,
};

const els = {
  dropzone: document.querySelector("#dropzone"),
  dropzoneTitle: document.querySelector("#dropzone-title"),
  dropzoneSubtitle: document.querySelector("#dropzone-subtitle"),
  fileInput: document.querySelector("#stl-file"),
  fileMeta: document.querySelector("#file-meta"),
  parseError: document.querySelector("#parse-error"),
  results: document.querySelector("#quote-results"),
  material: document.querySelector("#material"),
  preset: document.querySelector("#preset"),
  promoCode: document.querySelector("#promo-code"),
  applyPromo: document.querySelector("#apply-promo"),
  promoStatus: document.querySelector("#promo-status"),
  friendPricingNote: document.querySelector("#friend-pricing-note"),
  markupLabel: document.querySelector("#out-markup-label"),
  fitBadge: document.querySelector("#fit-badge"),
  fitMessage: document.querySelector("#fit-message"),
  bbox: document.querySelector("#out-bbox"),
  volume: document.querySelector("#out-volume"),
  triangles: document.querySelector("#out-triangles"),
  materialOut: document.querySelector("#out-material"),
  presetOut: document.querySelector("#out-preset"),
  weight: document.querySelector("#out-weight"),
  materialCost: document.querySelector("#out-material-cost"),
  markup: document.querySelector("#out-markup"),
  total: document.querySelector("#out-total"),
  summary: document.querySelector("#quote-summary"),
  form: document.querySelector("#rush-form"),
  formFinePrint: document.querySelector("#form-fine-print"),
  formStatus: document.querySelector("#form-status"),
  submitBtn: document.querySelector("#submit-quote"),
  copyBtn: document.querySelector("#copy-summary"),
  emailBtn: document.querySelector("#email-summary"),
  amsNote: document.querySelector("#ams-note"),
  year: document.querySelector("#year"),
};

init();

function init() {
  fillMaterialAndPresetOptions();
  bindUpload();
  bindQuoteControls();
  bindForm();
  if (els.year) els.year.textContent = String(new Date().getFullYear());
  if (els.amsNote) els.amsNote.textContent = CONFIG.printer.ams.note;
  updateContactHints();
  updateFooterContact();
}

function fillMaterialAndPresetOptions() {
  els.material.innerHTML = CONFIG.materials
    .map(
      (material) =>
        `<option value="${material.id}" ${material.id === CONFIG.defaultMaterialId ? "selected" : ""}>${material.name} — $${material.costPerKg}/kg, ${material.densityGPerCm3} g/cm³</option>`,
    )
    .join("");
  els.preset.innerHTML = CONFIG.presets
    .map(
      (preset) =>
        `<option value="${preset.id}" ${preset.id === CONFIG.defaultPresetId ? "selected" : ""}>${preset.name} — ~${Math.round(preset.effectiveFillFactor * 100)}% effective fill</option>`,
    )
    .join("");
}

function bindUpload() {
  const openPicker = () => els.fileInput.click();
  els.dropzone.addEventListener("click", openPicker);
  els.dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  });

  ["dragenter", "dragover"].forEach((type) => {
    els.dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      els.dropzone.classList.add("is-dragover");
    });
  });
  ["dragleave", "drop"].forEach((type) => {
    els.dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      els.dropzone.classList.remove("is-dragover");
    });
  });
  els.dropzone.addEventListener("drop", (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  });
  els.fileInput.addEventListener("change", () => {
    const file = els.fileInput.files?.[0];
    if (file) handleFile(file);
  });
}

function bindQuoteControls() {
  els.material.addEventListener("change", refreshQuote);
  els.preset.addEventListener("change", refreshQuote);
  els.applyPromo?.addEventListener("click", applyPromoCode);
  els.promoCode?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      applyPromoCode();
    }
  });
}

function applyPromoCode() {
  const result = resolvePromoCode(els.promoCode?.value);
  if (result.status === "invalid") {
    setPromoStatus("That code isn't recognized. Your quote is unchanged.", "bad");
    return;
  }

  state.friendPricing = result.friendPricing;
  if (result.status === "applied") {
    setPromoStatus("Friend pricing applied: material cost only.", "ok");
  } else {
    setPromoStatus("", "");
  }
  refreshQuote();
}

function setPromoStatus(message, kind = "") {
  if (!els.promoStatus) return;
  els.promoStatus.hidden = !message;
  els.promoStatus.textContent = message;
  els.promoStatus.dataset.kind = kind;
}

function bindForm() {
  els.form.addEventListener("submit", onSubmit);
  els.copyBtn.addEventListener("click", copySummary);
  els.emailBtn.addEventListener("click", openEmail);
  els.form.addEventListener("input", updateSummaryField);
}

async function handleFile(file) {
  clearError();
  state.file = file;
  state.parseResult = null;
  state.fitResult = null;
  state.quote = null;
  els.results.hidden = true;

  const name = file.name || "upload.stl";
  els.fileMeta.textContent = `${name} · ${formatBytes(file.size)}`;
  setFormStatus("");

  setDropzoneState("");
  if (!name.toLowerCase().endsWith(".stl")) {
    setDropzoneState("is-error");
    showError("Please upload a .stl file. Other formats are not supported by this instant quote tool.");
    return;
  }
  if (file.size === 0) {
    setDropzoneState("is-error");
    showError("This file is empty. Upload a binary or ASCII .stl mesh with triangle data.");
    return;
  }
  if (file.size > CONFIG.quote.maxFileBytes) {
    setDropzoneState("is-error");
    showError(
      `This STL is ${formatBytes(file.size)}, which is larger than the ${formatBytes(CONFIG.quote.maxFileBytes)} browser limit. Export a lighter mesh or split the part.`,
    );
    return;
  }

  try {
    const buffer = await file.arrayBuffer();
    const parseResult = parseStl(buffer);
    const fitResult = checkBuildVolumeFit(parseResult.boundingBox);
    state.parseResult = parseResult;
    state.fitResult = fitResult;
    refreshQuote();
    els.results.hidden = false;
    setDropzoneState(fitResult.fits ? "is-parsed" : "is-oversize");
    document.querySelector("#quote-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    const message =
      error instanceof StlParseError
        ? error.message
        : "Could not read this STL. The file may be corrupt or incomplete.";
    setDropzoneState("is-error");
    showError(message);
  }
}

function refreshQuote() {
  if (!state.parseResult || !state.fitResult) return;

  const quote = calculateQuote({
    meshVolumeCm3: state.parseResult.volumeCm3,
    materialId: els.material.value,
    presetId: els.preset.value,
    friendPricing: state.friendPricing,
  });
  state.quote = quote;

  const box = state.parseResult.boundingBox;
  els.bbox.textContent = `${formatMm(box.sizeX)} × ${formatMm(box.sizeY)} × ${formatMm(box.sizeZ)}`;
  els.volume.textContent = `${formatCm3(state.parseResult.volumeCm3)} (${state.parseResult.volumeMm3.toFixed(1)} mm³)`;
  els.triangles.textContent = String(state.parseResult.triangleCount);
  els.materialOut.textContent = `${quote.material.name} · ${quote.material.densityGPerCm3} g/cm³ · $${quote.material.costPerKg}/kg`;
  els.presetOut.textContent = `${quote.preset.name} · ${Math.round(quote.preset.effectiveFillFactor * 100)}% effective fill`;
  if (state.fitResult.fits) {
    els.weight.textContent = formatGrams(quote.weightGrams);
    els.materialCost.textContent = quote.display.materialCostFormatted;
    if (els.markupLabel) {
      els.markupLabel.textContent = quote.friendPricing ? "Markup" : "150% markup";
    }
    els.markup.textContent = quote.friendPricing
      ? `${quote.display.markupAmountFormatted} (waived)`
      : `${quote.display.markupAmountFormatted} (${quote.markupPercent}%)`;
    els.total.textContent = quote.display.totalQuoteFormatted;
    if (els.friendPricingNote) els.friendPricingNote.hidden = !quote.friendPricing;
  } else {
    els.weight.textContent = "Unavailable";
    els.materialCost.textContent = "Unavailable";
    els.markup.textContent = "Unavailable";
    els.total.textContent = "No quote — oversized";
    if (els.friendPricingNote) els.friendPricingNote.hidden = true;
  }

  els.fitBadge.className = `badge ${state.fitResult.fits ? (state.fitResult.rotationNeeded ? "badge-warn" : "badge-ok") : "badge-bad"}`;
  els.fitBadge.textContent = state.fitResult.fits
    ? state.fitResult.rotationNeeded
      ? "Fits with rotation"
      : "Fits P2S bed"
    : "Oversized — cannot quote";
  els.fitMessage.textContent = state.fitResult.message;

  const blocked = !state.fitResult.fits;
  els.submitBtn.disabled = blocked;
  els.copyBtn.disabled = blocked;
  els.emailBtn.disabled = blocked;
  els.form.classList.toggle("is-blocked", blocked);
  updateSummaryField();
}

function currentCustomer() {
  const data = new FormData(els.form);
  return {
    name: String(data.get("name") || "").trim(),
    email: String(data.get("email") || "").trim(),
    phone: String(data.get("phone") || "").trim(),
    neededBy: String(data.get("neededBy") || "").trim(),
    notes: String(data.get("notes") || "").trim(),
    promoCode: String(els.promoCode?.value || "").trim(),
  };
}

function currentSummary({ stlAttached = false } = {}) {
  return buildQuoteSummary({
    filename: state.file?.name,
    parseResult: state.parseResult,
    fitResult: state.fitResult,
    quote: state.quote,
    customer: currentCustomer(),
    stlAttached,
  });
}

function updateSummaryField() {
  if (!els.summary) return;
  els.summary.value = state.parseResult ? currentSummary() : "Upload an STL to attach the parsed quote summary.";
}

async function onSubmit(event) {
  event.preventDefault();
  setFormStatus("");

  if (!state.parseResult || !state.quote) {
    setFormStatus("Upload a valid STL before sending a rush request.", "bad");
    return;
  }
  if (!state.fitResult?.fits) {
    setFormStatus("This part is larger than the 256 × 256 × 256 mm P2S build volume, so a standard quote cannot be submitted.", "bad");
    return;
  }
  if (!els.form.reportValidity()) return;

  const endpoint = CONFIG.business.formEndpoint.trim();
  const attached = canAttachStl(state.file, CONFIG.business.formAttachmentMaxBytes);
  const summary = currentSummary({ stlAttached: attached });

  if (endpoint) {
    els.submitBtn.disabled = true;
    try {
      const customer = currentCustomer();
      const payload = new FormData(els.form);
      payload.set("name", customer.name);
      payload.set("email", customer.email);
      payload.set("phone", customer.phone || "—");
      payload.set("neededBy", customer.neededBy);
      payload.set("notes", customer.notes || "—");
      payload.set("promoCode", customer.promoCode || "—");
      payload.set("quoteSummary", summary);
      payload.set("filename", state.file.name);
      payload.set("materialCost", state.quote.display.materialCostFormatted);
      payload.set(
        "markup",
        state.quote.friendPricing
          ? `${state.quote.display.markupAmountFormatted} (waived)`
          : `${state.quote.display.markupAmountFormatted} (${state.quote.markupPercent}%)`,
      );
      payload.set("instantQuoteTotal", state.quote.display.totalQuoteFormatted);
      payload.set("_subject", buildQuoteSubject(customer.name));
      payload.set("_replyto", customer.email);
      payload.set("_template", "table");
      payload.set("_url", window.location.href);
      if (attached) payload.set("stl", state.file, state.file.name);
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: payload,
      });
      const answer = await response.json().catch(() => null);
      const result = interpretFormResponse(answer);
      if (!result.ok) {
        throw new Error(result.message || `Form endpoint returned ${response.status}`);
      }
      setFormStatus(successStatusMessage({ attached, activation: result.activation }), "ok");
    } catch (error) {
      setFormStatus(
        "The form could not send the request. Copy the quote summary or open it in email, and attach the STL.",
        "bad",
      );
    } finally {
      els.submitBtn.disabled = !state.fitResult?.fits;
    }
    return;
  }

  try {
    await navigator.clipboard.writeText(summary);
    setFormStatus(
      "No backend is connected yet, so the quote summary was copied to your clipboard. Open it in email and attach the .stl file.",
      "ok",
    );
  } catch {
    setFormStatus(
      "No backend is connected yet. Copy the quote summary below, email it, and attach the .stl file.",
      "ok",
    );
  }
}

async function copySummary() {
  if (!state.parseResult) {
    setFormStatus("Upload an STL before copying a quote summary.", "bad");
    return;
  }
  try {
    await navigator.clipboard.writeText(currentSummary());
    setFormStatus("Quote summary copied. Attach the .stl file when you send it.", "ok");
  } catch {
    els.summary.focus();
    els.summary.select();
    setFormStatus("Clipboard access was blocked. The summary is selected so you can copy it manually.", "bad");
  }
}

function openEmail() {
  if (!state.parseResult) {
    setFormStatus("Upload an STL before opening an email.", "bad");
    return;
  }
  const email = CONFIG.business.contactEmail.trim();
  if (!email) {
    setFormStatus(
      "A public contact email is not listed yet. Copy the quote summary and attach the .stl file when email is available.",
      "bad",
    );
    return;
  }
  const url = buildMailtoUrl({
    email,
    subject: `Rush 3D print quote — ${state.file?.name || "STL"}`,
    body: currentSummary(),
  });
  window.location.href = url;
}

function updateContactHints() {
  const endpoint = CONFIG.business.formEndpoint.trim();
  const hint = document.querySelector("#contact-hint");
  if (!hint) return;

  hint.textContent = endpoint
    ? "Send this form and the shop receives your quote request by email."
    : "Online file upload is not connected yet. Use Copy Quote Summary or Open in Email, and attach the .stl file.";

  if (els.formFinePrint) {
    els.formFinePrint.textContent = endpoint
      ? "STL files up to 10 MB are attached to the request. Larger files should be emailed after you send the form. Instant quotes can change after a real slice if the mesh needs repair, supports, or multi-color purge."
      : "Until a backend upload endpoint is connected, attach the .stl file to your email. Instant quotes can change after a real slice if the mesh needs repair, supports, or multi-color purge.";
  }
}

function updateFooterContact() {
  const email = CONFIG.business.contactEmail.trim();
  const phone = CONFIG.business.phone.trim();
  const emailEl = document.querySelector("#footer-email");
  const phoneEl = document.querySelector("#footer-phone");

  if (emailEl) {
    if (email) {
      emailEl.hidden = false;
      emailEl.replaceChildren();
      const link = document.createElement("a");
      link.href = `mailto:${email}`;
      link.textContent = email;
      emailEl.append("Email: ", link);
    } else {
      emailEl.hidden = true;
      emailEl.textContent = "";
    }
  }

  if (phoneEl) {
    if (phone) {
      phoneEl.hidden = false;
      phoneEl.replaceChildren();
      const link = document.createElement("a");
      link.href = `tel:${phone}`;
      link.textContent = phone;
      phoneEl.append("Phone: ", link);
    } else {
      phoneEl.hidden = true;
      phoneEl.textContent = "";
    }
  }
}

function setDropzoneState(stateClass) {
  els.dropzone.classList.remove("is-parsed", "is-oversize", "is-error");
  if (stateClass) els.dropzone.classList.add(stateClass);

  if (!els.dropzoneTitle || !els.dropzoneSubtitle) return;
  if (stateClass === "is-parsed") {
    els.dropzoneTitle.textContent = "STL parsed — quote ready";
    els.dropzoneSubtitle.textContent = "Drop another file to replace it";
  } else if (stateClass === "is-oversize") {
    els.dropzoneTitle.textContent = "This part is too big for the P2S";
    els.dropzoneSubtitle.textContent = "Max 256 × 256 × 256 mm, even after rotation";
  } else if (stateClass === "is-error") {
    els.dropzoneTitle.textContent = "Couldn’t read that file";
    els.dropzoneSubtitle.textContent = "Try a binary or ASCII .stl";
  } else {
    els.dropzoneTitle.textContent = "Drag and drop an STL here";
    els.dropzoneSubtitle.textContent = "or tap to choose a file";
  }
}

function showError(message) {
  els.parseError.hidden = false;
  els.parseError.textContent = message;
}

function clearError() {
  els.parseError.hidden = true;
  els.parseError.textContent = "";
}

function setFormStatus(message, kind = "") {
  els.formStatus.textContent = message;
  els.formStatus.dataset.kind = kind;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
