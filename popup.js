// QR Wrider popup.
"use strict";

const $ = (s) => document.querySelector(s);
const state = {
  fg: PRESETS[0].fg, bg: PRESETS[0].bg,
  modules: "square", corners: "square", ecc: "M", size: 1024,
  logo: null, logoFor: null, logoPercent: LOGO_DEFAULT
};
const PENDING_TTL_MS = 2 * 60 * 1000;
let pageUrl = "";
let renderToken = 0;
let logoLoadId = 0;
let pendingLogoLoad = null;

function toast(msg) {
  $("#toast").textContent = msg;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { $("#toast").textContent = ""; }, 4000);
}

function currentStyle() {
  return { ...state };
}

function currentText() {
  return $("#text").value;
}

function autoSizeText() {
  const el = $("#text");
  el.style.height = "auto";
  el.style.height = Math.min(120, Math.max(34, el.scrollHeight + 2)) + "px";
}

function showEmpty() {
  $("#preview").hidden = true;
  $("#preview").removeAttribute("src");
  $("#placeholder").hidden = false;
}

async function render() {
  discardStaleLogo();
  if (state.logo && state.ecc !== "H") syncControls();
  const text = currentText();
  $("#hint").textContent = contentHint(text);
  autoSizeText();
  const token = ++renderToken;
  const errorEl = $("#error");
  if (isBlank(text)) {
    showEmpty();
    errorEl.hidden = true;
    $("#contrast").hidden = true;
    $("#inverted").hidden = true;
    return;
  }
  try {
    // Preview at a fixed size; export uses state.size.
    const canvas = await renderQrCanvas(text, { ...currentStyle(), size: 512 });
    if (token !== renderToken) return;
    $("#preview").src = canvas.toDataURL("image/png");
    $("#preview").hidden = false;
    $("#placeholder").hidden = true;
    errorEl.hidden = true;
  } catch (e) {
    if (token !== renderToken) return;
    errorEl.textContent = state.logo && /too long for this error-correction level/.test(e.message)
      ? "That text is too long for a QR code with a logo. Shorten it, or remove the logo."
      : e.message;
    errorEl.hidden = false;
    showEmpty();
  }
  $("#contrast").hidden = contrastRatio(state.fg, state.bg) >= 3;
  $("#inverted").hidden = !isInverted(state.fg, state.bg);
}

function requireText() {
  discardStaleLogo();
  if (state.logo && state.ecc !== "H") syncControls();
  const text = currentText();
  if (isBlank(text)) throw new Error("Nothing to encode yet.");
  return text;
}

function saveSettings() {
  const { logo, logoFor, ...rest } = state;
  const toSave = { ...rest };
  // Keep the logo only if it is reasonably small, together with the exact
  // text it belongs to so a later popup can tell whether it is stale.
  if (logo && logo.length < LOGO_STORE_LIMIT) { toSave.logo = logo; toSave.logoFor = logoFor; }
  chrome.storage.local.set({ qwSettings: toSave }).catch(() => {});
}

function ensureLogoEcc() {
  const ecc = safeEcc(state);
  if (state.ecc !== ecc) {
    state.ecc = ecc;
    return true;
  }
  return false;
}

function paintSlider(el) {
  if (!el.style || typeof el.style.setProperty !== "function") return;
  const min = parseFloat(el.min || "0"), max = parseFloat(el.max || "100"), v = parseFloat(el.value);
  const pct = max > min && isFinite(v) ? ((v - min) / (max - min)) * 100 : 0;
  el.style.setProperty("--wr-fill", Math.max(0, Math.min(100, pct)) + "%");
}

function syncControls() {
  ensureLogoEcc();
  $("#fg-color").value = state.fg;
  $("#fg-hex").value = state.fg;
  $("#bg-color").value = state.bg;
  $("#bg-hex").value = state.bg;
  $("#modules").value = state.modules;
  $("#corners").value = state.corners;
  for (const option of $("#ecc").options || []) option.disabled = !!state.logo && option.value !== "H";
  $("#ecc").value = state.ecc;
  $("#ecc-hint").hidden = !state.logo;
  $("#size").value = String(state.size);
  $("#logo-percent").value = String(state.logoPercent);
  $("#logo-percent-label").textContent = state.logoPercent + "%";
  $("#logo-remove").hidden = !state.logo;
  $("#logo-size-row").hidden = !state.logo;
  paintSlider($("#logo-percent"));
}

