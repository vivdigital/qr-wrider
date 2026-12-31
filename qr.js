// QR Wrider core, ported from Avabi (vivdigital/avabi, MIT) src/lib/qr.ts.
// Matrix generation uses the vendored qrcode-generator (MIT, Kazuhiko Arase).
"use strict";

const QUIET_ZONE = 4;
const SIZE_OPTIONS = [128, 192, 256, 384, 512, 768, 1024];
const LOGO_MIN = 15, LOGO_MAX = 35, LOGO_STEP = 5, LOGO_DEFAULT = 25;
const LOGO_STORE_LIMIT = 400_000; // data-URL chars; larger logos work for this session only
const PRESETS = [
  { name: "Classic", fg: "#111111", bg: "#ffffff" },
  { name: "Ink", fg: "#1c1915", bg: "#f3eee4" },
  { name: "Night", fg: "#f4efe6", bg: "#1c1915" },
  { name: "Ember", fg: "#9a3412", bg: "#fff6ee" },
  { name: "Wrider", fg: "#ff3131", bg: "#121212" }
];

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
function normalizeHex(input) {
  const match = String(input || "").trim().match(HEX);
  if (!match) return null;
  let hex = match[1].toLowerCase();
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  return `#${hex}`;
}
function luminance(hex) {
  const parts = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
}
function contrastRatio(foreground, background) {
  const fg = normalizeHex(foreground), bg = normalizeHex(background);
  if (!fg || !bg) return 21;
  const lighter = Math.max(luminance(fg), luminance(bg));
  const darker = Math.min(luminance(fg), luminance(bg));
  return (lighter + 0.05) / (darker + 0.05);
}
function snapLogoPercent(value) {
  const stepped = Math.round(value / LOGO_STEP) * LOGO_STEP;
  return Math.min(LOGO_MAX, Math.max(LOGO_MIN, stepped));
}
// Only whitespace-only input counts as empty; intentional leading/trailing
// spaces are part of the encoded content and are preserved.
function isBlank(text) {
  return String(text ?? "").trim().length === 0;
}
function contentHint(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "Phones open this as a link only when it starts with http:// or https://.";
  if (/^https?:\/\//i.test(trimmed)) return "Scanners will open this as a link.";
  if (/^BEGIN:VCARD/i.test(trimmed)) return "Scanners will read this as a contact card.";
  if (/^WIFI:/i.test(trimmed)) return "Scanners will offer to join this Wi-Fi network.";
  if (/^[\w.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(trimmed)) return "Add https:// if this should open as a link.";
  return "Encoded as plain text, not a link.";
}
function downloadName(text, ext = "png") {
  try {
    const host = new URL(String(text).trim()).hostname.replace(/[^a-z0-9.-]+/gi, "");
    if (host) return `qr-${host}.${ext}`;
  } catch { /* plain text */ }
  return `qr-code.${ext}`;
}
function resolveExport(modules, target) {
  const unit = modules + QUIET_ZONE * 2;
  const fitted = Math.floor(target / unit);
  if (fitted >= 2) return { size: target, scale: fitted };
  return { size: unit * 2, scale: 2 };
}
// Status text for a saved export, noting when a dense code needed more pixels.
function exportStatus(kind, width, height, requested) {
  const dims = `${width}×${height}`;
  if (width > requested) return `Saved ${dims} ${kind} (min size for scannability)`;
  return `Saved ${dims} ${kind}.`;
}
function capacityMessage(ecc) {
  if (ecc === "L") return "That text is too long for any QR code. Shorten it.";
  return "That text is too long for this error-correction level. Shorten it, or switch to Low.";
}
// Adding a center logo eats modules; nudge error correction up if it is low.
// A center logo can cover up to 35% of the symbol; Q did not always decode at
// 35% (verified with zxing), so adding a logo raises error correction to H.
function eccForLogo(ecc) {
  return "H";
}
// Enforce reliable error correction for every preview and export with a logo.
function safeEcc(style) {
  return style.logo ? eccForLogo(style.ecc) : style.ecc;
}
function isInverted(foreground, background) {
  const fg = normalizeHex(foreground), bg = normalizeHex(background);
  return !!(fg && bg && luminance(fg) > luminance(bg));
}
// A center logo belongs to the exact text/URL it was added for. When the
// encoded text changes (navigation, popup reopened on another page, or a
// manual edit), the logo must not carry over to the new destination.
// Returns a state patch clearing the logo, or null when it still applies.
// Legacy saved logos have no logoFor and are treated as stale.
function logoPatchForText(state, text) {
  if (!state || !state.logo) return null;
  if (state.logoFor && state.logoFor === String(text ?? "").trim()) return null;
  return { logo: null, logoFor: null, logoPercent: LOGO_DEFAULT };
}

// Returns {count, isDark(row,col)} or throws with a friendly message.
function buildMatrix(text, ecc) {
  if (text.length > 4096) {
    throw new Error("That is too long for a QR code. Shorten it to a few thousand characters.");
  }
  try {
    const qr = qrcode(0, ecc); // typeNumber 0 = auto-detect smallest version
    qr.addData(text);
    qr.make();
    return { count: qr.getModuleCount(), isDark: (row, col) => qr.isDark(row, col) };
  } catch (e) {
    throw new Error(capacityMessage(ecc));
  }
}

function inFinder(col, row, n) {
  const hit = (c0, r0) => col >= c0 && col < c0 + 7 && row >= r0 && row < r0 + 7;
  return hit(0, 0) || hit(n - 7, 0) || hit(0, n - 7);
}
function fillRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (radius === 0) ctx.rect(x, y, w, h);
  else {
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
  }
  ctx.closePath();
  ctx.fill();
}
function drawModule(ctx, x, y, scale, shape) {
  if (shape === "square") { ctx.fillRect(x, y, scale, scale); return; }
  const inset = scale * 0.06, size = scale - inset * 2, px = x + inset, py = y + inset;
  if (shape === "circle") {
    ctx.beginPath();
    ctx.arc(px + size / 2, py + size / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  fillRoundRect(ctx, px, py, size, size, size * 0.35);
}
function drawFinder(ctx, col, row, scale, style, fg, bg) {
  const x = (QUIET_ZONE + col) * scale, y = (QUIET_ZONE + row) * scale;
  if (style === "circle") {
    const cx = x + 3.5 * scale, cy = y + 3.5 * scale;
    for (const [color, r] of [[fg, 3.5], [bg, 2.5], [fg, 1.5]]) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(cx, cy, r * scale, 0, Math.PI * 2); ctx.fill();
    }
    return;
  }
  const outer = style === "rounded" ? 1.6 * scale : 0;
  const hole = style === "rounded" ? 1.05 * scale : 0;
  const eye = style === "rounded" ? 0.7 * scale : 0;
  ctx.fillStyle = fg; fillRoundRect(ctx, x, y, 7 * scale, 7 * scale, outer);
  ctx.fillStyle = bg; fillRoundRect(ctx, x + scale, y + scale, 5 * scale, 5 * scale, hole);
  ctx.fillStyle = fg; fillRoundRect(ctx, x + 2 * scale, y + 2 * scale, 3 * scale, 3 * scale, eye);
}
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read the logo."));
    image.src = src;
  });
}
// Logo plate geometry shared by the PNG and SVG renderers.
function logoGeometry(modules, unit, style) {
  const symbol = modules * unit, origin = QUIET_ZONE * unit;
  const clear = Math.max(0.12, (modules - 16) / modules);
  const fraction = Math.min(style.logoPercent / 100, clear);
  const plate = symbol * fraction;
  return { plate, cx: origin + symbol / 2, cy: origin + symbol / 2 };
}
function drawLogo(ctx, image, modules, scale, style) {
  if (!image.naturalWidth || !image.naturalHeight) return;
  const { plate, cx, cy } = logoGeometry(modules, scale, style);
  ctx.fillStyle = style.bg;
  if (style.corners === "circle") {
    ctx.beginPath(); ctx.arc(cx, cy, plate / 2, 0, Math.PI * 2); ctx.fill();
  } else {
    const radius = style.corners === "rounded" ? plate * 0.28 : plate * 0.16;
    fillRoundRect(ctx, cx - plate / 2, cy - plate / 2, plate, plate, radius);
  }
  const inner = plate * 0.92;
  const fit = Math.min(inner / image.naturalWidth, inner / image.naturalHeight);
  const dw = image.naturalWidth * fit, dh = image.naturalHeight * fit;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, cx - dw / 2, cy - dh / 2, dw, dh);
}

