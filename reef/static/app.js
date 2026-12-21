"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const input = $("message"), chat = $("chat"), panel = $("panel");
  const synth = window.speechSynthesis;
  const availableFormats = ["audio/webm", "audio/ogg", "audio/mp4"];
  const format = window.MediaRecorder &&
    availableFormats.find(mime => MediaRecorder.isTypeSupported(mime));
  const supportsMic = Boolean(navigator.mediaDevices?.getUserMedia && format);
  let session, capture, speaking, localVoices = [];
  let readReplies = false, busy = false;
  let visionDraft = null, visionJob = null;
  const history = [], archive = [];
  let records = [], editing = null, memoryBusy = false;

  function notice(text = "", error = false) {
    $("notice").hidden = !text;
    $("notice").classList.toggle("error", error);
    $("notice").textContent = text;
  }
  function controls() {
    const locked = busy || !!capture || !session;
    $("send").disabled = locked || !input.value.trim() || input.value.length > session.limit;
    input.disabled = !session || !!capture;
    $("new").hidden = !chat.children.length && !input.value;
    $("new").disabled = locked;
    $("mic").disabled = locked;
    $("vision").disabled = locked;
    $("reefHome").disabled = locked;
    $("settings").disabled = locked;
    $("octopusToggle").disabled = locked;
    $("mode").disabled = locked;
    $("read").disabled = !session || !!capture;
    $("read").setAttribute("aria-pressed", String(readReplies));
    $("read").querySelector("span").textContent = readReplies ? "Voice replies on" : "Voice replies";
    $("send").title = busy ? "Waiting for Reef Shark" : "Send message";
  }
  function updateInput() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 150) + "px";
    controls();
  }
  async function postResult(route, body, type = "application/json") {
    const response = await fetch("/api/" + route, {
      method: "POST", headers: { "Content-Type": type, "X-Reef-Session": session.token },
      body, signal: AbortSignal.timeout(180000),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Please try again.");
    return result;
  }
  async function post(route, body, type = "application/json") {
    return (await postResult(route, body, type)).text;
  }
  function errorText(error) {
    if (error.name === "TimeoutError") return "Request timed out. Check the terminal and try again.";
    if (error instanceof TypeError) return "Connection lost. Check that THE REEF is still running.";
    return error.message;
  }
  function openPane(name) {
    for (const pane of document.querySelectorAll(".pane")) pane.hidden = pane.id !== name;
    for (const button of document.querySelectorAll("[data-tab]")) {
      button.setAttribute("aria-pressed", String(button.dataset.tab === name));
    }
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
  }
  document.querySelectorAll("[data-tab]").forEach(button => {
    button.onclick = () => openPane(button.dataset.tab);
  });
  function renderOctopus() {
    $("octopusStatus").textContent = session.octopus ? "Enabled for this launch" : "Off";
    $("octopusToggle").textContent = session.octopus ? "Disable OCTOPUS" : "Enable OCTOPUS";
    $("octopusToggle").setAttribute("aria-pressed", String(!!session.octopus));
  }
  $("octopusToggle").onclick = async () => {
    if (busy || capture || !session) return;
    busy = true;
    controls();
    try {
      const result = await postResult("octopus/settings", JSON.stringify({enabled: !session.octopus}));
      session.octopus = result.enabled;
      renderOctopus();
    } catch (error) {
      $("octopusStatus").textContent = errorText(error);
    } finally {
      busy = false;
      controls();
    }
  };
  for (const [id, command] of [
    ["tryCalc", "Open calculator"], ["tryNotepad", "Open notepad"],
    ["tryFiles", "Open documents"], ["tryGithub", "Open github"],
    ["tryFind", "Find files named "],
  ]) {
    $(id).onclick = () => {
      if (busy || capture) return;
      panel.close();
      input.value = command;
      updateInput();
      input.focus();
    };
  }
  function showReef() {
    $("reefScene").hidden = false;
    $("hero").hidden = true;
    chat.hidden = true;
    document.body.classList.remove("active");
    document.body.classList.add("reef-view");
  }
  function showShark() {
    $("reefScene").hidden = true;
    document.body.classList.remove("reef-view");
    const hasChat = !!chat.children.length;
    $("hero").hidden = hasChat;
    chat.hidden = !hasChat;
    document.body.classList.toggle("active", hasChat);
  }
  function showChat() {
    $("reefScene").hidden = true;
    document.body.classList.remove("reef-view");
    document.body.classList.add("active");
    $("hero").hidden = true;
    chat.hidden = false;
  }
  $("reefHome").onclick = () => { if (!busy && !capture) showReef(); };
  function describeModule(name, description) {
    $("moduleTitle").textContent = name;
    $("moduleDescription").textContent = description;
    $("moduleDialog").showModal();
  }
  $("moduleClose").onclick = () => $("moduleDialog").close();
  const turtleDialog = $("turtleDialog");
  function renderMemory() {
    $("turtleState").textContent = session.turtle ? "Enabled for this launch" : "Off";
    $("turtleToggle").textContent = session.turtle ? "Disable memory" : "Enable memory";
    $("turtleToggle").setAttribute("aria-pressed", String(!!session.turtle));
    $("turtleContent").hidden = !session.turtle;
    for (const id of ["turtleToggle", "turtleNew", "turtleClear", "turtleSave", "turtleCancel", "turtleSearch", "turtleKind", "turtleName", "turtleBody"])
      $(id).disabled = memoryBusy;
    $("turtleSaveChat").disabled = memoryBusy || !archive.length;
    $("turtleClear").disabled = memoryBusy || !records.length;
    const list = $("turtleList");
    list.replaceChildren();
    if (!session.turtle) return;
    const query = $("turtleSearch").value.trim().toLowerCase();
    const matches = records.filter(record => (record.title + " " + record.body).toLowerCase().includes(query));
    if (!matches.length) {
      const empty = document.createElement("p");
      empty.textContent = query ? "No matching records." : "No saved memories yet.";
      list.append(empty);
    }
    for (const record of matches) {
      const item = document.createElement("article");
      item.className = "memory-record";
      const title = document.createElement("strong");
      title.textContent = record.title;
      const preview = document.createElement("p");
      preview.textContent = record.body.slice(0, 180) + (record.body.length > 180 ? "…" : "");
      const actions = document.createElement("div");
      actions.className = "buttons";
      for (const [label, callback] of [
        ["Edit", () => editMemory(record)],
        ["Use in chat", () => {
          const draft = "Saved " + record.kind + " — " + record.title + ":\n" + record.body + "\n\nMy question: ";
          if ((input.value + draft).length > session.limit) {
            $("turtleNotice").textContent = "This record and your draft are too long. Shorten the record or your draft first.";
            return;
          }
          turtleDialog.close();
          showShark();
          insertText(draft);
        }],
        ["Delete", () => {
          if (window.confirm("Delete this saved memory?")) memoryRequest("delete", {id:record.id});
        }]
      ]) {
        const button = document.createElement("button");
        button.className = "secondary";
        button.textContent = label;
        button.disabled = memoryBusy;
        button.onclick = callback;
        actions.append(button);
      }
      item.append(title, preview, actions);
      list.append(item);
    }
  }
  function editMemory(record = null) {
    editing = record?.id ?? null;
    $("turtleEditor").hidden = false;
    $("turtleEditorTitle").textContent = editing ? "Edit memory" : "New memory";
    $("turtleKind").value = record?.kind || "note";
    $("turtleName").value = record?.title || "";
    $("turtleBody").value = record?.body || "";
    $("turtleName").focus();
  }
  function cancelEdit() {
    editing = null;
    $("turtleEditor").hidden = true;
    $("turtleName").value = "";
    $("turtleBody").value = "";
  }
  async function memoryRequest(operation, payload) {
    if (memoryBusy || busy || capture || !session) return false;
    memoryBusy = true;
    $("turtleNotice").textContent = "";
    renderMemory();
    try {
      const result = await postResult("turtle/" + operation, JSON.stringify(payload));
      if (typeof result.enabled === "boolean") session.turtle = result.enabled;
      records = result.records || [];
      if (operation === "save" || operation === "delete" || operation === "clear" || !session.turtle) cancelEdit();
      $("turtleNotice").textContent = operation === "save" ? "Saved on this device." : operation === "delete" || operation === "clear" ? "Deleted." : "";
      return true;
    } catch (error) {
      $("turtleNotice").textContent = errorText(error);
      return false;
    } finally {
      memoryBusy = false;
      renderMemory();
    }
  }
  async function openMemory() {
    if (busy || capture || !session) return;
    $("turtleNotice").textContent = "";
    $("turtleSearch").value = "";
    renderMemory();
    turtleDialog.showModal();
    if (session.turtle) await memoryRequest("list", {});
  }
  $("turtleClose").onclick = () => { if (!memoryBusy) turtleDialog.close(); };
  turtleDialog.addEventListener("close", () => { records = []; cancelEdit(); });
  $("turtleToggle").onclick = () => memoryRequest("settings", {enabled: !session.turtle});
  $("turtleSearch").addEventListener("input", renderMemory);
  $("turtleNew").onclick = () => editMemory();
  $("turtleCancel").onclick = cancelEdit;
  $("turtleSaveChat").onclick = () => {
    if (!archive.length) return;
    editMemory({kind:"chat",title:"Conversation",body:archive.join("\n\n").slice(-12000)});
  };
  $("turtleSave").onclick = () => memoryRequest("save", {
    id:editing, kind:$("turtleKind").value, title:$("turtleName").value, body:$("turtleBody").value
  });
  $("turtleClear").onclick = () => {
    if (window.confirm("Delete every saved memory and conversation from this device?"))
      memoryRequest("clear", {confirm:true});
  };
  const destinations = {
    Shark: showShark, Dolphin: () => openPane("audio"), Coral: () => openPane("session"),
    Octopus: () => openPane("octopus"), Cuttlefish: () => $("vision").onclick(), Turtle: openMemory,
    Moray: () => describeModule("Moray · Safety controls", "Desktop actions require one-time approval. Screenshots require explicit sharing. Memory is local and opt-in. AI replies cannot execute desktop or shell commands."),
    Manta: () => openSpecialist("manta"),
    Marlin: () => openSpecialist("marlin"),
    Remora: () => $("remoraDialog").showModal(),
    Jellyfish: openReminders,
    School: () => openSpecialist("school"),
  };
  const specialistDialog=$("specialistDialog"), reminderDialog=$("reminderDialog"), remoraDialog=$("remoraDialog");
  let specialistName="manta", specialistBusy=false, reminderBusy=false, reminders=[];
  const specialistInfo={
    manta:["Manta · Research","Review source excerpts and compare evidence. Open web search to find sources yourself; Manta does not automatically browse or verify links."],
    marlin:["Marlin · Coding","Review pasted code, explain issues and suggest changes. Marlin does not execute code or edit files."],
    school:["School · Project planning","Create a structured plan with suggested specialist roles. One model response; no independent agents are launched."],
  };
  function openSpecialist(name,context=""){
    specialistName=name;
    $("specialistTitle").textContent=specialistInfo[name][0];
    $("specialistDescription").textContent=specialistInfo[name][1];
    $("specialistQuestion").value="";$("specialistContext").value=context;
    $("specialistSearch").hidden=name!=="manta";
    $("specialistResult").hidden=true;$("specialistResult").textContent="";
    $("specialistStatus").textContent=session?.live?"Send shares your question and selected context with the configured provider.":"Preview mode: no model calls.";
    specialistDialog.showModal();
  }
  $("specialistSearch").onclick=()=>{
    const q=$("specialistQuestion").value.trim();
    if(q)window.open("https://www.google.com/search?q="+encodeURIComponent(q.slice(0,300)),"_blank","noopener,noreferrer");
    else $("specialistStatus").textContent="Enter a search topic first.";
  };
  $("specialistClose").onclick=()=>{if(!specialistBusy)specialistDialog.close();};
  specialistDialog.addEventListener("cancel",event=>{if(specialistBusy)event.preventDefault();});
  $("specialistSend").onclick=async()=>{
    const question=$("specialistQuestion").value.trim(),context=$("specialistContext").value.trim();
    if(specialistBusy||busy||capture||!question){if(!question)$("specialistStatus").textContent="Enter a question first.";return;}
    specialistBusy=true;busy=true;controls();$("specialistSend").disabled=true;$("specialistClose").disabled=true;
    $("specialistStatus").textContent="Working…";$("specialistResult").hidden=true;
    try{
      const result=await postResult("specialist",JSON.stringify({module:specialistName,question,context}));
      $("specialistResult").textContent=result.text;$("specialistResult").hidden=false;
      $("specialistStatus").textContent="Complete.";
    }catch(error){$("specialistStatus").textContent=errorText(error);}
    finally{specialistBusy=false;busy=false;controls();$("specialistSend").disabled=false;$("specialistClose").disabled=false;}
  };
  function dueBadge(){
    const due=reminders.filter(r=>!r.done&&r.due<=Date.now()/1000).length;
    $("reminderBadge").hidden=!due;
    $("reminderBadge").textContent=due+" due";
  }
  function renderReminders(){
    const list=$("reminderList");list.replaceChildren();
    const sorted=[...reminders].sort((a,b)=>a.due-b.due);
    for(const r of sorted){
      const row=document.createElement("div");row.className="reminder-item";
      const title=document.createElement("strong");title.textContent=r.title;
      const detail=document.createElement("p");detail.textContent=(r.done?"Completed · ":r.due<=Date.now()/1000?"Due · ":"Upcoming · ")+new Date(r.due*1000).toLocaleString();
      const buttons=document.createElement("div");buttons.className="buttons";
      for(const [label,operation] of [["Complete","complete"],["Delete","delete"]]){
        if(r.done&&operation==="complete")continue;
        const b=document.createElement("button");b.className="secondary";b.textContent=label;b.onclick=()=>reminderRequest({operation,id:r.id});buttons.append(b);
      }
      row.append(title,detail,buttons);list.append(row);
    }
    if(!sorted.length){const empty=document.createElement("p");empty.textContent="No reminders yet.";list.append(empty);}
    dueBadge();
  }
  async function reminderRequest(payload){
    if(reminderBusy||busy||capture)return;
    reminderBusy=true;$("reminderAdd").disabled=true;
    try{
      const result=await postResult("reminders",JSON.stringify(payload));reminders=result.items;renderReminders();
      $("reminderStatus").textContent=payload.operation==="add"?"Reminder saved locally.":"";
      if(payload.operation==="add"){$("reminderName").value="";$("reminderDue").value="";}
    }catch(error){$("reminderStatus").textContent=errorText(error);}
    finally{reminderBusy=false;$("reminderAdd").disabled=false;}
  }
  function openReminders(){if(busy||capture||!session)return;renderReminders();if(!reminderDialog.open)reminderDialog.showModal();return reminderRequest({operation:"list"});}
  $("reminderBadge").onclick=openReminders;$("reminderClose").onclick=()=>reminderDialog.close();
  $("reminderAdd").onclick=()=>{
    const title=$("reminderName").value.trim(),due=Math.floor(new Date($("reminderDue").value).getTime()/1000);
    if(!title||!Number.isFinite(due)){$("reminderStatus").textContent="Enter a reminder and a date.";return;}
    return reminderRequest({operation:"add",title,due});
  };
  window.setInterval?.(()=>{dueBadge();if(reminderDialog.open&&!reminderBusy)renderReminders();},15000);
  $("remoraClose").onclick=()=>remoraDialog.close();
  $("remoraFile").onchange=async()=>{
    const f=$("remoraFile").files?.[0];if(!f)return;
    if(f.size>64000){$("remoraStatus").textContent="Choose a text file smaller than 64 KB.";return;}
    try{const content=await f.text();if(content.includes("\u0000"))throw Error();$("remoraText").value=content.slice(0,10000);$("remoraStatus").textContent=content.length>10000?"Preview shortened to 10,000 characters.":"Loaded locally.";}
    catch{$("remoraStatus").textContent="That file could not be read as text.";}
  };
  for(const [id,name] of [["remoraManta","manta"],["remoraMarlin","marlin"]])$(id).onclick=()=>{
    const content=$("remoraText").value.slice(0,10000);remoraDialog.close();openSpecialist(name,content);
  };
  $("remoraChat").onclick=()=>{const content=$("remoraText").value.trim();if(!content)return;
    const merged=[input.value,content].filter(Boolean).join("\n\n");
    if(merged.length>session.limit){$("remoraStatus").textContent="The text and chat draft exceed the message limit.";return;}
    input.value=merged;remoraDialog.close();showShark();updateInput();input.focus();
  };
  const habitats = {
    Shark: "Reef Shark · Chat — patrols the open reef channel.",
    Dolphin: "Dolphin · Voice — swims near the bright surface.",
    Manta: "Manta · Source review — glides above the reef slope.",
    Marlin: "Marlin · Code review — cruises the open upper water.",
    Turtle: "Turtle · Memory — grazes near the reef and seafloor.",
    Cuttlefish: "Cuttlefish · Screen analysis — hovers by the coral wall.",
    Octopus: "Octopus · Desktop control — stays near its rocky shelter.",
    Jellyfish: "Jellyfish · Reminders — drifts with the current.",
    Remora: "Remora · Text import — travels beside Reef Shark.",
    Coral: "Coral · AI engine — anchored on the reef floor.",
    Moray: "Moray · Safety — shelters inside a rocky crevice.",
    School: "School · Project planning — fish travel together over the reef.",
  };
  const animalDialog = $("animalDialog");
  const defaultLook = {nickname:"",color:"natural",size:100,speed:100,pattern:"natural"};
  let chosenAnimal = null, savingAppearance = false;
  function readLook() {
    return {nickname:$("animalNickname").value.trim(),color:$("animalColor").value,
      size:Number($("animalSize").value),speed:Number($("animalSpeed").value),pattern:$("animalPattern").value||"natural"};
  }
  function previewLook() {
    const look = readLook();
    const realistic=window.Reef3D?.preview($("animalPreview"),chosenAnimal?.toLowerCase(),look);
    if(!realistic)window.ReefArt?.drawAnimal($("animalPreview"),0,look.pattern);
    $("animalPreview").style.filter = realistic?"none":"hue-rotate("+(window.ReefMotion?.colors[look.color]||0)+"deg)";
    $("animalPreview").style.transform = "scale("+look.size/100+")";
    $("animalSizeValue").textContent = look.size+"%";
    $("animalSpeedValue").textContent = chosenAnimal==="Coral"?"Anchored":chosenAnimal==="Remora"?"Follows shark":look.speed+"%";
  }
  function fillLook(look) {
    $("animalNickname").value=look.nickname;
    $("animalColor").value=look.color;
    $("animalPattern").value=look.pattern;
    $("animalSize").value=String(look.size);
    $("animalSpeed").value=String(look.speed);
    previewLook();
  }
  function openAnimal(animal) {
    if(busy||capture||!session||savingAppearance)return;
    chosenAnimal=animal;
    const name=animal.toLowerCase();
    $("animalTitle").textContent=animal==="Shark"?"Reef Shark":animal;
    $("animalHabitat").textContent=habitats[animal];
    $("animalPreview").dataset.animal=name;
    window.ReefArt?.drawAnimal($("animalPreview"));
    $("animalSpeed").disabled=animal==="Coral"||animal==="Remora";
    fillLook({...defaultLook,...session.appearance?.[name]});
    $("animalStatus").textContent=animal==="Remora"?"Remora matches Reef Shark’s swimming speed. Appearance stays on this device.":"Appearance is saved only on this device.";
    animalDialog.showModal();
  }
  async function saveLook() {
    if(savingAppearance||!chosenAnimal||busy||capture)return;
    savingAppearance=true;
    for(const id of ["animalSave","animalOpen","animalClose","animalReset"])$(id).disabled=true;
    try {
      const result=await postResult("reef/appearance",JSON.stringify({animal:chosenAnimal.toLowerCase(),appearance:readLook()}));
      session.appearance=result.appearance;
      window.ReefMotion?.apply(session.appearance);
      $("animalStatus").textContent="Appearance saved on this device.";
    }catch(error){$("animalStatus").textContent=errorText(error);}
    finally{
      savingAppearance=false;
      for(const id of ["animalSave","animalOpen","animalClose","animalReset"])$(id).disabled=false;
    }
  }
  for(const animal of Object.keys(destinations)){
    $("reef"+animal).onclick=()=>openAnimal(animal);
    const option=document.createElement("option");option.value=animal;option.textContent=animal==="Shark"?"Reef Shark":animal;$("reefFind").appendChild(option);
  }
  $("reefFind").onchange=()=>{const name=$("reefFind").value;$("reefFind").value="";if(destinations[name])openAnimal(name);};
  for(const id of ["animalColor","animalSize","animalSpeed","animalPattern"])$(id).oninput=previewLook;
  $("animalReset").onclick=()=>{fillLook(defaultLook);return saveLook();};
  $("animalSave").onclick=saveLook;
  $("animalClose").onclick=()=>{if(!savingAppearance)animalDialog.close();};
  animalDialog.addEventListener("cancel",event=>{if(savingAppearance)event.preventDefault();});
  $("animalOpen").onclick=()=>{if(!savingAppearance&&chosenAnimal&&!busy&&!capture){animalDialog.close();return destinations[chosenAnimal]();}};
  const visionDialog = $("visionDialog");
  function updateVision() {
    const supported = !!session?.vision;
    $("visionOptions").hidden = !supported;
    $("visionCapture").disabled = !supported || !!visionJob || !navigator.mediaDevices?.getDisplayMedia;
    $("visionFile").disabled = !supported || !!visionJob;
    $("visionSend").disabled = !supported || !!visionJob || !visionDraft ||
      !$("visionQuestion").value.trim() || busy;
    $("visionPreview").hidden = !visionDraft;
    if (visionDraft) $("visionPreview").src = visionDraft;
    else $("visionPreview").removeAttribute("src");
  }
  function stopVisionJob(job) {
    job?.stream?.getTracks().forEach(track => track.stop());
    if (job?.video) {
      job.video.pause();
      job.video.srcObject = null;
    }
  }
  function discardVision(message = "No screenshot selected.") {
    stopVisionJob(visionJob);
    visionJob = null;
    visionDraft = null;
    $("visionFile").value = "";
    $("visionStatus").textContent = message;
    updateVision();
  }
  function encodeFrame(source, width, height) {
    if (!width || !height) throw new Error("No image frame was available.");
    const scale = Math.min(1, 2048 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    let image = canvas.toDataURL("image/jpeg", .92);
    if (image.length > 4 * 1024 * 1024) image = canvas.toDataURL("image/jpeg", .75);
    canvas.width = canvas.height = 0;
    if (!image.startsWith("data:image/jpeg;base64,") || image.length > 4 * 1024 * 1024)
      throw new Error("Screenshot is too large. Choose a smaller image.");
    return image;
  }
  function showVision(image) {
    visionDraft = image;
    $("visionStatus").textContent = "Preview only — not shared. Review the image before sending.";
    updateVision();
  }
  $("vision").onclick = () => {
    if (busy || capture || !session) return;
    discardVision();
    $("visionQuestion").value = input.value.trim().slice(0, 2000);
    $("visionIntro").textContent = session.vision
      ? "Choose one window or screenshot. Review it before sending. Capture stops after one frame; no audio is captured."
      : "Screenshot analysis requires ChatGPT plan mode 5 or 6 and a model that supports images.";
    updateVision();
    visionDialog.showModal();
  };
  $("visionClose").onclick = () => visionDialog.close();
  visionDialog.addEventListener("close", () => {
    discardVision();
    $("visionQuestion").value = "";
  });
  $("visionDiscard").onclick = () => discardVision("Screenshot discarded.");
  $("visionQuestion").addEventListener("input", updateVision);
  $("visionCapture").onclick = async () => {
    if (!session?.vision || visionJob || !visionDialog.open) return;
    discardVision("Choose a window in your browser’s capture picker.");
    const job = {};
    visionJob = job;
    updateVision();
    let timer;
    try {
      job.stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      if (visionJob !== job || !visionDialog.open) return;
      const video = document.createElement("video");
      job.video = video;
      video.muted = true;
      video.playsInline = true;
      video.srcObject = job.stream;
      await Promise.race([
        video.play(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Capture timed out.")), 8000); }),
      ]);
      if (visionJob !== job || !visionDialog.open) return;
      const image = encodeFrame(video, video.videoWidth, video.videoHeight);
      stopVisionJob(job);
      showVision(image);
    } catch (error) {
      if (visionJob === job) $("visionStatus").textContent = "No screenshot captured. You can choose a saved screenshot instead.";
    } finally {
      clearTimeout(timer);
      stopVisionJob(job);
      if (visionJob === job) {
        visionJob = null;
        updateVision();
      }
    }
  };
  $("visionFile").onchange = async () => {
    if (!session?.vision || visionJob || !visionDialog.open) return;
    const file = $("visionFile").files?.[0];
    if (!file) return;
    discardVision("Preparing local preview…");
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 12 * 1024 * 1024) {
      $("visionStatus").textContent = "Choose a PNG or JPEG screenshot under 12 MB.";
      return;
    }
    const job = {};
    visionJob = job;
    updateVision();
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
      if (visionJob !== job || !visionDialog.open) return;
      showVision(encodeFrame(bitmap, bitmap.width, bitmap.height));
    } catch (error) {
      if (visionJob === job) $("visionStatus").textContent = "Could not open this screenshot. Choose another image.";
    } finally {
      bitmap?.close();
      if (visionJob === job) {
        visionJob = null;
        updateVision();
      }
    }
  };
  $("visionSend").onclick = async () => {
    if ($("visionSend").disabled || !visionDialog.open || !visionDraft || busy || visionJob) return;
    const question = $("visionQuestion").value.trim();
    const image = visionDraft;
    busy = true;
    visionDialog.close();
    discardVision();
    silence();
    showChat();
    append("user", "Screenshot question: " + question);
    const pending = append("pending", "Analyzing the shared screenshot…");
    controls();
    try {
      const result = await postResult("vision", JSON.stringify({question, image, share: true}));
      pending.remove();
      append("vision", result.text);
    } catch (error) {
      pending.remove();
      append("error", errorText(error));
    } finally {
      busy = false;
      controls();
    }
  };
  function approveAction(action) {
    const dialog = $("actionDialog");
    $("actionDetails").textContent = action.description;
    return new Promise(resolve => {
      let approved = false;
      $("actionApprove").onclick = () => { approved = true; dialog.close(); };
      $("actionCancel").onclick = () => dialog.close();
      dialog.onclose = () => { dialog.onclose = null; resolve(approved); };
      dialog.showModal();
    });
  }
  $("mode").onclick = () => openPane("session");
  $("settings").onclick = () => openPane("audio");
  $("close").onclick = () => panel.close();
  panel.addEventListener("close", () => {
    if (speaking?.button === $("test")) silence();
  });
  $("new").onclick = () => $("confirm").showModal();
  $("keep").onclick = () => $("confirm").close();
  $("clear").onclick = () => {
    silence();
    $("confirm").close();
    document.body.classList.remove("active");
    chat.replaceChildren();
    history.length = 0;
    archive.length = 0;
    showReef();
    input.value = "";
    notice();
    updateInput();
    input.focus();
  };

  // Exclude network voices. Voice selection and chat are in-memory only.
  function loadVoices() {
    const old = $("voices").value;
    localVoices = (synth?.getVoices() || []).filter(v => v.localService === true);
    $("voices").replaceChildren();
    for (const voice of localVoices) {
      $("voices").add(new Option(voice.name + " (" + voice.lang + ")", voice.voiceURI));
    }
    if (localVoices.some(v => v.voiceURI === old)) $("voices").value = old;
    else {
      const preferred = localVoices.find(v => v.lang.startsWith("en"));
      if (preferred) $("voices").value = preferred.voiceURI;
    }
    if (!localVoices.length) {
      $("voices").add(new Option("No local voice available"));
      readReplies = false;
      silence();
    }
    $("voices").disabled = $("test").disabled = !localVoices.length;
    $("voiceStatus").textContent = localVoices.length ? "" : "Install a local speech voice or try Edge.";
    controls();
  }
  function silence() {
    if (speaking) {
      speaking.button.textContent = speaking.label;
      speaking = null;
    }
    synth?.cancel();
  }
  function speak(text, button) {
    const stop = speaking?.button === button;
    silence();
    if (stop) return;
    const voice = localVoices.find(v => v.voiceURI === $("voices").value);
    if (!voice) { openPane("audio"); return; }
    const job = { button, label: button.textContent };
    speaking = job;
    button.textContent = "Stop speaking";
    // Some local engines stop in the middle of very long utterances.
    const chunks = text.match(/[\s\S]{1,190}(?:\s|$)|[\s\S]{1,190}/gu) || [];
    function next() {
      if (speaking !== job) return;
      if (!chunks.length) { silence(); return; }
      const utterance = new SpeechSynthesisUtterance(chunks.shift());
      utterance.voice = voice;
      utterance.lang = voice.lang;
      job.current = utterance;
      utterance.onend = next;
      utterance.onerror = () => {
        if (speaking !== job) return;
        silence();
        if (panel.open) $("voiceStatus").textContent = "Playback failed. Try another voice.";
        else notice("Playback failed. Try another voice in Settings.", true);
      };
      synth.speak(utterance);
    }
    next();
  }
  $("test").onclick = () => speak("This is Dolphin. Your voice replies are ready.", $("test"));
  $("voices").onchange = silence;
  $("read").onclick = () => {
    if (!localVoices.length) { openPane("audio"); return; }
    readReplies = !readReplies;
    if (!readReplies) silence();
    controls();
  };
  synth?.addEventListener("voiceschanged", loadVoices);
  loadVoices();

  function append(kind, value) {
    const message = document.createElement("article");
    message.className = kind;
    if (kind === "user") message.setAttribute("aria-label", "You");
    else {
      const name = document.createElement("strong");
      name.textContent = kind === "error" ? "Message failed" : kind === "local" ? "OCTOPUS · Local" : kind === "vision" ? "CUTTLEFISH · Screenshot analysis" : "Reef Shark";
      message.append(name);
    }
    message.append(document.createTextNode(value));
    if (kind === "assistant") {
      const play = document.createElement("button");
      play.textContent = "Read aloud";
      play.onclick = () => { if (!capture) speak(value, play); };
      message.append(play);
      if (readReplies) speak(value, play);
    }
    chat.append(message);
    chat.scrollTop = chat.scrollHeight;
    return message;
  }
  $("composer").onsubmit = async event => {
    event.preventDefault();
    if ($("send").disabled) return;
    const message = input.value.trim();
    busy = true;
    silence();
    notice();
    showChat();
    input.value = "";
    append("user", message);
    updateInput();
    input.focus();
    const pending = append("pending", "Working…");
    try {
      let result = await postResult("chat", JSON.stringify({ text: message, history }));
      if (result.action) {
        pending.remove();
        const approved = await approveAction(result.action);
        result = await postResult("octopus/resolve", JSON.stringify({id: result.action.id, approve: approved}));
      }
      const text = result.text;
      if (!result.local) {
        archive.push("You: " + message + "\nReef Shark: " + text);
        while (archive.length > 1 && archive.join("\n\n").length > 12000) archive.shift();
        if (archive[0]?.length > 12000) archive[0] = archive[0].slice(0, 12000);
      }
      if (session.live && !result.local) {
        history.push({ question: message, answer: text });
        while (history.length > 3 || history.reduce((size, turn) =>
          size + turn.question.length + turn.answer.length + 20, 0) > 6000) history.shift();
      }
      pending.remove();
      append(result.local ? "local" : "assistant", text);
    } catch (error) {
      pending.remove();
      const failed = append("error", errorText(error));
      const restore = document.createElement("button");
      restore.textContent = "Restore to draft";
      restore.onclick = () => { if (!capture) insertText(message); };
      failed.append(restore);
      chat.scrollTop = chat.scrollHeight;
    } finally {
      busy = false;
      controls();
    }
  };
  input.addEventListener("input", updateInput);
  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!$("send").disabled) $("composer").requestSubmit();
    }
  });
  function insertText(value) {
    input.value = [input.value.trimEnd(), value.trim()].filter(Boolean).join(" ");
    updateInput();
    if (input.value.length > session.limit) notice("Shorten the draft to 16,000 characters.", true);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    input.scrollTop = input.scrollHeight;
  }

  function release(job) {
    clearTimeout(job.timeout);
    cancelAnimationFrame(job.frame);
    job.stream?.getTracks().forEach(track => track.stop());
    if (job.context && job.context.state !== "closed") job.context.close().catch(() => {});
    window.reefLevel = 0;
  }
  function resetRecording() {
    capture = null;
    $("recording").hidden = true;
    input.hidden = $("actions").hidden = false;
    updateInput();
  }
  function cancel(message = "", error = false) {
    const job = capture;
    if (!job) return;
    resetRecording();
    if (job.recorder?.state === "recording") job.recorder.stop();
    release(job);
    notice(message, error);
  }
  function finish() {
    const job = capture;
    if (job?.recorder?.state !== "recording") return;
    job.finished = true;
    $("finish").disabled = true;
    job.recorder.stop();
    release(job);
  }
  function meter(job) {
    const canvas = $("meter"), ctx = canvas.getContext("2d");
    const data = new Uint8Array(256);
    function tick() {
      if (capture !== job || job.finished) return;
      const seconds = Math.floor((performance.now() - job.start) / 1000);
      $("elapsed").textContent = "00:" + String(seconds).padStart(2, "0");
      if (seconds >= 30) { finish(); return; }
      job.analyser?.getByteFrequencyData(data);
      let sum = 0;
      ctx.clearRect(0, 0, 520, 64);
      ctx.fillStyle = "#69eddf";
      for (let i = 0; i < 52; i++) {
        const height = 3 + data[i] / 4.5;
        ctx.fillRect(10*i, 32 - height/2, 5, height);
        sum += data[i];
      }
      window.reefLevel = sum / 5000;
      job.frame = requestAnimationFrame(tick);
    }
    tick();
  }
  $("mic").onclick = async () => {
    if (capture || busy) return;
    if (!session.voice || !supportsMic) { openPane("audio"); return; }
    silence();
    const job = { chunks: [], finished: false };
    capture = job;
    input.hidden = $("actions").hidden = true;
    $("recording").hidden = false;
    $("elapsed").textContent = "00:00";
    $("meter").getContext("2d").clearRect(0, 0, 520, 64);
    $("finish").disabled = true;
    notice("Allow microphone access to dictate. Audio is transcribed locally.");
    controls();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (capture !== job) { stream.getTracks().forEach(t => t.stop()); return; }
      job.stream = stream;
      const recorder = new MediaRecorder(stream, { mimeType: format, audioBitsPerSecond: 64000 });
      job.recorder = recorder;
      recorder.ondataavailable = e => { if (capture === job) job.chunks.push(e.data); };
      recorder.onerror = () => {
        if (capture === job) cancel("Recording failed. Try your microphone again.", true);
      };
      recorder.onstop = async () => {
        if (capture !== job) return;
        if (!job.finished) { cancel("Recording interrupted. Try again.", true); return; }
        const blob = new Blob(job.chunks, { type: format });
        if (!blob.size || performance.now() - job.start < 350) {
          cancel("Recording was too short. Please try again.", true);
          return;
        }
        busy = true;
        resetRecording();
        input.readOnly = true;
        notice("Transcribing locally… The first use may download the Whisper model.");
        try {
          const result = await post("transcribe", blob, format);
          notice("Review your transcript before sending.");
          insertText(result);
        } catch (error) {
          notice(errorText(error), true);
        } finally {
          input.readOnly = false;
          busy = false;
          controls();
        }
      };
      try {
        job.context = new AudioContext();
        job.analyser = job.context.createAnalyser();
        job.analyser.fftSize = 512;
        job.context.createMediaStreamSource(stream).connect(job.analyser);
      } catch { /* Dictation also works without a visual meter. */ }
      recorder.start();
      job.start = performance.now();
      job.timeout = setTimeout(finish, 30000);
      $("finish").disabled = false;
      notice("Listening · Up to 30 seconds. Select Done to review your words.");
      meter(job);
    } catch (error) {
      if (capture !== job) return;
      cancel(error.name === "NotAllowedError"
        ? "Microphone access was denied. You can still type your message."
        : "Microphone unavailable. Check your input device and permissions.", true);
    }
  };
  $("discard").onclick = () => cancel("Recording discarded.");
  $("finish").onclick = finish;
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && capture) cancel("Recording discarded.");
    if (event.key === "Escape" && speaking) silence();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && capture) cancel("Recording discarded when the window was hidden.");
  });
  window.addEventListener("pagehide", () => { cancel(); silence(); discardVision(); });

  async function init() {
    const response = await fetch("/api/session");
    if (!response.ok) throw new Error();
    session = await response.json();
    reminders=session.reminders||[];dueBadge();
    window.ReefMotion?.apply(session.appearance || {});
    renderOctopus();
    $("mode").textContent = session.chatgpt ? "ChatGPT plan" : session.live ? "Live mode" : "Preview";
    $("mode").classList.toggle("live", session.live);
    $("hint").textContent = session.chatgpt ? "Using your ChatGPT plan · Messages and recent context go to OpenAI." : session.live
      ? "OpenJarvis receives your message and up to three recent exchanges."
      : "Preview mode echoes your messages. Select Preview for live setup.";
    $("provider").textContent = session.chatgpt ? "ChatGPT plan · " + session.model : session.live ? "OpenJarvis" : "Offline preview";
    $("details").textContent = session.chatgpt ? "Connected account: " + (session.account || "ChatGPT") + ". Requests use your existing plan allowance and any credits you have authorized in ChatGPT settings." : session.live
      ? "Your configured provider may be remote. Each request includes up to three recent exchanges for follow-ups. OpenJarvis may retain telemetry according to your settings."
      : "The preview echoes what you type. No AI provider receives your messages.";
    $("liveHelp").hidden = session.live;
    $("planHelp").hidden = !session.chatgpt;
    $("voiceHelp").hidden = session.voice;
    $("voiceCmd").textContent = (session.chatgpt ? 'uv run --with "PyJWT[crypto]" --with pywin32 --with pillow --extra speech python -m reef.desktop --voice' : "uv run --extra speech python -m reef.desktop --voice") +
      (session.chatgpt ? " --chatgpt" : session.live ? " --live" : "");
    $("micInfo").textContent = !supportsMic
      ? "This browser cannot record microphone audio. Try a recent version of Edge or Chrome."
      : session.voice
        ? "Record up to 30 seconds, then edit the transcript. Whisper runs locally and may download its model on first use."
        : "Dictation is off. Restart with speech enabled to transcribe locally. The first recording may download the Whisper model.";
    for (const [name, role, stage] of session.modules) {
      const row = document.createElement("div"), info = document.createElement("div");
      const description = document.createElement("small"), state = document.createElement("span");
      row.className = "row";
      description.textContent = role;
      info.append(name, description);
      state.textContent = stage;
      if (stage === "Planned") state.className = "planned";
      row.append(info, state);
      $("modules").append(row);
    }
    input.maxLength = session.limit;
    showReef();
    controls();
  }
  init().catch(() => notice("Session unavailable. Restart THE REEF and reopen the window.", true));
})();