function update(patch) {
  Object.assign(state, patch);
  syncControls();
  saveSettings();
  render();
}

function buildPresets() {
  const wrap = $("#presets");
  for (const preset of PRESETS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = `<span class="swatch" style="background:${preset.fg}"></span>${preset.name}`;
    btn.title = `${preset.fg} on ${preset.bg}`;
    btn.addEventListener("click", () => update({ fg: preset.fg, bg: preset.bg }));
    wrap.appendChild(btn);
  }
  const size = $("#size");
  for (const px of SIZE_OPTIONS) {
    const opt = document.createElement("option");
    opt.value = String(px);
    opt.textContent = px + " px";
    size.appendChild(opt);
  }
}

function downloadBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Apply a new logo and report side effects (EC bump, not saved) in the status line.
function applyLogo(logo, label) {
  const before = state.ecc;
  const ecc = eccForLogo(before);
  update({ logo, logoFor: currentText().trim(), ecc });
  const notes = [];
  if (ecc !== before) notes.push(`EC → ${ecc}`);
  if (logo && logo.length >= LOGO_STORE_LIMIT) notes.push("too large to save across sessions");
  toast(label + (notes.length ? ` (${notes.join("; ")})` : "") + ".");
}

// Invalidate any upload or favicon that has not finished loading.
function cancelLogoLoad() {
  logoLoadId++;
  pendingLogoLoad = null;
}

function beginLogoLoad() {
  cancelLogoLoad();
  pendingLogoLoad = { id: logoLoadId, text: currentText().trim() };
  return logoLoadId;
}

// URL/text changed: a logo added for the previous destination must not ride
// along. Style settings (preset, colors, shapes, EC, size) stay.
function discardStaleLogo() {
  let cleared = false;
  if (pendingLogoLoad && pendingLogoLoad.text !== currentText().trim()) {
    cancelLogoLoad();
    cleared = true;
  }
  const patch = logoPatchForText(state, currentText());
  if (patch) {
    Object.assign(state, patch);
    syncControls();
    saveSettings();
    cleared = true;
  }
  return cleared;
}

function readLogo(blobOrFile, id, label, errorLabel) {
  if (!pendingLogoLoad || pendingLogoLoad.id !== id) return;
  const reader = new FileReader();
  reader.onload = () => {
    // Only the latest request may apply, and only to the content it started with.
    if (!pendingLogoLoad || pendingLogoLoad.id !== id) return;
    if (discardStaleLogo()) {
      toast("Logo discarded because the content changed.");
      return;
    }
    cancelLogoLoad();
    applyLogo(reader.result, label);
  };
  reader.onerror = () => failLogoLoad(id, errorLabel);
  reader.readAsDataURL(blobOrFile);
}

function failLogoLoad(id, message) {
  if (!pendingLogoLoad || pendingLogoLoad.id !== id) return;
  cancelLogoLoad();
  toast(message);
}