// style: {fg,bg,ecc,size,modules,corners,logo,logoPercent}
// Returns a canvas at the requested export size (or larger for dense codes).
async function renderQrCanvas(text, style) {
  const { count, isDark } = buildMatrix(text, safeEcc(style));
  const exported = resolveExport(count, style.size);
  const crisp = (count + QUIET_ZONE * 2) * exported.scale;
  const canvas = document.createElement("canvas");
  canvas.width = crisp; canvas.height = crisp;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw the QR code.");
  const crispPixels = style.modules === "square" && style.corners === "square" && !style.logo;
  ctx.imageSmoothingEnabled = !crispPixels;
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, crisp, crisp);
  ctx.fillStyle = style.fg;
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!isDark(row, col) || inFinder(col, row, count)) continue;
      drawModule(ctx, (QUIET_ZONE + col) * exported.scale,
        (QUIET_ZONE + row) * exported.scale, exported.scale, style.modules);
    }
  }
  for (const [col, row] of [[0, 0], [count - 7, 0], [0, count - 7]]) {
    drawFinder(ctx, col, row, exported.scale, style.corners, style.fg, style.bg);
  }
  if (style.logo) drawLogo(ctx, await loadImage(style.logo), count, exported.scale, style);
  if (crisp === exported.size) return canvas;
  const fitted = document.createElement("canvas");
  fitted.width = exported.size; fitted.height = exported.size;
  const out = fitted.getContext("2d");
  out.imageSmoothingEnabled = false;
  out.drawImage(canvas, 0, 0, exported.size, exported.size);
  return fitted;
}

