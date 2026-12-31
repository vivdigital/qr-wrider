"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const qr = require("../qr.js");
const source = fs.readFileSync(path.join(ROOT, "popup.js"), "utf8")
  .split("// Wrider family style: paint")[0];
const A = "https://a.example/";
const B = "https://b.example/";
const tick = () => new Promise((resolve) => setImmediate(resolve));

async function open(options = {}) {
  const els = new Map();
  const make = () => ({
    value: "", hidden: false, textContent: "", style: {}, listeners: {}, files: [],
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    removeAttribute(name) { delete this[name]; },
    appendChild() {}, select() {}, click() {}
  });
  const el = (s) => {
    if (!els.has(s)) els.set(s, make());
    return els.get(s);
  };
  const storage = options.storage || {};
  const session = options.pending ? { qwPendingText: options.pending, qwPendingAt: Date.now() } : {};
  const readers = [];
  const renders = [];
  const fetches = [];
  const context = {
    ...qr,
    document: { querySelector: el, createElement: make, body: { classList: { add() {} } } },
    location: { search: "" }, URLSearchParams, Blob, URL,
    setTimeout: () => 0, clearTimeout() {},
    navigator: { clipboard: { async write() {} } },
    ClipboardItem: class {},
    FileReader: class {
      readAsDataURL(file) { this.file = file; readers.push(this); }
      finish() { this.result = "data:image/png;base64," + this.file.name; this.onload(); }
    },
    chrome: {
      runtime: { getURL: (p) => "chrome-extension://test" + p },
      tabs: { query: async () => [{ url: options.url ?? A }] },
      storage: {
        local: {
          get: async () => structuredClone(storage),
          set: async (v) => { Object.assign(storage, structuredClone(v)); }
        },
        session: {
          get: async () => ({ ...session }),
          remove: async (keys) => { for (const k of keys) delete session[k]; }
        }
      }
    },
    fetch: () => options.deferFetch
      ? new Promise((resolve, reject) => fetches.push({ resolve, reject }))
      : Promise.resolve({ ok: options.fetchOk !== false, blob: async () => ({ name: "favicon" }) }),
    renderQrCanvas: async (text, style) => {
      renders.push({ text, ...style });
      return { width: 512, height: 512, toDataURL: () => "data:image/png;base64,preview", toBlob: (cb) => cb(new Blob(["x"])) };
    },
    renderQrSvg: async (text, style) => {
      renders.push({ text, ...style });
      return { svg: "<svg/>", width: 512, height: 512 };
    }
  };
  // Avoid leaving object URLs alive during download tests.
  context.URL = { createObjectURL: () => "blob:test", revokeObjectURL() {} };
  vm.createContext(context);
  vm.runInContext(source, context);
  await tick();
  const fire = async (selector, type, target = el(selector)) => {
    await Promise.all((el(selector).listeners[type] || []).map((fn) => fn({ target })));
    await tick();
  };
  return {
    storage, readers, renders, fetches, el, fire,
    state: vm.runInContext("state", context),
    edit: async (value, type = "input") => { el("#text").value = value; await fire("#text", type); },
    upload: async (name) => fire("#logo-file", "change", { files: [{ name }], value: "" }),
    async add(name = "AAA") {
      await fire("#logo-file", "change", { files: [{ name }], value: "" });
      readers.at(-1).finish();
      await tick();
    },
    async finishFetch() {
      fetches.shift().resolve({ ok: true, blob: async () => ({ name: "favicon" }) });
      await tick();
    }
  };
}

test("logo persists when reopening the popup on the same content", async () => {
  const p = await open();
  await p.add();
  p.el("#logo-percent").value = "35";
  await p.fire("#logo-percent", "input");
  const again = await open({ storage: p.storage });
  assert.equal(again.state.logo, p.state.logo);
  assert.equal(again.state.logoPercent, 35);
  assert.equal(again.el("#logo-remove").hidden, false);
});

test("reopening on another page clears saved logo but preserves style", async () => {
  const p = await open();
  await p.add();
  Object.assign(p.storage.qwSettings, { fg: "#123456", modules: "circle", logoPercent: 35, size: 512 });
  const again = await open({ storage: p.storage, url: B });
  assert.equal(again.state.logo, null);
  assert.equal(again.state.logoPercent, qr.LOGO_DEFAULT);
  assert.equal(again.storage.qwSettings.logo, undefined);
  assert.equal(again.storage.qwSettings.logoFor, undefined);
  assert.equal(again.state.fg, "#123456");
  assert.equal(again.state.modules, "circle");
  assert.equal(again.state.size, 512);
  assert.equal(again.state.ecc, "H");
  assert.equal(again.el("#logo-remove").hidden, true);
});

