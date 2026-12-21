"use strict";
// Local ecosystem geometry, camera and motion. No network or model calls.
(() => {
  const habitats = {
    shark: [49,41,13,4,25,18,0], dolphin:[43,17,11,4,20,17,.7],
    manta:[66,58,9,4,34,20,1.7], marlin:[78,23,8,3,18,15,2.1],
    turtle:[30,60,7,5,37,13,2.9], cuttlefish:[21,43,4,5,27,11,1.1],
    octopus:[19,87,3,2,32,12,2.4], jellyfish:[86,43,3,7,32,10,.6],
    remora:[49,46,13,4,25,8,0], coral:[57,88,0,0,40,13,0],
    moray:[81,74,3,2,30,13,1.4], school:[45,76,8,3,29,14,2.5],
  };
  const colors={natural:0,lagoon:65,violet:135,gold:-105,rose:245};
  const defaultLook={nickname:"",color:"natural",size:100,speed:100,pattern:"natural"};
  const rates={shark:1.15,dolphin:1.35,manta:.65,marlin:1.8,turtle:.53,cuttlefish:1.35,octopus:.55,jellyfish:.38,remora:1.5,coral:.14,moray:.45,school:1.3};
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function cameraBounds(zoom,x,y,w,h){
    zoom=clamp(zoom,1,2.5);
    if(zoom===1)return {zoom:1,x:0,y:0};
    return {zoom,x:clamp(x,-w*(zoom-1)/2,w*(zoom-1)/2),y:clamp(y,-h*(zoom-1)/2,h*(zoom-1)/2)};
  }
  function position(name,time){
    const [cx,cy,rx,ry,period,,phase]=habitats[name],t=phase+time/period*Math.PI*2;
    let x=cx+Math.sin(t)*rx,y=cy+Math.sin(t*1.13)*ry;
    if(name==="dolphin")y=cy-Math.cos(t*2)*ry;
    if(name==="jellyfish"){x=cx+Math.sin(t*.55)*rx;y=cy+Math.sin(t)*ry+Math.sin(time*2.2)*.5;}
    if(name==="octopus"){x=cx+Math.sin(t)*rx;y=cy-Math.abs(Math.sin(t*2))*ry;}
    if(name==="moray"){x=cx-Math.pow(Math.max(0,Math.sin(t)),2)*rx;y=cy;}
    if(name==="school")y=cy+Math.cos(t)*ry;
    if(name==="cuttlefish")y+=Math.sin(time*.65)*.6;
    const direction=(Math.cos(t)>0?-1:1)*(name==="turtle"?-1:1);
    const facing=["coral","manta","octopus","jellyfish","moray"].includes(name)?1:direction;
    return {x,y,facing,t};
  }
  if(typeof module!=="undefined"&&module.exports){module.exports={cameraBounds,position,habitats};return;}
  const scene=document.getElementById("reefScene"),dialog=document.getElementById("animalDialog");
  const world=document.getElementById("reefWorld"),ambient=document.getElementById("reefAmbient");
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused=reduced.matches,previous=0,looks={},frame=0,clock=0,ambientFrame=-1;
  let camera={zoom:1,x:0,y:0},drag=null;
  const nodes=Object.entries(habitats).map(([name,h])=>{
    const animal=document.querySelector('.reef-node canvas[data-animal="'+name+'"]');
    return {name,h,animal,button:animal.closest("button"),time:0,x:h[0],y:h[1],facing:1,cache:new Map(),lastPose:-1,pattern:"natural"};
  });
  const steps=16;
  // Cache each small pose once. Subsequent animation uses a single bitmap blit per animal.
  function paintPose(n,pose){
    if(n.lastPose===pose)return;
    let sprite=n.cache.get(pose);
    if(!sprite){
      sprite=document.createElement("canvas");sprite.width=320;sprite.height=160;sprite.dataset.animal=n.name;
      window.ReefArt.drawAnimal(sprite,pose/steps*Math.PI*2,n.pattern);
      n.cache.set(pose,sprite);
    }
    const ctx=n.animal.getContext("2d");if(ctx){ctx.clearRect(0,0,320,160);ctx.drawImage(sprite,0,0);}
    n.lastPose=pose;
  }
  function apply(next){
    looks=next||{};
    nodes.forEach(n=>{
      const look={...defaultLook,...looks[n.name]};
      n.button.style.width=(n.h[5]*look.size/100)+"%";
      n.animal.style.filter="hue-rotate("+(colors[look.color]||0)+"deg) drop-shadow(0 3px 6px #061b3380)";
      n.button.querySelector("span").textContent=look.nickname||n.button.dataset.name;
      n.button.setAttribute("aria-label",(look.nickname?look.nickname+" · ":"")+n.button.dataset.name+" · "+n.button.querySelector("small").textContent);
      if(n.pattern!==look.pattern){n.pattern=look.pattern;n.cache.clear();n.lastPose=-1;}
      paintPose(n,n.lastPose<0?0:n.lastPose);
    });
    wake();
  }
  // Ambient bubbles and softly shifting light, updated separately at 20fps.
  const bubbles=Array.from({length:33},(_,i)=>({x:((i*137+53)%730)+35,y:(i*79)%450,r:1+(i%5)*.57,s:7+i%7}));
  function drawAmbient(){
    const index=Math.floor(clock*20);if(index===ambientFrame)return;ambientFrame=index;
    const ctx=ambient.getContext("2d");if(!ctx)return;
    const w=ambient.width,h=ambient.height;ctx.clearRect(0,0,w,h);
    for(let i=0;i<5;i++){
      const x=190+i*100+Math.sin(clock*.16+i)*30;
      const g=ctx.createLinearGradient(x,0,x+50,h);g.addColorStop(0,"#e0fff226");g.addColorStop(1,"#b2fcf000");
      ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+24,0);ctx.lineTo(x+85,h);ctx.lineTo(x-90,h);ctx.closePath();ctx.fill();
    }
    for(const b of bubbles){
      const y=((b.y-clock*b.s)%h+h)%h,x=b.x+Math.sin(clock*.7+b.y)*8;
      ctx.beginPath();ctx.arc(x,y,b.r,0,7);ctx.strokeStyle="#d9fff05e";ctx.lineWidth=.7;ctx.stroke();
      ctx.beginPath();ctx.arc(x-b.r*.3,y-b.r*.4,.65,0,7);ctx.fillStyle="#e7fff38a";ctx.fill();
    }
    // Rooted seagrass at the lower reef edges.
    for(let i=0;i<18;i++){
      const x=i<9?20+i*15:650+(i-9)*16,base=452,len=14+(i*13)%39,sway=Math.sin(clock*.6+i*.9)*7;
      ctx.beginPath();ctx.moveTo(x,base);ctx.quadraticCurveTo(x+sway*.2,base-len*.6,x+sway,base-len);
      ctx.strokeStyle=i%2?"#88b9a86b":"#427f797f";ctx.lineWidth=2;ctx.lineCap="round";ctx.stroke();
    }
  }
  function render(delta){
    const frozen=paused||document.hidden||dialog.open||scene.hidden;
    if(!frozen)clock+=delta;
    for(const n of nodes){
      const look={...defaultLook,...looks[n.name]};
      if(!frozen&&!n.button.matches(":hover, :focus-visible"))n.time+=delta*look.speed/100;
      const pos=position(n.name,n.time);
      if(n.name==="remora"){
        const shark=nodes[0];n.x=shark.x+(shark.facing===1?5:-5);n.y=shark.y+5;n.facing=shark.facing;n.time=shark.time;
      }else Object.assign(n,pos);
      n.button.style.left=n.x+"%";n.button.style.top=n.y+"%";
      const direction=(n.name==="turtle"?-n.facing:n.facing);
      const desired=direction===1?0:Math.PI;
      if(n.yaw===undefined)n.yaw=desired;
      if(!frozen){const d=Math.atan2(Math.sin(desired-n.yaw),Math.cos(desired-n.yaw));n.yaw+=d*Math.min(delta*4,1);}
      const pose=Math.floor((n.time*rates[n.name]%1)*steps);
      if(!window.Reef3D||document.getElementById("reef3D").hidden)paintPose(n,pose);
      const wave=n.name==="coral"?0:Math.sin(n.time*.8)*1.7;
      const pulse=n.name==="jellyfish"?1+Math.sin(n.time*2.4)*.06:1;
      n.animal.style.transform="scale("+n.facing*pulse+","+(2-pulse)+") rotate("+wave+"deg)";
    }
    drawAmbient();
    window.Reef3D?.render(nodes,looks,clock);
  }
  function tick(now){
    frame=0;const dt=previous?Math.min((now-previous)/1000,.08):0;previous=now;
    render(dt);
    if(!paused&&!scene.hidden&&!document.hidden&&!dialog.open)frame=requestAnimationFrame(tick);
  }
  function wake(){if(!frame){previous=0;frame=requestAnimationFrame(tick)}}
  const pause=document.getElementById("reefPause");
  function update(){pause.textContent=paused?"Resume swimming":"Pause swimming";pause.setAttribute("aria-pressed",String(paused));wake()}
  pause.onclick=()=>{paused=!paused;update()};
  reduced.addEventListener("change",e=>{paused=e.matches;update()});
  document.addEventListener("visibilitychange",wake);
  dialog.addEventListener("close",wake);
  new MutationObserver(wake).observe(scene,{attributes:true,attributeFilter:["hidden"]});
  function setCamera(zoom,x,y){
    camera=cameraBounds(zoom,x,y,scene.clientWidth,scene.clientHeight);
    world.style.transform="translate("+camera.x+"px,"+camera.y+"px) scale("+camera.zoom+")";
    world.classList.toggle("zoomed",camera.zoom>1);
    document.getElementById("reefResetView").textContent=Math.round(camera.zoom*100)+"%";
    document.getElementById("reefZoomOut").disabled=camera.zoom<=1;
    document.getElementById("reefZoomIn").disabled=camera.zoom>=2.5;
    for(const id of ["reefPanLeft","reefPanRight","reefPanUp","reefPanDown"])document.getElementById(id).disabled=camera.zoom<=1;
  }
  function zoom(amount){const z=clamp(camera.zoom+amount,1,2.5);setCamera(z,camera.x*z/camera.zoom,camera.y*z/camera.zoom);}
  document.getElementById("reefZoomIn").onclick=()=>zoom(.25);
  document.getElementById("reefZoomOut").onclick=()=>zoom(-.25);
  document.getElementById("reefResetView").onclick=()=>setCamera(1,0,0);
  for(const [id,dx,dy] of [["reefPanLeft",1,0],["reefPanRight",-1,0],["reefPanUp",0,1],["reefPanDown",0,-1]]){
    document.getElementById(id).onclick=()=>setCamera(camera.zoom,camera.x+dx*scene.clientWidth*.15,camera.y+dy*scene.clientHeight*.15);
  }
  world.addEventListener("pointerdown",e=>{
    if(camera.zoom<=1||e.button!==0||e.target.closest("button"))return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:camera.x,oy:camera.y};
    world.setPointerCapture(e.pointerId);world.classList.add("dragging");
  });
  world.addEventListener("pointermove",e=>{if(drag?.id===e.pointerId)setCamera(camera.zoom,drag.ox+e.clientX-drag.x,drag.oy+e.clientY-drag.y);});
  for(const event of ["pointerup","pointercancel","lostpointercapture"])world.addEventListener(event,()=>{drag=null;world.classList.remove("dragging");});
  window.addEventListener("resize",()=>{if(!scene.hidden)setCamera(camera.zoom,camera.x,camera.y);});
  // Keyboard focus should never leave an animal offscreen while zoomed.
  nodes.forEach(n=>n.button.addEventListener("focus",()=>{
    if(camera.zoom>1&&n.button.matches(":focus-visible"))setCamera(camera.zoom,(50-n.x)/100*scene.clientWidth*camera.zoom,(50-n.y)/100*scene.clientHeight*camera.zoom);
  }));
  const quality=document.getElementById("reefQuality"),three=document.getElementById("reef3D");let viewMode=0;
  function qualityLabel(){const active=!!window.Reef3D&&!three.hidden;quality.textContent=active?(viewMode===1?"3D geometry":"Realistic reef"):"Illustrated reef";quality.setAttribute("aria-pressed",String(active));quality.disabled=!window.Reef3D;}
  quality.onclick=()=>{if(!window.Reef3D)return;viewMode=(viewMode+1)%3;three.hidden=viewMode===2;window.Reef3D.setGeometry(viewMode===1);world.classList.toggle("realistic",!three.hidden);qualityLabel();wake();};
  three.addEventListener("webglcontextlost",qualityLabel);
  qualityLabel();
  window.ReefMotion={apply,wake,colors,defaultLook};
  setCamera(1,0,0);apply({});render(0);update();
})();
