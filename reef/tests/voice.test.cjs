// Run the UI event handlers against controlled microphone, voice and HTTP fakes.
// No browser, audio device or remote service is required.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");
const source = readFileSync(join(__dirname, "../static/app.js"), "utf8");
const markup = readFileSync(join(__dirname, "../static/index.html"), "utf8");
const tick = () => new Promise(resolve => setImmediate(resolve));

class Element {
  constructor() {
    this.value = "";
    this.textContent = "";
    this.children = [];
    this.classList = { toggle() {}, add() {}, remove() {} };
    this.style = {};
    this.attributes = {};
  }
  addEventListener(name, callback) { this["on" + name] = callback; }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...elements) { this.children.push(...elements); }
  add(option) { this.value = option.value; }
  replaceChildren() { this.children = []; }
  querySelector() { return this.label ??= new Element(); }
  getContext() { return { clearRect() {}, fillRect() {} }; }
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); }
  setSelectionRange() {}
  focus() {}
  remove() {}
}

async function setup({ voice = true, grant, local = true, action = false } = {}) {
  const nodes = {};
  for (const [, id] of markup.matchAll(/\bid="([^"]+)"/g)) nodes[id] = new Element();
  const posts = [], utterances = [];
  const track = { stopped: false, stop() { this.stopped = true; } };
  const stream = { getTracks: () => [track] };
  let now = 0, microphoneCount = 0, timeout;
  const doc = Object.assign(new Element(), {
    body: new Element(), getElementById: id => nodes[id],
    createElement: () => new Element(), createTextNode: value => value,
    querySelectorAll: () => [],
  });
  class Recorder {
    static isTypeSupported(type) { return type === "audio/webm"; }
    start() { this.state = "recording"; }
    stop() {
      this.state = "inactive";
      queueMicrotask(() => {
        this.ondataavailable({ data: new Blob(["recording"]) });
        this.onstop();
      });
    }
  }
  const synthesis = {
    addEventListener() {}, cancel() {},
    getVoices: () => [
      { localService: false, name: "Cloud", lang: "en", voiceURI: "remote" },
      ...(local ? [{ localService: true, name: "Local", lang: "en", voiceURI: "local" }] : []),
    ],
    speak: utterance => utterances.push(utterance),
  };
  const env = {
    document: doc, navigator: { mediaDevices: {
      getUserMedia: async () => { microphoneCount++; return grant ? grant() : stream; },
    } },
    Blob, AbortSignal, MediaRecorder: Recorder, speechSynthesis: synthesis,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    Option: class { constructor(text, value) { this.value = value; } },
    performance: { now: () => now },
    setTimeout(fn, delay) { timeout = { fn, delay }; },
    clearTimeout() { timeout = null; },
    requestAnimationFrame() {}, cancelAnimationFrame() {}, addEventListener() {},
    async fetch(url, options) {
      if (!options) return { ok: true, json: async () =>
        ({ voice, live: true, modules: [], limit: 16000, token: "test" }) };
      posts.push({ url, ...options });
      if (action && url.endsWith("octopus/settings")) return { ok: true, json: async () =>
        ({ enabled: JSON.parse(options.body).enabled }) };
      if (action && url.endsWith("chat") && JSON.parse(options.body).text === "open calculator")
        return { ok: true, json: async () =>
          ({ local: true, action: { id: "test-approval", description: "Launch Windows Calculator" } }) };
      if (action && url.endsWith("octopus/resolve")) return { ok: true, json: async () =>
        ({ local: true, text: "Local action result" }) };
      return { ok: true, json: async () =>
        ({ text: url.endsWith("chat") ? "Live reply" : "a test phrase" }) };
    },
  };
  env.window = env;
  runInNewContext(source, env);
  await tick();
  return { nodes, track, stream, doc, posts, utterances,
    count: () => microphoneCount, advance(ms) { now += ms; }, timer: () => timeout };
}

test("disabled dictation opens setup without accessing microphone", async () => {
  const ui = await setup({ voice: false });
  await ui.nodes.mic.onclick();
  assert.equal(ui.count(), 0);
  assert.equal(ui.nodes.panel.open, true);
});

