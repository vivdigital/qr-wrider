const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

global.qrcode = require("../vendor/qrcode.js");
const qr = require("../qr.js");
const bg = require("../background.js");
const ROOT = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function matrixString(text, ecc = "M") {
  const m = qr.buildMatrix(text, ecc);
  let s = m.count + ":";
  for (let r = 0; r < m.count; r++) for (let c = 0; c < m.count; c++) s += m.isDark(r, c) ? "1" : "0";
  return s;
}

describe("qr core (ported from Avabi)", () => {
  it("normalizes hex colors", () => {
    assert.equal(qr.normalizeHex("#ABC"), "#aabbcc");
    assert.equal(qr.normalizeHex("ff3131"), "#ff3131");
    assert.equal(qr.normalizeHex("nope"), null);
  });
  it("computes contrast", () => {
    assert.ok(qr.contrastRatio("#000000", "#ffffff") > 20);
    assert.ok(qr.contrastRatio("#777777", "#888888") < 2);
  });
  it("names downloads after the host, trimmed, with extension", () => {
    assert.equal(qr.downloadName("https://www.example.com/x"), "qr-www.example.com.png");
    assert.equal(qr.downloadName("  https://example.com/x  ", "svg"), "qr-example.com.svg");
    assert.equal(qr.downloadName("hello"), "qr-code.png");
  });
  it("hints about links, contacts, Wi-Fi and text", () => {
    assert.match(qr.contentHint("https://example.com"), /open this as a link/);
    assert.match(qr.contentHint("example.com"), /Add https/);
    assert.match(qr.contentHint("hello"), /plain text/);
    assert.match(qr.contentHint("BEGIN:VCARD\nVERSION:3.0\nEND:VCARD"), /contact card/);
    assert.match(qr.contentHint("WIFI:T:WPA;S:n;P:p;;"), /Wi-Fi/);
  });
  it("builds a matrix, including UTF-8", () => {
    const m = qr.buildMatrix("https://example.com/ünïcode-✓", "M");
    assert.ok(m.count >= 21 && (m.count - 17) % 4 === 0);
    assert.equal(m.isDark(0, 0), true);
    assert.equal(m.isDark(1, 1), false);
  });
  it("rejects overlong text with a friendly message", () => {
    assert.throws(() => qr.buildMatrix("x".repeat(5000), "M"), /too long/);
  });
});

describe("text handling", () => {
  it("treats only whitespace-only input as empty", () => {
    assert.equal(qr.isBlank(""), true);
    assert.equal(qr.isBlank("   \n "), true);
    assert.equal(qr.isBlank(" a "), false);
  });
  it("encodes multi-line text differently from space-joined text", () => {
    const multi = "BEGIN:VCARD\nVERSION:3.0\nN:Doe;Jane\nEND:VCARD";
    const flat = multi.replace(/\n/g, " ");
    assert.notEqual(matrixString(multi), matrixString(flat));
  });
  it("preserves intentional leading/trailing spaces", () => {
    assert.notEqual(matrixString("  padded text  "), matrixString("padded text"));
  });
  it("reports exports larger than requested and nudges EC for logos", () => {
    assert.equal(qr.exportStatus("PNG", 1024, 1024, 1024), "Saved 1024×1024 PNG.");
    assert.match(qr.exportStatus("PNG", 266, 266, 128), /Saved 266×266 PNG \(min size for scannability\)/);
    assert.equal(qr.eccForLogo("L"), "H");
    assert.equal(qr.eccForLogo("M"), "H");
    assert.equal(qr.eccForLogo("Q"), "H");
    assert.equal(qr.eccForLogo("H"), "H");
  });
});

describe("right-click menus", () => {
  it("picks text by the clicked menu item", () => {
    const info = { linkUrl: "https://l", selectionText: "sel", srcUrl: "https://img", pageUrl: "https://p" };
    assert.equal(bg.textForMenu({ ...info, menuItemId: "qw-selection" }), "sel");
    assert.equal(bg.textForMenu({ ...info, menuItemId: "qw-image" }), "https://img");
    assert.equal(bg.textForMenu({ ...info, menuItemId: "qw-link" }), "https://l");
    assert.equal(bg.textForMenu({ menuItemId: "qw-page" }, { url: "https://t" }), "https://t");
  });
  it("clears menus before recreating them and timestamps pending text", () => {
    const src = read("background.js");
    assert.match(src, /contextMenus\.removeAll\(\)/);
    assert.match(src, /qwPendingAt: Date\.now\(\)/);
    assert.match(read("popup.js"), /PENDING_TTL_MS/);
  });
});

