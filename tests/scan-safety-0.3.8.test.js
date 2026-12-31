"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const qr = require("../qr.js");
const source = fs.readFileSync(path.join(ROOT, "popup.js"), "utf8");
const A = "https://a.example/";
const B = "https://b.example/";
const tick = () => new Promise((resolve) => setImmediate(resolve));

async function open(options = {}) {
  const els = new Map();
  const make = () => ({
    value: "", min: "15", max: "35", hidden: false, textContent: "", props: {}, listeners: {}, files: [], children: [],
    append(c) { this.children.push(c); },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    removeAttribute(name) { delete this[name]; },
    appendChild(c) { this.children.push(c); }, select() {}, click() {},
    matches(s) { return this.isRange === true && s === 'input[type="range"]'; }
  });
  const el = (s) => {
    if (!els.has(s)) {
      const e = make();
      e.style = { setProperty(k, v) { e.props[k] = v; } };
      els.set(s, e);
    }
    return els.get(s);
  };
  el("#ecc").options = ["L", "M", "Q", "H"].map(value => ({ value, disabled: false }));
  el("#logo-percent").isRange = true;
  const intervals = [];
  const docListeners = {};
  const storage = options.storage || {};
  const session = options.pending ? { qwPendingText: options.pending, qwPendingAt: Date.now() } : {};
  const readers = [];
  const renders = [];
  const fetches = [];
  const context = {
    ...qr,
    document: {
      readyState: "complete", querySelector: el, createElement: make, body: { classList: { add() {} } },
      querySelectorAll: () => [el("#logo-percent")],
      addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); }
    },
    setInterval(fn, ms) { intervals.push(ms); },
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
    for (const fn of docListeners[type] || []) fn({ target });
    await tick();
  };
  return {
    storage, readers, renders, fetches, el, fire, intervals, context,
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



const disabled = p => p.el("#ecc").options.filter(o => o.disabled).map(o => o.value);
async function exportAll(p) {
  const out = [];
  for (const button of ["#download", "#download-svg", "#copy"]) {
    const before = p.renders.length;
    await p.fire(button, "click");
    assert.ok(p.renders.length > before, button + " exported");
    out.push(p.renders.at(-1).ecc);
  }
  return out;
}

test("adding a logo restricts error correction across preview and every export", async () => {
  for (const initial of ["L", "M", "Q"]) {
    const p = await open();
    p.el("#ecc").value = initial;
    await p.fire("#ecc", "change");
    assert.deepEqual(disabled(p), []);
    await p.add();
    p.el("#logo-percent").value = "35";
    await p.fire("#logo-percent", "input");
    assert.deepEqual(disabled(p), ["L", "M", "Q"]);
    assert.equal(p.el("#ecc-hint").hidden, false);
    for (const attempted of ["L", "M", "Q"]) {
      p.el("#ecc").value = attempted;
      await p.fire("#ecc", "change");
      assert.equal(p.state.ecc, "H");
      assert.equal(p.el("#ecc").value, "H");
      assert.equal(p.renders.at(-1).ecc, "H");
      assert.equal(p.storage.qwSettings.ecc, "H");
    }
    assert.deepEqual(await exportAll(p), ["H", "H", "H"]);

    await p.edit(B);
    assert.deepEqual(disabled(p), []);
    assert.equal(p.el("#ecc-hint").hidden, true);
    p.el("#ecc").value = initial;
    await p.fire("#ecc", "change");
    assert.deepEqual(await exportAll(p), [initial, initial, initial]);
  }
});

test("reopening a saved logo with weak error correction repairs and saves it", async () => {
  const first = await open();
  await first.add();
  for (const ecc of ["L", "M"]) {
    const storage = structuredClone(first.storage);
    storage.qwSettings.ecc = ecc;
    const p = await open({ storage });
    assert.equal(p.state.ecc, "H");
    assert.equal(storage.qwSettings.ecc, "H");
    assert.equal(p.renders.at(-1).ecc, "H");
    await p.edit(B);
    assert.equal(p.state.logo, null);
    assert.deepEqual(disabled(p), []);
  }
});

test("PNG and SVG renderers themselves enforce High error correction for logos", async () => {
  const qrcode = require("../vendor/qrcode.js");
  const used = [];
  const encoder = (type, ecc) => { used.push(ecc); throw new Error("stop after encoding"); };
  const context = vm.createContext({ module: { exports: {} }, qrcode: encoder });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "qr.js"), "utf8"), context);
  const style = { fg: "#000000", bg: "#ffffff", ecc: "L", size: 256, logoPercent: 35, logo: "data:image/png;base64,AAA" };
  await assert.rejects(vm.runInContext("renderQrCanvas", context)(A, style));
  await assert.rejects(vm.runInContext("renderQrSvg", context)(A, { ...style, ecc: "M" }));
  await assert.rejects(vm.runInContext("renderQrSvg", context)(A, { ...style, logo: null }));
  assert.deepEqual(used, ["H", "H", "L"]);
  assert.ok(qrcode);
});

test("light-on-dark presets and custom colors show a printing notice", async () => {
  const p = await open();
  assert.equal(p.el("#inverted").hidden, true);
  const choose = async name => {
    const index = qr.PRESETS.findIndex(x => x.name === name);
    const button = p.el("#presets").children[index];
    await Promise.all(button.listeners.click.map(fn => fn({ target: button })));
    await tick();
  };
  for (const name of ["Night", "Wrider"]) {
    await choose(name);
    assert.equal(p.el("#inverted").hidden, false, name);
  }
  const reopened = await open({ storage: structuredClone(p.storage) });
  assert.equal(reopened.el("#inverted").hidden, false);
  for (const name of ["Classic", "Ink", "Ember"]) {
    await choose(name);
    assert.equal(p.el("#inverted").hidden, true, name);
  }
  p.el("#fg-hex").value = "#ffffff";
  await p.fire("#fg-hex", "change");
  p.el("#bg-hex").value = "#000000";
  await p.fire("#bg-hex", "change");
  assert.equal(p.el("#inverted").hidden, false);
  assert.equal(p.el("#contrast").hidden, true);
  p.el("#bg-color").value = "#ffffff";
  await p.fire("#bg-color", "input");
  p.el("#fg-color").value = "#eeeeee";
  await p.fire("#fg-color", "input");
  assert.equal(p.el("#inverted").hidden, true);
  assert.equal(p.el("#contrast").hidden, false, "low-contrast warning remains");
  await reopened.edit("");
  assert.equal(reopened.el("#inverted").hidden, true);
});

test("slider fill updates when restored, changed, and reset, without polling", async () => {
  const first = await open();
  await first.add();
  first.el("#logo-percent").value = "35";
  await first.fire("#logo-percent", "input");
  assert.equal(first.el("#logo-percent").props["--wr-fill"], "100%");

  const p = await open({ storage: structuredClone(first.storage) });
  const slider = p.el("#logo-percent");
  assert.equal(slider.props["--wr-fill"], "100%");
  slider.value = "15";
  await p.fire("#logo-percent", "input");
  assert.equal(slider.props["--wr-fill"], "0%");
  await p.edit(B);
  assert.equal(slider.props["--wr-fill"], "50%");
  assert.deepEqual(p.intervals, []);
});
