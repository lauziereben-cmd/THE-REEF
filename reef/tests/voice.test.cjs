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
    this.dataset = {};
  }
  addEventListener(name, callback) { this["on" + name] = callback; }
  setAttribute(name, value) { this.attributes[name] = value; }
  appendChild(element) { this.children.push(element); }
  append(...elements) { this.children.push(...elements); }
  add(option) { this.value = option.value; }
  replaceChildren() { this.children = []; }
  querySelector() { return this.label ??= new Element(); }
  getContext() { return { clearRect() {}, fillRect() {}, drawImage() {} }; }
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); }
  setSelectionRange() {}
  focus() {}
  remove() {}
  removeAttribute(name) { delete this.attributes[name]; }
  pause() {}
  async play() {}
  get videoWidth() { return 100; }
  get videoHeight() { return 60; }
  toDataURL() { return "data:image/jpeg;base64,TEST"; }
}

async function setup({ voice = true, grant, local = true, action = false, vision = false, displayGrant, memory = false } = {}) {
  const nodes = {};
  for (const [, id] of markup.matchAll(/\bid="([^"]+)"/g)) nodes[id] = new Element();
  const posts = [], utterances = [];
  let memoryRecords = [];
  const track = { stopped: false, stop() { this.stopped = true; } };
  const stream = { getTracks: () => [track] };
  let now = 0, microphoneCount = 0, timeout;
  const displayTrack = { stops: 0, stop() { this.stops++; } };
  const displayStream = { getTracks: () => [displayTrack] };
  let displayCalls = 0;
  const doc = Object.assign(new Element(), {
    body: new Element(), getElementById: id => nodes[id],
    createElement: () => new Element(), createTextNode: value => value,
    querySelectorAll: selector => selector === ".pane" ? ["audio","session","octopus","modules"].map(id => Object.assign(nodes[id],{id})) : [],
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
      getDisplayMedia: async options => { displayCalls++; assert.equal(options.audio, false); return displayGrant ? displayGrant(displayStream) : displayStream; },
    } },
    Blob, AbortSignal, MediaRecorder: Recorder, speechSynthesis: synthesis,
    confirm: () => true,
    createImageBitmap: async () => ({width:100, height:60, close(){}}),
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    Option: class { constructor(text, value) { this.value = value; } },
    performance: { now: () => now },
    setTimeout(fn, delay) { timeout = { fn, delay }; },
    clearTimeout() { timeout = null; },
    requestAnimationFrame() {}, cancelAnimationFrame() {}, addEventListener() {},
    async fetch(url, options) {
      if (!options) return { ok: true, json: async () =>
        ({ voice, vision, live: true, modules: [], limit: 16000, token: "test" }) };
      posts.push({ url, ...options });
      if (url.endsWith("/reef/appearance")) { const {animal,appearance}=JSON.parse(options.body); return {ok:true,json:async()=>({appearance:{[animal]:appearance}})}; }
      if (memory && url.includes("/turtle/")) {
        const body = JSON.parse(options.body);
        if (url.endsWith("settings")) return {ok:true,json:async()=>({enabled:body.enabled,records:body.enabled?memoryRecords:[]})};
        if (url.endsWith("save")) { memoryRecords = [{...body,id:"memory-one"}]; }
        if (url.endsWith("delete") || url.endsWith("clear")) memoryRecords = [];
        return {ok:true,json:async()=>({records:memoryRecords})};
      }
      if (url.endsWith("/specialist")) return {ok:true,json:async()=>({text:"Source review result"})};
      if (url.endsWith("/vision")) return {ok:true, json: async () => ({text:"Screenshot analysis"})};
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
  return { nodes, track, stream, doc, posts, utterances, displayTrack, displayCalls: () => displayCalls,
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


test("Cuttlefish no upload until preview and explicit Share once", async () => {
  const ui = await setup({vision:true});
  ui.nodes.vision.onclick();
  await ui.nodes.visionCapture.onclick();
  assert.equal(ui.displayCalls(), 1);
  assert.ok(ui.displayTrack.stops >= 1);
  assert.equal(ui.posts.length, 0);
  assert.equal(ui.nodes.visionPreview.hidden, false);
  ui.nodes.visionQuestion.value = "What does this error mean?";
  ui.nodes.visionQuestion.oninput();
  assert.equal(ui.nodes.visionSend.disabled, false);
  await ui.nodes.visionSend.onclick();
  assert.equal(ui.posts.length, 1);
  assert.equal(ui.posts[0].url, "/api/vision");
  assert.deepEqual(JSON.parse(ui.posts[0].body), {question:"What does this error mean?", image:"data:image/jpeg;base64,TEST",share:true});
  assert.equal(ui.nodes.visionPreview.hidden, true);
  ui.nodes.message.value = "What is math?";
  ui.nodes.message.oninput();
  await ui.nodes.composer.onsubmit({preventDefault(){}});
  assert.deepEqual(JSON.parse(ui.posts.at(-1).body).history, []);
});

test("Cuttlefish closing during picker prevents later capture or upload", async () => {
  let grant;
  const ui = await setup({vision:true, displayGrant: stream => new Promise(resolve => { grant = () => resolve(stream); })});
  ui.nodes.vision.onclick();
  const capture = ui.nodes.visionCapture.onclick();
  await tick();
  ui.nodes.visionClose.onclick();
  grant();
  await capture;
  assert.ok(ui.displayTrack.stops >= 1);
  assert.equal(ui.nodes.visionPreview.hidden, true);
  assert.equal(ui.posts.length, 0);
});

test("Cuttlefish saved screenshot stays local on discard", async () => {
  const ui = await setup({vision:true});
  ui.nodes.vision.onclick();
  ui.nodes.visionFile.files = [{type:"image/png",size:200}];
  await ui.nodes.visionFile.onchange();
  assert.equal(ui.nodes.visionPreview.hidden, false);
  ui.nodes.visionDiscard.onclick();
  assert.equal(ui.nodes.visionPreview.hidden, true);
  assert.equal(ui.posts.length, 0);
});


test("reef home opens real modules and keeps composer chat available", async () => {
  const ui = await setup({vision:true});
  assert.equal(ui.nodes.reefScene.hidden, false);
  ui.nodes.reefShark.onclick();
  await ui.nodes.animalOpen.onclick();
  assert.equal(ui.nodes.hero.hidden, false);
  assert.equal(ui.nodes.reefScene.hidden, true);
  ui.nodes.reefHome.onclick();
  assert.equal(ui.nodes.reefScene.hidden, false);
  ui.nodes.reefDolphin.onclick();
  await ui.nodes.animalOpen.onclick();
  assert.equal(ui.nodes.audio.hidden, false);
  assert.equal(ui.nodes.panel.open, true);
  ui.nodes.close.onclick();
  ui.nodes.reefCuttlefish.onclick();
  await ui.nodes.animalOpen.onclick();
  assert.equal(ui.nodes.visionDialog.open, true);
  ui.nodes.visionClose.onclick();
  ui.nodes.reefManta.onclick();
  await ui.nodes.animalOpen.onclick();
  assert.equal(ui.nodes.specialistDialog.open,true);
  assert.match(ui.nodes.specialistTitle.textContent,/Manta/);
  assert.equal(ui.posts.length, 0);
});

test("Turtle stores only explicit records and shares only through user draft", async () => {
  const ui = await setup({memory:true});
  await ui.nodes.reefTurtle.onclick();
  await ui.nodes.animalOpen.onclick();
  assert.equal(ui.nodes.turtleContent.hidden, true);
  await ui.nodes.turtleToggle.onclick();
  ui.nodes.turtleNew.onclick();
  ui.nodes.turtleName.value = "Project";
  ui.nodes.turtleBody.value = "THE REEF";
  await ui.nodes.turtleSave.onclick();
  assert.equal(ui.posts.at(-1).url, "/api/turtle/save");
  const record = ui.nodes.turtleList.children[0];
  const actions = record.children[2];
  actions.children[1].onclick();
  assert.match(ui.nodes.message.value, /THE REEF/);
  assert.equal(ui.posts.filter(p => p.url === "/api/chat").length, 0);
  await ui.nodes.composer.onsubmit({preventDefault(){}});
  assert.match(JSON.parse(ui.posts.at(-1).body).text, /THE REEF/);
});

test("Turtle chat save requires review and excludes local actions", async () => {
  const ui = await setup({memory:true,action:true,vision:true});
  ui.nodes.message.value = "What is math?";
  ui.nodes.message.oninput();
  await ui.nodes.composer.onsubmit({preventDefault(){}});
  ui.nodes.reefHome.onclick();
  await ui.nodes.reefTurtle.onclick();
  await ui.nodes.animalOpen.onclick();
  await ui.nodes.turtleToggle.onclick();
  ui.nodes.turtleSaveChat.onclick();
  assert.match(ui.nodes.turtleBody.value, /What is math/);
  assert.equal(ui.posts.filter(p => p.url.endsWith("/save")).length, 0);
  await ui.nodes.turtleSave.onclick();
  assert.equal(ui.posts.at(-1).url, "/api/turtle/save");
  assert.equal(JSON.parse(ui.posts.at(-1).body).kind, "chat");
});

test("animal customization saves locally and opening specialist makes no AI request", async () => {
  const ui=await setup();
  ui.nodes.reefManta.onclick();
  assert.equal(ui.nodes.animalDialog.open,true);
  ui.nodes.animalNickname.value="Glider";
  ui.nodes.animalColor.value="violet";
  ui.nodes.animalPattern.value="speckles";
  ui.nodes.animalSize.value="115";
  ui.nodes.animalSpeed.value="80";
  await ui.nodes.animalSave.onclick();
  assert.deepEqual(JSON.parse(ui.posts[0].body),{animal:"manta",appearance:{nickname:"Glider",color:"violet",size:115,speed:80,pattern:"speckles"}});
  assert.equal(ui.posts[0].url,"/api/reef/appearance");
  await ui.nodes.animalOpen.onclick();
  assert.equal(ui.nodes.specialistDialog.open,true);
  ui.nodes.specialistClose.onclick();
  ui.nodes.reefManta.onclick();
  assert.equal(ui.nodes.animalNickname.value,"Glider");
  assert.equal(ui.nodes.animalPattern.value,"speckles");
  assert.equal(ui.posts.length,1);
});

test("Manta makes no model call until send and only sends reviewed text",async()=>{
  const ui=await setup();ui.nodes.reefManta.onclick();await ui.nodes.animalOpen.onclick();
  assert.equal(ui.posts.length,0);
  ui.nodes.specialistQuestion.value="Compare the claims";
  ui.nodes.specialistContext.value="Source A and Source B";
  await ui.nodes.specialistSend.onclick();
  assert.equal(ui.posts[0].url,"/api/specialist");
  assert.deepEqual(JSON.parse(ui.posts[0].body),{module:"manta",question:"Compare the claims",context:"Source A and Source B"});
  assert.equal(ui.nodes.specialistResult.textContent,"Source review result");
});