test("right-click content and restricted pages do not restore another page's logo", async () => {
  const p = await open();
  await p.add();
  const saved = structuredClone(p.storage);
  const same = await open({ storage: structuredClone(saved), url: B, pending: A });
  assert.ok(same.state.logo);
  const other = await open({ storage: structuredClone(saved), pending: "selected text" });
  assert.equal(other.state.logo, null);
  const restricted = await open({ storage: structuredClone(saved), url: "chrome://extensions" });
  assert.equal(restricted.state.logo, null);
  assert.equal(restricted.storage.qwSettings.logo, undefined);
});

test("legacy saved logo without associated content is removed from storage", async () => {
  const storage = { qwSettings: { logo: "data:image/png;base64,OLD", logoPercent: 35, fg: "#123456" } };
  const p = await open({ storage });
  assert.equal(p.state.logo, null);
  assert.equal(storage.qwSettings.logo, undefined);
  assert.equal(storage.qwSettings.fg, "#123456");
});

test("editing content clears the logo permanently and allows adding another", async () => {
  const p = await open();
  await p.add();
  await p.edit(A + " ");
  assert.ok(p.state.logo, "surrounding whitespace does not change the destination");
  await p.edit(B);
  assert.equal(p.state.logo, null);
  assert.equal(p.renders.at(-1).logo, null);
  await p.edit(A);
  assert.equal(p.state.logo, null);
  await p.add("SECOND");
  assert.equal(p.state.logoFor, A);
  await p.edit("plain text", "change");
  assert.equal(p.state.logo, null);
  assert.equal(p.storage.qwSettings.logo, undefined);
});

test("upload finishing after a content change is discarded", async () => {
  const p = await open();
  await p.upload("AAA");
  await p.edit(B);
  await p.edit(A);
  p.readers[0].finish();
  assert.equal(p.state.logo, null);
  assert.equal(p.storage.qwSettings?.logo, undefined);
  assert.equal(p.state.ecc, "M");
});

test("favicon loading during a content change cannot attach to the new content", async () => {
  const p = await open({ deferFetch: true });
  const loading = p.fire("#logo-favicon", "click");
  await p.edit(B);
  await p.finishFetch();
  await loading;
  assert.equal(p.readers.length, 0);
  assert.equal(p.state.logo, null);

  const second = p.fire("#logo-favicon", "click");
  await p.finishFetch();
  await second;
  p.readers[0].finish();
  assert.equal(p.state.logo, "data:image/png;base64,favicon");
  assert.equal(p.state.logoFor, B);
});

test("favicon reader checks content even if no input event was fired", async () => {
  const p = await open();
  await p.fire("#logo-favicon", "click");
  p.el("#text").value = B;
  p.readers[0].finish();
  assert.equal(p.state.logo, null);
});

test("latest logo request wins over earlier uploads", async () => {
  const p = await open();
  await p.upload("FIRST");
  await p.upload("SECOND");
  p.readers[1].finish();
  p.readers[0].finish();
  p.readers[0].onerror();
  assert.equal(p.state.logo, "data:image/png;base64,SECOND");
  assert.match(p.el("#toast").textContent, /Logo added/);
});

test("removing a logo cancels a pending replacement", async () => {
  const p = await open();
  await p.add();
  await p.upload("SECOND");
  await p.fire("#logo-remove", "click");
  p.readers[1].finish();
  assert.equal(p.state.logo, null);
  assert.equal(p.storage.qwSettings.logo, undefined);
});

test("favicon errors preserve the existing logo and show an error", async () => {
  const p = await open({ fetchOk: false });
  await p.add();
  await p.fire("#logo-favicon", "click");
  assert.equal(p.state.logo, "data:image/png;base64,AAA");
  assert.equal(p.el("#toast").textContent, "Could not load that site's favicon.");

  const q = await open();
  await q.fire("#logo-favicon", "click");
  q.readers[0].onerror();
  assert.equal(q.state.logo, null);
  assert.equal(q.el("#toast").textContent, "Could not load that site's favicon.");
});

for (const button of ["#download", "#download-svg", "#copy"]) {
  test(button + " never exports a stale logo", async () => {
    const p = await open();
    await p.add();
    p.el("#text").value = B;
    await p.fire(button, "click");
    assert.equal(p.renders.at(-1).text, B);
    assert.equal(p.renders.at(-1).logo, null);
  });
}

test("oversized logo works for the session and is not persisted", async () => {
  const p = await open();
  await p.add();
  await p.add("A".repeat(qr.LOGO_STORE_LIMIT));
  assert.ok(p.state.logo.length >= qr.LOGO_STORE_LIMIT);
  assert.equal(p.storage.qwSettings.logo, undefined);
  assert.equal(p.storage.qwSettings.logoFor, undefined);
  await p.edit(B);
  assert.equal(p.state.logo, null);
});
