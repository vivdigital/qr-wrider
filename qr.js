// QR Wrider core, ported from Avabi (vivdigital/avabi, MIT) src/lib/qr.ts.
// Matrix generation uses the vendored qrcode-generator (MIT, Kazuhiko Arase).
"use strict";

const QUIET_ZONE = 4;
const SIZE_OPTIONS = [128, 192, 256, 384, 512, 768, 1024];
const LOGO_MIN = 15, LOGO_MAX = 35, LOGO_STEP = 5, LOGO_DEFAULT = 25;
const PRESETS = [
  { name: "Classic", fg: "#111111", bg: "#ffffff" },
  { name: "Ink", fg: "#1c1915", bg: "#f3eee4" },
  { name: "Night", fg: "#f4efe6", bg: "#1c1915" },
  { name: "Ember", fg: "#9a3412", bg: "#fff6ee" },
  { name: "Wrider", fg: "#ff3131", bg: "#181a1b" }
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
function contentHint(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "Phones open this as a link only when it starts with http:// or https://.";
  if (/^https?:\/\//i.test(trimmed)) return "Scanners will open this as a link.";
  if (/^[\w.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(trimmed)) return "Add https:// if this should open as a link.";
  return "Encoded as plain text, not a link.";
}
function downloadName(text) {
  try {
    const host = new URL(String(text).trim()).hostname.replace(/[^a-z0-9.-]+/gi, "");
    if (host) return `qr-${host}.png`;
  } catch { /* plain text */ }
  return "qr-code.png";
}
function resolveExport(modules, target) {
  const unit = modules + QUIET_ZONE * 2;
  const fitted = Math.floor(target / unit);
  if (fitted >= 2) return { size: target, scale: fitted };
  return { size: unit * 2, scale: 2 };
}
function capacityMessage(ecc) {
  if (ecc === "L") return "That text is too long for any QR code. Shorten it.";
  return "That text is too long for this error-correction level. Shorten it, or switch to Low.";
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
function drawLogo(ctx, image, modules, scale, style) {
  if (!image.naturalWidth || !image.naturalHeight) return;
  const symbol = modules * scale, origin = QUIET_ZONE * scale;
  const clear = Math.max(0.12, (modules - 16) / modules);
  const fraction = Math.min(style.logoPercent / 100, clear);
  const plate = symbol * fraction;
  const cx = origin + symbol / 2, cy = origin + symbol / 2;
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
// Returns a canvas at the requested export size.
async function renderQrCanvas(text, style) {
  const { count, isDark } = buildMatrix(text, style.ecc);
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

if (typeof module !== "undefined" && module.exports) {
  module.exports = { QUIET_ZONE, SIZE_OPTIONS, PRESETS, normalizeHex, contrastRatio,
    snapLogoPercent, contentHint, downloadName, resolveExport, buildMatrix };
}
