/**
 * Drag/swipe 360° turntable for the maker bust.
 * Frames come from CONFIG.headViewer. No third-party libraries.
 */

import { CONFIG, headFrameSrc } from "./config.js";

export function placeHeadViewer() {
  const figure = document.querySelector("#head-viewer")?.closest(".maker-art");
  const card = document.querySelector(".maker-card");
  const grid = document.querySelector(".maker-grid");
  const heading = card?.querySelector("h3");
  if (!figure || !card || !grid || !heading) return;

  const mobile = window.matchMedia("(max-width: 860px)").matches;
  if (mobile) {
    if (figure.parentElement !== card) heading.after(figure);
    return;
  }
  if (figure.parentElement !== grid) card.after(figure);
}

export function initHeadViewer(root = document.querySelector("#head-viewer"), config = CONFIG) {
  if (!root) return null;

  const image = root.querySelector("#head-viewer-image");
  const status = root.querySelector("#head-viewer-status");
  const frameCount = config.headViewer.frameCount;
  const frames = [];
  let index = 0;
  let loaded = 0;
  let ready = false;
  let interacting = false;
  let dragging = false;
  let lastX = 0;
  let dragRemainder = 0;
  let autoTimer = 0;

  function wrap(next) {
    return ((next % frameCount) + frameCount) % frameCount;
  }

  function showFrame(next) {
    index = wrap(next);
    if (frames[index]) image.src = frames[index].src;
    root.setAttribute("aria-valuenow", String(index));
    root.setAttribute("aria-valuetext", `Frame ${index + 1} of ${frameCount}`);
  }

  function stopAutoRotate() {
    interacting = true;
    if (autoTimer) {
      window.clearInterval(autoTimer);
      autoTimer = 0;
    }
  }

  function startAutoRotate() {
    if (interacting || autoTimer || !ready) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    autoTimer = window.setInterval(() => showFrame(index + 1), config.headViewer.autoRotateMs);
  }

  function setLoading(message, done = false) {
    if (!status) return;
    status.hidden = done;
    status.textContent = message;
    root.classList.toggle("is-loading", !done);
    root.classList.toggle("is-ready", done);
  }

  function preload() {
    setLoading("Loading bust…");
    for (let i = 0; i < frameCount; i += 1) {
      const frame = new Image();
      frame.decoding = "async";
      frame.src = headFrameSrc(i, config);
      frame.onload = () => {
        loaded += 1;
        if (loaded === frameCount) {
          ready = true;
          setLoading("", true);
          showFrame(0);
          startAutoRotate();
        } else {
          setLoading(`Loading bust… ${loaded}/${frameCount}`);
        }
      };
      frame.onerror = () => {
        setLoading("The bust preview could not be loaded.");
      };
      frames.push(frame);
    }
  }

  function onPointerDown(event) {
    if (!ready) return;
    dragging = true;
    lastX = event.clientX;
    dragRemainder = 0;
    stopAutoRotate();
    root.setPointerCapture?.(event.pointerId);
  }

  function onPointerMove(event) {
    if (!dragging) return;
    const delta = event.clientX - lastX;
    lastX = event.clientX;
    dragRemainder += delta;
    const step = config.headViewer.dragPixelsPerFrame;
    while (Math.abs(dragRemainder) >= step) {
      const direction = dragRemainder > 0 ? -1 : 1;
      showFrame(index + direction);
      dragRemainder -= Math.sign(dragRemainder) * step;
    }
  }

  function onPointerUp(event) {
    dragging = false;
    if (root.hasPointerCapture?.(event.pointerId)) {
      root.releasePointerCapture(event.pointerId);
    }
  }

  function onKeyDown(event) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      stopAutoRotate();
      showFrame(index + (event.key === "ArrowRight" ? 1 : -1));
    }
  }

  root.setAttribute("aria-valuemax", String(frameCount - 1));
  root.addEventListener("pointerdown", onPointerDown);
  root.addEventListener("pointermove", onPointerMove);
  root.addEventListener("pointerup", onPointerUp);
  root.addEventListener("pointercancel", onPointerUp);
  root.addEventListener("keydown", onKeyDown);

  preload();
  return { showFrame, stopAutoRotate };
}
