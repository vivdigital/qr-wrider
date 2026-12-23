// QR Wrider popup.
"use strict";

const $ = (s) => document.querySelector(s);
const state = {
  fg: PRESETS[0].fg, bg: PRESETS[0].bg,
  modules: "square", corners: "square", ecc: "M", size: 1024,
  logo: null, logoPercent: LOGO_DEFAULT
};
let pageUrl = "";
let renderToken = 0;

function toast(msg) {
  $("#toast").textContent = msg;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { $("#toast").textContent = ""; }, 3000);
}

function currentStyle() {
  return { ...state };
}

async function render() {
  const text = $("#text").value.trim();
  $("#hint").textContent = contentHint(text);
  const token = ++renderToken;
  const errorEl = $("#error");
  if (!text) {
    $("#preview").classList.add("empty");
    errorEl.hidden = true;
    return;
  }
  try {
    // Preview at a fixed size; export uses state.size.
    const canvas = await renderQrCanvas(text, { ...currentStyle(), size: 512 });
    if (token !== renderToken) return;
    $("#preview").src = canvas.toDataURL("image/png");
    $("#preview").classList.remove("empty");
    errorEl.hidden = true;
  } catch (e) {
    if (token !== renderToken) return;
    errorEl.textContent = e.message;
    errorEl.hidden = false;
    $("#preview").classList.add("empty");
  }
  $("#contrast").hidden = contrastRatio(state.fg, state.bg) >= 3;
}

async function exportCanvas() {
  const text = $("#text").value.trim();
  if (!text) throw new Error("Nothing to encode yet.");
  return renderQrCanvas(text, currentStyle());
}

function saveSettings() {
  const { logo, ...rest } = state;
  const toSave = { ...rest };
  // Keep the logo only if it is reasonably small.
  if (logo && logo.length < 400_000) toSave.logo = logo;
  chrome.storage.local.set({ qwSettings: toSave }).catch(() => {});
}

function syncControls() {
  $("#fg-color").value = state.fg;
  $("#fg-hex").value = state.fg;
  $("#bg-color").value = state.bg;
  $("#bg-hex").value = state.bg;
  $("#modules").value = state.modules;
  $("#corners").value = state.corners;
  $("#ecc").value = state.ecc;
  $("#size").value = String(state.size);
  $("#logo-percent").value = String(state.logoPercent);
  $("#logo-percent-label").textContent = state.logoPercent + "%";
  $("#logo-remove").hidden = !state.logo;
  $("#logo-size-row").hidden = !state.logo;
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

function wire() {
  $("#text").addEventListener("input", render);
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
    const reader = new FileReader();
    reader.onload = () => {
      // A center logo eats modules; nudge error correction up if it is low.
      const ecc = state.ecc === "L" || state.ecc === "M" ? "Q" : state.ecc;
      update({ logo: reader.result, ecc });
      toast("Logo added" + (ecc !== state.ecc ? "" : "") + ".");
    };
    reader.readAsDataURL(file);
  });
  $("#logo-favicon").addEventListener("click", async () => {
    const target = pageUrl || $("#text").value.trim();
    if (!/^https?:\/\//i.test(target)) { toast("No site URL to take a favicon from."); return; }
    const url = chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(target)}&size=64`);
    try {
      const blob = await (await fetch(url)).blob();
      const reader = new FileReader();
      reader.onload = () => {
        const ecc = state.ecc === "L" || state.ecc === "M" ? "Q" : state.ecc;
        update({ logo: reader.result, ecc });
        toast("Favicon logo added.");
      };
      reader.readAsDataURL(blob);
    } catch {
      toast("Could not load that site's favicon.");
    }
  });
  $("#logo-remove").addEventListener("click", () => update({ logo: null }));

  $("#download").addEventListener("click", async () => {
    try {
      const canvas = await exportCanvas();
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = downloadName($("#text").value);
      a.click();
      toast("PNG downloaded.");
    } catch (e) { toast(e.message); }
  });
  $("#copy").addEventListener("click", async () => {
    try {
      const canvas = await exportCanvas();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast("QR image copied.");
    } catch (e) { toast("Copy failed: " + e.message); }
  });
}

(async () => {
  if (new URLSearchParams(location.search).has("full")) document.body.classList.add("full");
  buildPresets();
  wire();

  const stored = await chrome.storage.local.get("qwSettings");
  if (stored.qwSettings) Object.assign(state, stored.qwSettings);

  // Text handed over from the right-click menu wins over the tab URL.
  const session = await chrome.storage.session.get("qwPendingText");
  if (session.qwPendingText) {
    $("#text").value = session.qwPendingText;
    pageUrl = session.qwPendingText;
    await chrome.storage.session.remove("qwPendingText");
  } else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.url && /^https?:/i.test(tab.url)) {
      pageUrl = tab.url;
      $("#text").value = tab.url;
    }
  }
  syncControls();
  render();
  $("#text").select();
})();