function wire() {
  const onTextChange = () => {
    if (discardStaleLogo()) toast("Logo cleared because the content changed.");
  };
  $("#text").addEventListener("input", () => {
    onTextChange();
    render();
  });
  $("#text").addEventListener("change", onTextChange);
  for (const [colorId, hexId, key] of [["#fg-color", "#fg-hex", "fg"], ["#bg-color", "#bg-hex", "bg"]]) {
    $(colorId).addEventListener("input", (e) => update({ [key]: e.target.value }));
    $(hexId).addEventListener("change", (e) => {
      const hex = normalizeHex(e.target.value);
      if (hex) update({ [key]: hex }); else syncControls();
    });
  }
  $("#modules").addEventListener("change", (e) => update({ modules: e.target.value }));
  $("#corners").addEventListener("change", (e) => update({ corners: e.target.value }));
  $("#ecc").addEventListener("change", (e) => update({ ecc: e.target.value }));
  $("#size").addEventListener("change", (e) => update({ size: Number(e.target.value) }));
  $("#logo-percent").addEventListener("input", (e) =>
    update({ logoPercent: snapLogoPercent(Number(e.target.value)) }));

  $("#logo-upload").addEventListener("click", () => $("#logo-file").click());
  $("#logo-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const id = beginLogoLoad();
    try {
      readLogo(file, id, "Logo added", "Could not read that logo.");
    } catch {
      failLogoLoad(id, "Could not read that logo.");
    }
    e.target.value = "";
  });
  $("#logo-favicon").addEventListener("click", async () => {
    const typed = currentText().trim();
    const target = /^https?:\/\//i.test(typed) ? typed : pageUrl;
    if (!/^https?:\/\//i.test(target)) { toast("No site URL to take a favicon from."); return; }
    const url = chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(target)}&size=64`);
    const id = beginLogoLoad();
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Favicon unavailable");
      const blob = await response.blob();
      readLogo(blob, id, "Favicon logo added", "Could not load that site's favicon.");
    } catch {
      failLogoLoad(id, "Could not load that site's favicon.");
    }
  });
  $("#logo-remove").addEventListener("click", () => { cancelLogoLoad(); update({ logo: null, logoFor: null }); toast("Logo removed."); });

  $("#download").addEventListener("click", async () => {
    try {
      const text = requireText();
      const canvas = await renderQrCanvas(text, currentStyle());
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      downloadBlob(blob, downloadName(text, "png"));
      toast(exportStatus("PNG", canvas.width, canvas.height, state.size));
    } catch (e) { toast(e.message); }
  });
  $("#download-svg").addEventListener("click", async () => {
    try {
      const text = requireText();
      const { svg, width, height } = await renderQrSvg(text, currentStyle());
      downloadBlob(new Blob([svg], { type: "image/svg+xml" }), downloadName(text, "svg"));
      toast(exportStatus("SVG", width, height, state.size));
    } catch (e) { toast(e.message); }
  });
  $("#copy").addEventListener("click", async () => {
    try {
      const text = requireText();
      const canvas = await renderQrCanvas(text, currentStyle());
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast(`Copied ${canvas.width}×${canvas.height} image.`);
    } catch (e) { toast("Copy failed: " + e.message); }
  });
}

// Text handed over from the right-click menu wins over the tab URL, but only
// if it is fresh; stale pending text from a popup that never opened is dropped.
async function takePendingText() {
  const session = await chrome.storage.session.get(["qwPendingText", "qwPendingAt"]);
  if (typeof session.qwPendingText !== "string") return null;
  await chrome.storage.session.remove(["qwPendingText", "qwPendingAt"]);
  const age = Date.now() - (Number(session.qwPendingAt) || 0);
  if (!session.qwPendingAt || age > PENDING_TTL_MS) return null;
  return session.qwPendingText;
}

(async () => {
  if (new URLSearchParams(location.search).has("full")) document.body.classList.add("full");
  buildPresets();
  wire();

  const stored = await chrome.storage.local.get("qwSettings");
  if (stored.qwSettings) Object.assign(state, stored.qwSettings);

  const pending = await takePendingText();
  if (pending !== null && !isBlank(pending)) {
    $("#text").value = pending;
    pageUrl = pending.trim();
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && /^https?:/i.test(tab.url)) {
      pageUrl = tab.url;
      $("#text").value = tab.url;
    }
  }
  // Popup (re)opened: drop a saved logo that belongs to a different page.
  discardStaleLogo();
  if (ensureLogoEcc()) saveSettings();
  syncControls();
  render();
  // Gentle review invitation: counts this open as one genuine use and shows
  // the prompt only after 3+ days and 5+ uses (never again once dismissed or rated).
  if (typeof WriderReviewPrompt !== "undefined") {
    WriderReviewPrompt.maybeShow({ extensionName: "QR Wrider", requireStoreInstall: true }).catch(() => {});
  }
  $("#text").select();
})();

// Wrider family style: paint the crimson fill of pill range sliders up to the current value.
// Values assigned by syncControls paint there; user changes paint here.
(function () {
  function paintAll() { document.querySelectorAll('input[type="range"]').forEach(paintSlider); }
  const onChange = function (e) { if (e.target && e.target.matches && e.target.matches('input[type="range"]')) paintSlider(e.target); };
  document.addEventListener('input', onChange, true);
  document.addEventListener('change', onChange, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paintAll); else paintAll();
})();