test("recording is opt-in, releases tracks, preserves drafts and requires Send", async () => {
  const ui = await setup();
  const { nodes, posts, track } = ui;
  assert.equal(ui.count(), 0);
  nodes.message.value = "Draft";
  await nodes.mic.onclick();
  assert.equal(nodes.send.disabled, true);
  assert.equal(ui.timer().delay, 30000);
  ui.advance(2000);
  nodes.finish.onclick();
  assert.equal(track.stopped, true);
  await tick();
  assert.deepEqual(posts.map(p => p.url), ["/api/transcribe"]);
  assert.equal(nodes.message.value, "Draft a test phrase");
  assert.equal(nodes.send.disabled, false);
  await nodes.composer.onsubmit({ preventDefault() {} });
  assert.equal(posts[1].url, "/api/chat");
  assert.equal(JSON.parse(posts[1].body).text, "Draft a test phrase");
  assert.equal(ui.utterances.length, 0);
});

test("cancel and hidden windows discard all audio", async () => {
  for (const hidden of [false, true]) {
    const ui = await setup();
    await ui.nodes.mic.onclick();
    if (hidden) { ui.doc.hidden = true; ui.doc.onvisibilitychange(); }
    else ui.nodes.discard.onclick();
    await tick();
    assert.equal(ui.track.stopped, true);
    assert.equal(ui.posts.length, 0);
    assert.equal(ui.nodes.message.disabled, false);
  }
});

test("a permission prompt that resolves after cancel cannot start recording", async () => {
  let resolve;
  const ui = await setup({ grant: () => new Promise(ok => { resolve = ok; }) });
  const request = ui.nodes.mic.onclick();
  ui.nodes.discard.onclick();
  resolve(ui.stream);
  await request;
  assert.equal(ui.track.stopped, true);
  assert.equal(ui.posts.length, 0);
});

test("permission denial leaves text input usable", async () => {
  const ui = await setup({ grant: () => Promise.reject({ name: "NotAllowedError" }) });
  await ui.nodes.mic.onclick();
  assert.equal(ui.nodes.message.disabled, false);
  assert.match(ui.nodes.notice.textContent, /denied/);
});

test("the recording time limit releases the mic and never sends chat", async () => {
  const ui = await setup();
  await ui.nodes.mic.onclick();
  ui.advance(30000);
  ui.timer().fn();
  await tick();
  assert.equal(ui.track.stopped, true);
  assert.deepEqual(ui.posts.map(p => p.url), ["/api/transcribe"]);
});

test("spoken replies select local voices only and clear resets context", async () => {
  const { nodes, posts, utterances } = await setup();
  nodes.read.onclick();
  const send = async () => {
    nodes.message.value = "hello";
    nodes.message.oninput();
    await nodes.composer.onsubmit({ preventDefault() {} });
  };
  await send();
  assert.equal(utterances[0].voice.voiceURI, "local");
  assert.equal(utterances[0].text, "Live reply");
  await send();
  assert.equal(JSON.parse(posts[1].body).history.length, 1);
  nodes.clear.onclick();
  await send();
  assert.equal(JSON.parse(posts[2].body).history.length, 0);
  const noLocal = await setup({ local: false });
  noLocal.nodes.read.onclick();
  assert.equal(noLocal.nodes.test.disabled, true);
  assert.equal(noLocal.nodes.panel.open, true);
});


test("Octopus waits for explicit approval and keeps local results out of cloud history", async () => {
  const ui = await setup({ action: true });
  await ui.nodes.octopusToggle.onclick();
  assert.equal(ui.nodes.octopusToggle.attributes["aria-pressed"], "true");
  ui.nodes.message.value = "open calculator";
  ui.nodes.message.oninput();
  const submission = ui.nodes.composer.onsubmit({ preventDefault() {} });
  await tick();
  assert.equal(ui.nodes.actionDialog.open, true);
  assert.equal(ui.nodes.actionDetails.textContent, "Launch Windows Calculator");
  assert.equal(ui.posts.filter(p => p.url.endsWith("octopus/resolve")).length, 0);
  ui.nodes.actionApprove.onclick();
  await submission;
  const approval = ui.posts.find(p => p.url.endsWith("octopus/resolve"));
  assert.deepEqual(JSON.parse(approval.body), { id: "test-approval", approve: true });
  ui.nodes.message.value = "What is math?";
  ui.nodes.message.oninput();
  await ui.nodes.composer.onsubmit({ preventDefault() {} });
  const payload = JSON.parse(ui.posts.at(-1).body);
  assert.deepEqual(payload.history, []);
});

test("Octopus cancel never sends an approval", async () => {
  const ui = await setup({ action: true });
  ui.nodes.message.value = "open calculator";
  ui.nodes.message.oninput();
  const submission = ui.nodes.composer.onsubmit({ preventDefault() {} });
  await tick();
  ui.nodes.actionCancel.onclick();
  await submission;
  assert.deepEqual(JSON.parse(ui.posts.at(-1).body), { id: "test-approval", approve: false });
});