describe("UI", () => {
  it("uses a textarea so multi-line text keeps its line breaks", () => {
    const html = read("popup.html");
    assert.match(html, /<textarea id="text"/);
    assert.doesNotMatch(html, /<input id="text"/);
  });
  it("hides [hidden] elements even when CSS sets display", () => {
    assert.match(read("popup.css"), /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  });
  it("uses the Obsidian palette with Wrider Red and focus-visible outlines", () => {
    const css = read("popup.css");
    for (const v of ["--bg: #121212", "--panel: #1a1a1a", "--panel-2: #1f1f1f", "--text: #f5f5f5", "--muted: #9a9a9a", "--accent: #ff3131"]) {
      assert.ok(css.includes(v), v);
    }
    assert.ok(!/#181a1b|#1e2022|#26292c|#e8e6e3/i.test(css), "no old charcoal colors");
    assert.match(css, /:focus-visible/);
    assert.match(css, /header strong \{ white-space: nowrap/);
    const wrider = qr.PRESETS.find((p) => p.name === "Wrider");
    assert.equal(wrider.bg, "#121212");
  });
  it("has a clean empty-state placeholder and an SVG download button", () => {
    const html = read("popup.html");
    assert.match(html, /id="placeholder"/);
    assert.match(html, /id="download-svg"/);
    assert.match(read("popup.js"), /removeAttribute\("src"\)/);
  });
});

describe("packaging", () => {
  it("manifest is MV3 0.3.8, synced, minimal permissions, safe mac shortcut, icons committed", () => {
    const manifest = JSON.parse(read("manifest.json"));
    const pkg = JSON.parse(read("package.json"));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.version, "0.3.8");
    assert.equal(pkg.version, manifest.version);
    assert.ok([...manifest.description].length <= 132);
    assert.ok(!manifest.host_permissions, "no host permissions");
    assert.ok(!manifest.permissions.includes("tabs"), "activeTab, not tabs");
    const mac = manifest.commands._execute_action.suggested_key.mac;
    assert.notEqual(mac, "Command+Shift+Q", "macOS Command+Shift+Q logs out");
    for (const rel of ["background.js", "qr.js", "vendor/qrcode.js",
      "popup.html", "popup.js", "popup.css",
      "icons/icon16.png", "icons/icon32.png", "icons/icon48.png", "icons/icon128.png"]) {
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing ${rel}`);
    }
    // Icons use the Obsidian background (#121212).
    const png = fs.readFileSync(path.join(ROOT, "icons/icon128.png"));
    assert.equal(png.readUInt32BE(16), 128);
  });
  it("README links the privacy policy and CHANGELOG documents 0.3.0", () => {
    assert.match(read("README.md"), /https:\/\/wrider\.dev\/privacy\//);
    assert.match(read("CHANGELOG.md"), /## \[0\.3\.0\]/);
  });
});

describe("logo reset on URL change", () => {
  const withLogo = { logo: "data:image/png;base64,AAA", logoFor: "https://a.example/", logoPercent: 35,
    fg: "#111111", bg: "#ffffff", modules: "rounded", corners: "circle", ecc: "H", size: 512 };
  it("keeps the logo for the exact text it was added for", () => {
    assert.equal(qr.logoPatchForText(withLogo, "https://a.example/"), null);
    assert.equal(qr.logoPatchForText(withLogo, "  https://a.example/  "), null);
  });
  it("clears logo and resets logo size when the URL changes", () => {
    assert.deepEqual(qr.logoPatchForText(withLogo, "https://b.example/"),
      { logo: null, logoFor: null, logoPercent: qr.LOGO_DEFAULT });
    assert.deepEqual(qr.logoPatchForText(withLogo, "plain text"),
      { logo: null, logoFor: null, logoPercent: qr.LOGO_DEFAULT });
  });
  it("treats a legacy saved logo without an owner URL as stale", () => {
    const legacy = { ...withLogo }; delete legacy.logoFor;
    assert.equal(qr.logoPatchForText(legacy, "https://a.example/").logo, null);
  });
  it("does nothing when there is no logo, and touches no style settings", () => {
    assert.equal(qr.logoPatchForText({ logo: null, logoFor: null }, "https://b.example/"), null);
    const patch = qr.logoPatchForText(withLogo, "https://b.example/");
    for (const key of ["fg", "bg", "modules", "corners", "ecc", "size"]) {
      assert.ok(!(key in patch), `${key} preserved`);
    }
  });
  it("popup wires reset into text edits and popup open, and tags logos with their text", () => {
    const src = read("popup.js");
    assert.match(src, /logoPatchForText\(state, currentText\(\)\)/);
    assert.match(src, /logoFor: currentText\(\)\.trim\(\)/);
    assert.match(src, /toSave\.logoFor = logoFor/);
  });
});