// ---------- SVG export ----------
const n2 = (v) => String(Math.round(v * 1000) / 1000);
function svgRect(x, y, w, h, r, fill) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  return `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}"` +
    (radius ? ` rx="${n2(radius)}"` : "") + ` fill="${fill}"/>`;
}
function svgCircle(cx, cy, r, fill) {
  return `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r)}" fill="${fill}"/>`;
}
function svgModule(col, row, shape, fg) {
  const x = QUIET_ZONE + col, y = QUIET_ZONE + row;
  if (shape === "square") return svgRect(x, y, 1, 1, 0, fg);
  const inset = 0.06, size = 1 - inset * 2, px = x + inset, py = y + inset;
  if (shape === "circle") return svgCircle(px + size / 2, py + size / 2, size / 2, fg);
  return svgRect(px, py, size, size, size * 0.35, fg);
}
function svgFinder(col, row, style, fg, bg) {
  const x = QUIET_ZONE + col, y = QUIET_ZONE + row;
  if (style === "circle") {
    return svgCircle(x + 3.5, y + 3.5, 3.5, fg) + svgCircle(x + 3.5, y + 3.5, 2.5, bg) +
      svgCircle(x + 3.5, y + 3.5, 1.5, fg);
  }
  const rounded = style === "rounded";
  return svgRect(x, y, 7, 7, rounded ? 1.6 : 0, fg) +
    svgRect(x + 1, y + 1, 5, 5, rounded ? 1.05 : 0, bg) +
    svgRect(x + 2, y + 2, 3, 3, rounded ? 0.7 : 0, fg);
}
function escapeXml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
}
// Logo as a PNG data URL so the SVG is self-contained in any viewer.
async function logoPngDataUrl(src) {
  const image = await loadImage(src);
  if (!image.naturalWidth || !image.naturalHeight) return null;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 256 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return { href: canvas.toDataURL("image/png"), w: image.naturalWidth, h: image.naturalHeight };
}
// Returns {svg, width, height}. Vector units are modules; width/height are px.
async function renderQrSvg(text, style) {
  const { count, isDark } = buildMatrix(text, safeEcc(style));
  const exported = resolveExport(count, style.size);
  const units = count + QUIET_ZONE * 2;
  const fg = normalizeHex(style.fg) || "#000000";
  const bg = normalizeHex(style.bg) || "#ffffff";
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${exported.size}" height="${exported.size}" viewBox="0 0 ${units} ${units}" shape-rendering="${style.modules === "square" && style.corners === "square" ? "crispEdges" : "geometricPrecision"}">`);
  parts.push(`<title>${escapeXml(text.length > 200 ? text.slice(0, 200) + "…" : text)}</title>`);
  parts.push(svgRect(0, 0, units, units, 0, bg));
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!isDark(row, col) || inFinder(col, row, count)) continue;
      parts.push(svgModule(col, row, style.modules, fg));
    }
  }
  for (const [col, row] of [[0, 0], [count - 7, 0], [0, count - 7]]) {
    parts.push(svgFinder(col, row, style.corners, fg, bg));
  }
  if (style.logo) {
    const logo = await logoPngDataUrl(style.logo);
    if (logo) {
      const { plate, cx, cy } = logoGeometry(count, 1, style);
      if (style.corners === "circle") parts.push(svgCircle(cx, cy, plate / 2, bg));
      else parts.push(svgRect(cx - plate / 2, cy - plate / 2, plate, plate,
        style.corners === "rounded" ? plate * 0.28 : plate * 0.16, bg));
      const inner = plate * 0.92;
      const fit = Math.min(inner / logo.w, inner / logo.h);
      const dw = logo.w * fit, dh = logo.h * fit;
      parts.push(`<image x="${n2(cx - dw / 2)}" y="${n2(cy - dh / 2)}" width="${n2(dw)}" height="${n2(dh)}" preserveAspectRatio="xMidYMid meet" href="${logo.href}" xlink:href="${logo.href}"/>`);
    }
  }
  parts.push("</svg>");
  return { svg: parts.join("\n") + "\n", width: exported.size, height: exported.size };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { QUIET_ZONE, SIZE_OPTIONS, PRESETS, LOGO_STORE_LIMIT, normalizeHex, contrastRatio,
    snapLogoPercent, safeEcc, isInverted, logoPatchForText, LOGO_DEFAULT, isBlank, contentHint, downloadName, resolveExport, exportStatus, eccForLogo,
    buildMatrix, renderQrSvg };
}
