"use strict";
// Each animal occupies its own habitat. Coordinates are percentages of the reef.
(() => {
  const habitats = {
    shark: [49,41,13,4,25,18,0], dolphin:[43,17,11,4,20,17,.7],
    manta:[66,58,9,4,34,20,1.7], marlin:[78,23,8,3,18,15,2.1],
    turtle:[30,60,7,5,37,13,2.9], cuttlefish:[21,43,4,5,27,11,1.1],
    octopus:[19,87,3,2,32,12,2.4], jellyfish:[86,43,3,7,32,10,.6],
    remora:[49,46,13,4,25,8,0], coral:[57,92,0,0,40,13,0],
    moray:[81,74,3,2,30,13,1.4], school:[45,76,8,3,29,14,2.5],
  };
  const colors={natural:0,lagoon:65,violet:135,gold:-105,rose:245};
  const defaultLook={nickname:"",color:"natural",size:100,speed:100};
  const scene=document.getElementById("reefScene"), dialog=document.getElementById("animalDialog");
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused=reduced.matches, previous=0, looks={}, frame=0;
  const nodes=Object.entries(habitats).map(([name,h])=>{
    const animal=document.querySelector('.reef-node canvas[data-animal="'+name+'"]');
    return {name,h,animal,button:animal.closest("button"),time:0,x:h[0],y:h[1],facing:1};
  });
  function apply(next){
    looks=next||{};
    nodes.forEach(n=>{
      const look={...defaultLook,...looks[n.name]};
      n.button.style.width=(n.h[5]*look.size/100)+"%";
      n.animal.style.filter="hue-rotate("+(colors[look.color]||0)+"deg) drop-shadow(0 3px 6px #061b3380)";
      n.button.querySelector("span").textContent=look.nickname||n.button.dataset.name;
      n.button.setAttribute("aria-label",(look.nickname?look.nickname+" · ":"")+n.button.dataset.name+" · "+n.button.querySelector("small").textContent);
    });
  }
  function render(delta){
    const frozen=paused||document.hidden||dialog.open||scene.hidden;
    for(const n of nodes){
      const [cx,cy,rx,ry,period,,phase]=n.h;
      const look={...defaultLook,...looks[n.name]};
      if(!frozen&&!n.button.matches(":hover, :focus-visible"))n.time+=delta*look.speed/100;
      let t=phase+n.time/period*Math.PI*2;
      if(n.name==="remora"){
        const shark=nodes[0];n.x=shark.x+(shark.facing===1?5:-5);n.y=shark.y+5;n.facing=shark.facing;
      }else{
        n.x=cx+Math.sin(t)*rx;
        n.y=cy+Math.sin(t*1.13)*ry;
        if(rx>0&&n.name!=="jellyfish"&&n.name!=="octopus")n.facing=(Math.cos(t)>0?-1:1)*(n.name==="turtle"?-1:1);
      }
      n.button.style.left=n.x+"%";n.button.style.top=n.y+"%";
      const wave=n.name==="coral"?0:Math.sin(t*7)*1.8;
      n.animal.style.transform="scaleX("+n.facing+") rotate("+wave+"deg)";
    }
  }
  function tick(now){
    frame=0; const dt=previous?Math.min((now-previous)/1000,.08):0;previous=now;
    render(dt);
    if(!paused&&!scene.hidden&&!document.hidden)frame=requestAnimationFrame(tick);
  }
  function wake(){if(!frame){previous=0;frame=requestAnimationFrame(tick)}}
  const pause=document.getElementById("reefPause");
  function update(){pause.textContent=paused?"Resume swimming":"Pause swimming";pause.setAttribute("aria-pressed",String(paused));wake()}
  pause.onclick=()=>{paused=!paused;update()};
  reduced.addEventListener("change",e=>{paused=e.matches;update()});
  document.addEventListener("visibilitychange",wake);
  new MutationObserver(wake).observe(scene,{attributes:true,attributeFilter:["hidden"]});
  window.ReefMotion={apply,wake,colors,defaultLook};
  apply({});render(0);update();
})();
