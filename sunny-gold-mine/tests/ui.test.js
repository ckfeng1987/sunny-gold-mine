const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const engine = require("../engine.js");

// A small DOM substitute exercises UI state changes without a browser dependency.
function createUI() {
  const elements = new Map(), listeners = new Map(), storage = new Map();
  let game, frame, now = 0;
  const document = {
    hidden: false, activeElement: null,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element(id));
      return elements.get(id);
    },
    querySelector(selector) {
      return selector === "dialog[open]" ? Array.from(elements.values()).find(el => el.open) || null : null;
    },
    querySelectorAll() { return []; },
    addEventListener(type, fn) { listeners.set(type, fn); }
  };
  class Element {
    constructor(id) {
      this.id = id;
      this.tagName = id.endsWith("Dialog") ? "DIALOG" : id.endsWith("Button") || id === "overlayAction" || id === "confirmRestart" ? "BUTTON" : "DIV";
      this.textContent = ""; this.style = {}; this.attributes = new Map(); this.handlers = new Map();
      this.classes = new Set();
      this.classList = { toggle: (name, force) => force ? this.classes.add(name) : this.classes.delete(name) };
    }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    addEventListener(type, fn) { this.handlers.set(type, fn); }
    click() { if (!this.disabled) this.handlers.get("click")?.(); }
    focus() { document.activeElement = this; }
    showModal() { this.open = true; }
    close() { this.open = false; this.handlers.get("close")?.(); }
  }
  class TestGame extends engine.Game { constructor() { super(); game = this; } }
  const context = {
    document, window: { matchMedia: () => ({matches:false}) },
    GoldEngine: { ...engine, Game: TestGame },
    GoldArt: { createRenderer: () => ({ draw() {}, burst() {}, score() {}, clear() {} }) },
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key,value) => storage.set(key,value) },
    requestAnimationFrame: fn => { frame = fn; }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../game.js"),"utf8"),context);
  return {
    game, document, storage,
    el: id => document.getElementById(id),
    advance(seconds) { for (let i=0; i<Math.ceil(seconds*60); i++) { now += 1000/60; frame(now); } },
    key(key, code) {
      let prevented = false;
      listeners.get("keydown")({key,code,target:{tagName:"BODY"},preventDefault() { prevented=true; }});
      return prevented;
    },
    visibility(hidden) { document.hidden=hidden; listeners.get("visibilitychange")(); }
  };
}

test("start, fire, pause and resume through the controls", function () {
  const ui = createUI();
  assert.equal(ui.el("actionLabel").textContent,"开始挖矿");
  ui.el("actionButton").click();
  assert.equal(ui.game.mode,"playing");
  assert.equal(ui.key(" ","Space"),true);
  assert.equal(ui.game.hook.motion,"out");
  assert.equal(ui.el("actionButton").disabled,true);
  ui.key("p","KeyP");
  assert.equal(ui.game.mode,"paused");
  assert.equal(ui.el("sceneOverlay").hidden,false);
  const remaining = ui.game.remaining;
  ui.advance(1);
  assert.equal(ui.game.remaining,remaining);
  ui.el("overlayAction").click();
  assert.equal(ui.game.mode,"playing");
  assert.equal(ui.el("sceneOverlay").hidden,true);
});

test("help and restart dialogs preserve or reset the run as appropriate", function () {
  const ui = createUI();
  ui.el("actionButton").click();
  ui.el("helpButton").click();
  assert.equal(ui.el("helpDialog").open,true);
  assert.equal(ui.game.mode,"paused");
  ui.el("helpDialog").close();
  assert.equal(ui.game.mode,"playing");
  ui.game.total=42; ui.game.earned=42;
  ui.el("restartButton").click();
  assert.equal(ui.el("restartDialog").open,true);
  ui.el("confirmRestart").click();
  assert.equal(ui.game.mode,"playing");
  assert.equal(ui.game.total,0);
  assert.equal(ui.el("restartDialog").open,false);
});

test("settings, visibility and level transitions update the interface", function () {
  const ui = createUI();
  ui.el("soundButton").click();
  assert.equal(ui.el("soundLabel").textContent,"音效关");
  assert.equal(ui.storage.get("golden-miner-sound"),"false");
  ui.el("actionButton").click();
  ui.visibility(true);
  assert.equal(ui.game.mode,"paused");
  ui.el("overlayAction").click();
  ui.game.earned=600; ui.game.total=600; ui.game.mode="levelClear";
  ui.advance(1/60);
  assert.equal(ui.el("sceneOverlay").hidden,false);
  ui.el("overlayAction").click();
  assert.equal(ui.game.level,1);
  assert.equal(ui.el("levelValue").textContent,"02");
  assert.equal(ui.el("goalValue").textContent,"850");
});
