const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

global.qrcode = require("../vendor/qrcode.js");
const qr = require("../qr.js");
const ROOT = path.join(__dirname, "..");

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
  it("names downloads after the host", () => {
    assert.equal(qr.downloadName("https://www.example.com/x"), "qr-www.example.com.png");
    assert.equal(qr.downloadName("hello"), "qr-code.png");
  });
  it("hints about links vs text", () => {
    assert.match(qr.contentHint("https://example.com"), /open this as a link/);
    assert.match(qr.contentHint("example.com"), /Add https/);
    assert.match(qr.contentHint("hello"), /plain text/);
  });
  it("builds a matrix, including UTF-8", () => {
    const m = qr.buildMatrix("https://example.com/ünïcode-✓", "M");
    assert.ok(m.count >= 21 && (m.count - 17) % 4 === 0);
    assert.equal(m.isDark(0, 0), true); // finder corner
    assert.equal(m.isDark(1, 1), false);
  });
  it("rejects overlong text with a friendly message", () => {
    assert.throws(() => qr.buildMatrix("x".repeat(5000), "M"), /too long/);
  });
});

describe("packaging", () => {
  it("manifest is MV3 0.2.1, minimal permissions, files exist", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
    assert.equal(manifest.manifest_version, 3);
    assert.equal(manifest.version, "0.2.1");
    assert.ok(!manifest.host_permissions, "no host permissions");
    assert.ok(!manifest.permissions.includes("tabs"), "activeTab, not tabs");
    for (const rel of ["background.js", "qr.js", "vendor/qrcode.js",
      "popup.html", "popup.js", "popup.css", "icons/icon16.png", "icons/icon128.png"]) {
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing ${rel}`);
    }
  });
});
