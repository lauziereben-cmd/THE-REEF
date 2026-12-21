"use strict";
// Original parametric marine meshes, smooth normals and local WebGL rendering.
// The coordinate system uses X for length, Y for height and Z for depth.
(() => {
  const TAU=Math.PI*2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,s)=>a.map(x=>x*s);
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>mul(a,1/(Math.hypot(...a)||1));
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255);
  class Mesh {
    constructor(){this.data=[];}
    tri(a,b,c,ca,cb=ca,cc=ca,na=null,nb=null,nc=null){
      const n=norm(cross(sub(b,a),sub(c,a)));
      for(const [p,k,no] of [[a,ca,na],[b,cb,nb],[c,cc,nc]])this.data.push(...p,...(no||n),...k);
    }
    surface(fn,color,rows=24,cols=36){
      const point=(u,v)=>fn(clamp(u,0,1),v);
      const vertex=(u,v)=>{
        const p=point(u,v),du=sub(point(u+.001,v),point(u-.001,v)),dv=sub(point(u,v+.001),point(u,v-.001));
        const n=norm(cross(dv,du));return [p,color(u,v,p),Math.hypot(...n)>.5?n:(u<.5?[-1,0,0]:[1,0,0])];
      };
      const grid=Array.from({length:rows+1},(_,i)=>Array.from({length:cols+1},(_,j)=>vertex(i/rows,j/cols*TAU)));
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const [a,b,c,d]=[grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1]];
        this.tri(a[0],c[0],b[0],a[1],c[1],b[1],a[2],c[2],b[2]);this.tri(a[0],d[0],c[0],a[1],d[1],c[1],a[2],d[2],c[2]);
      }
    }
    ellipsoid(pos,scale,c,rough=0,rows=18,cols=24){
      this.surface((u,v)=>{const t=u*Math.PI,r=1+rough*Math.sin(v*5+t*8)*Math.sin(t*4);
        return add(pos,[-scale[0]*Math.cos(t)*r,scale[1]*Math.sin(t)*Math.cos(v)*r,scale[2]*Math.sin(t)*Math.sin(v)*r]);},typeof c==="function"?c:()=>c,rows,cols);
    }
    tube(points,rs,color,cols=12){
      const rings=points.map((p,i)=>{
        const t=norm(sub(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]));
        const a=norm(cross(t,Math.abs(t[2])>.85?[0,1,0]:[0,0,1])),b=norm(cross(t,a));
        return Array.from({length:cols},(_,j)=>{const theta=j/cols*TAU,n=add(mul(a,Math.cos(theta)),mul(b,Math.sin(theta)));return [add(p,mul(n,rs[i])),n]});
      });
      for(let i=0;i<rings.length-1;i++)for(let j=0;j<cols;j++){
        const k=(j+1)%cols,[a,b,c,d]=[rings[i][j],rings[i+1][j],rings[i+1][k],rings[i][k]];
        const co=typeof color==="function"?color(i/(rings.length-1),j/cols):color;
        this.tri(a[0],b[0],c[0],co,co,co,a[1],b[1],c[1]);this.tri(a[0],c[0],d[0],co,co,co,a[1],c[1],d[1]);
      }
    }
    fin(points,color,thick=.025){
      // Rounded, tapered fin volume with a soft sculpted center ridge.
      const center=mul(points.reduce(add,[0,0,0]),1/points.length),normal=norm(cross(sub(points[1],points[0]),sub(points[2],points[0])));
      const boundary=[];
      for(let i=0;i<points.length;i++){
        const prev=points[(i+points.length-1)%points.length],next=points[(i+1)%points.length],p=points[i];
        boundary.push(mix(prev,p,.83),p,mix(p,next,.17));
      }
      for(const sign of [-1,1]){
        const n=mul(normal,sign),mid=add(center,mul(n,thick));
        for(let i=0;i<boundary.length;i++){
          const a=boundary[i],b=boundary[(i+1)%boundary.length],co=mix(color,[.76,.86,.83],.13);
          const na=norm(add(n,mul(norm(sub(a,center)),.6))),nb=norm(add(n,mul(norm(sub(b,center)),.6)));
          if(sign>0)this.tri(mid,a,b,color,co,co,n,na,nb);else this.tri(mid,b,a,color,co,co,n,nb,na);
        }
      }
    }
  }
  function profile(keys,u){
    const k=keys.findIndex((a,i)=>i&&u<=a[0]);if(k<1)return keys[keys.length-1].slice(1);
    const a=keys[k-1],b=keys[k],t=(u-a[0])/(b[0]-a[0]),s=t*t*(3-2*t);
    return mix(a.slice(1),b.slice(1),s);
  }
  const dark=rgb("283b42"),eyeWhite=rgb("b7c3a3"),pupil=rgb("071519");
  function eye(m,x,y,z,r){
    for(const sign of [-1,1]){
      m.ellipsoid([x,y,z*sign],[r,r,r*.72],eyeWhite,0,10,16);
      m.ellipsoid([x-.012,y,(z+r*.5)*sign],[r*.62,r*.67,r*.5],pupil,0,10,16);
    }
  }
  function fish(m,kind){
    const dolphin=kind==="dolphin",marlin=kind==="marlin",remora=kind==="remora";
    const top=rgb(dolphin?"627e8c":marlin?"284e70":remora?"596f69":"47666e"),belly=rgb("d2d7c4");
    const keys=dolphin?[[0,.035,.045],[.1,.11,.12],[.23,.34,.29],[.42,.36,.32],[.68,.22,.19],[.87,.095,.08],[1,.035,.04]]:
      [[0,.035,.035],[.10,.18,.19],[.25,.29,.28],[.43,.28,.24],[.7,.15,.14],[.88,.07,.055],[1,.035,.035]];
    const slim=marlin?.73:remora?.48:1;
    m.surface((u,v)=>{const [ry,rz]=profile(keys,u);return [-1.25+u*2.4,Math.cos(v)*ry*slim,Math.sin(v)*rz*slim];},
      (u,v)=>mix(belly,top,clamp((Math.cos(v)+.36)*1.2,0,1)),36,40);
    const f=mul(top,.78);
    if(dolphin){
      m.ellipsoid([-1.22,-.1,0],[.33,.075,.105],belly);
      m.fin([[-.2,.23,0],[.1,.65,0],[.38,.3,0],[.55,.15,0]],f);
      for(const s of [-1,1])m.fin([[1,.02,0],[1.2,.02,s*.12],[1.43,.03,s*.47],[1.37,.02,s*.07],[1.14,0,0]],f);
    }else{
      if(marlin)m.fin([[-1.08,-.015,0],[-1.88,-.045,0],[-1.12,.065,0]],top,.014);
      if(!remora)m.fin([[-.45,.25,0],[-.03,.73,0],[.04,.28,0],[.47,.16,0]],f);
      m.fin([[1.02,0,0],[1.36,.67,0],[1.3,.16,0],[1.18,0,0],[1.33,-.51,0],[1.26,-.19,0]],f);
      if(remora)m.ellipsoid([-.81,.1,0],[.39,.06,.14],rgb("9ba99a"));
    }
    for(const sign of [-1,1])m.fin([[-.5,-.12,sign*.22],[-.05,-.26,sign*.68],[.26,-.16,sign*.19],[.12,-.05,sign*.15]],f);
    eye(m,dolphin?-.88:-.95,.04,remora?.076:.18,remora?.037:.046);
    if(kind==="shark")for(let i=0;i<5;i++)for(const s of [-1,1]){
      const x=-.68+i*.055;m.tube([[x,.1,s*.225],[x-.025,0,s*.258],[x,-.12,s*.232]],[.008,.009,.005],dark,6);
    }
  }
  function animal(name){
    const m=new Mesh();
    if(["shark","dolphin","marlin","remora"].includes(name))fish(m,name);
    else if(name==="manta"){
      const blue=rgb("435765"),under=rgb("b7c9c4");
      m.ellipsoid([0,0,0],[.72,.105,.38],(u,v)=>Math.cos(v)>0?blue:under);
      // Broad sweeping pectoral fins, sculpted cross-sections.
      for(const s of [-1,1]){
        m.surface((u,v)=>{const span=u*1.54,edge=Math.pow(1-u,.85);return [.12+u*.34+Math.cos(v)*.65*edge,Math.sin(v)*.105*edge+.08*Math.sin(u*Math.PI),s*span];},(u,v)=>Math.sin(v)>0?blue:under,22,30);
        m.tube([[-.54,.02,s*.23],[-.78,.03,s*.31],[-.91,.07,s*.26]],[.085,.055,.017],blue);
      }
      m.tube([[.55,0,0],[.92,-.03,0],[1.19,-.06,.06],[1.49,-.07,.15]],[.035,.023,.013,.003],blue);
      eye(m,-.56,.05,.25,.049);
    }else if(name==="turtle"){
      const green=rgb("637b50"),shell=rgb("77734a");
      m.ellipsoid([0,0,0],[.86,.34,.63],(u,v,p)=>p[1]>0?mix(shell,rgb("303d32"),.10+.62*Math.pow(Math.max(Math.abs(Math.sin(u*15+Math.sin(v*6)*.5)),Math.abs(Math.sin(v*3+Math.sin(u*13)*.4))),22)):rgb("c6b78a"),0,30,42);
      m.ellipsoid([-.76,-.02,0],[.43,.16,.19],green);m.ellipsoid([-1.04,0,0],[.22,.17,.21],green);eye(m,-1.14,.06,.17,.047);
      for(const s of [-1,1]){
        m.fin([[-.5,-.09,s*.4],[-.9,-.16,s*.92],[-.66,-.24,s*1.21],[-.14,-.08,s*.47]],green,.065);
        m.fin([[.51,-.09,s*.33],[.82,-.16,s*.72],[1,-.12,s*.65],[.74,0,s*.32]],green,.04);
      }
      m.tube([[.75,0,0],[1.05,-.055,0]],[.09,.01],green);
    }else if(name==="octopus"||name==="cuttlefish"){
      const col=rgb(name==="octopus"?"a66c59":"b08b67");
      m.ellipsoid([name==="octopus"?0:.2,.15,0],[name==="octopus"?.43:.86,.4,.37],(u,v)=>mix(col,rgb("d6b38e"),.18+.16*Math.sin(u*49+v*5)),.045,26,36);
      const n=name==="octopus"?8:10;
      for(let i=0;i<n;i++){
        const a=i/n*TAU,pts=[],rs=[];
        for(let j=0;j<=14;j++){const t=j/14,rad=.14+Math.pow(t,1.15)*(name==="octopus"?1.03:.57);
          pts.push([Math.cos(a+t*.54)*rad-(name==="cuttlefish"?.55:0),-.08-t*.5+.12*Math.sin(t*5+i),Math.sin(a+t*.54)*rad]);rs.push(.09*(1-t)+.009);}
        m.tube(pts,rs,col,10);
        if(name==="octopus")for(let j=3;j<13;j+=2)m.ellipsoid(add(pts[j],[0,-rs[j]*.75,0]),[rs[j]*.62,rs[j]*.4,rs[j]*.62],rgb("d2a08b"),0,6,8);
      }
      eye(m,-.32,.1,.28,.073);
    }else if(name==="jellyfish"){
      const col=rgb("a5a6c7");
      m.surface((u,v)=>{const t=u*Math.PI*.58;return [Math.sin(t)*.65*Math.cos(v),.2+Math.cos(t)*.54,Math.sin(t)*.65*Math.sin(v)];},(u,v)=>mix(col,rgb("dfc3d5"),Math.sin(v*7)*.12+.25),26,42);
      for(let i=0;i<12;i++){
        const a=i/12*TAU,pts=[],rs=[];for(let j=0;j<18;j++){let t=j/17;pts.push([Math.cos(a)*(.46+.07*Math.sin(t*10+i)),.17-t*1.36,Math.sin(a)*(.46+.08*Math.cos(t*11))]);rs.push(.019*(1-t)+.003);}
        m.tube(pts,rs,rgb("b4a4c5"),7);
      }
    }else if(name==="moray"){
      const points=[],rs=[];for(let i=0;i<=36;i++){let t=i/36;points.push([-1.25+2.5*t,Math.sin(t*TAU*1.4)*.22,Math.sin(t*TAU)*.16]);rs.push(.19*(1-t)+.012);}
      m.tube(points,rs,(u,v)=>mix(rgb("6d7750"),rgb("c5b980"),.22+.2*Math.sin(u*90+v*33)),24);m.ellipsoid([-1.2,0,0],[.25,.19,.20],rgb("798152"));eye(m,-1.31,.07,.16,.042);
    }else if(name==="coral"){
      for(let i=0;i<9;i++)branch(m,[0,-.65,0],[Math.cos(i*2.4)*.45,1,Math.sin(i*2.4)*.40],.55,.07,3,i,rgb("c47a83"));
    }else if(name==="school"){
      for(let i=0;i<9;i++){const mini=new Mesh();fish(mini,"remora");const p=[(i%3-1)*.76+Math.sin(i*3)*.13,Math.floor(i/3)*.38-.38+Math.cos(i*2)*.10,Math.sin(i*2)*.24];
        for(let j=0;j<mini.data.length;j+=9){const v=mini.data.slice(j,j+9);for(let k=0;k<3;k++)v[k]=v[k]*.23+p[k];m.data.push(...v);}
      }
    }
    return m;
  }
  function branch(m,p,d,len,r,depth,seed,col){
    const n=norm(d),end=add(p,mul(n,len));m.tube([p,add(p,mul(n,len*.45)),end],[r,r*.8,r*.55],col,7);
    if(depth>0)for(let i=0;i<2;i++){
      const a=seed*2.399+i*2.7,nd=norm(add(n,[Math.cos(a)*.8,.40,Math.sin(a)*.8]));
      branch(m,end,nd,len*.64,r*.65,depth-1,seed*2+i+1,mix(col,rgb("f3beaa"),.11));
    }
  }
  function scenery(){
    const m=new Mesh();let seed=123442;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const sand=rgb("6b9b9c"),stone=rgb("354b54");
    // Undulating sand and marine sediments, in a genuine three-dimensional canyon.
    const grid=Array.from({length:26},(_,i)=>Array.from({length:56},(_,j)=>{
      const x=-15+j*30/55,z=-12+i*.6,y=-7.25-z*.23+Math.sin(x*.63+z*.41)*.22+Math.sin(z*.65)*.15;
      return [x,y,z];
    }));
    for(let i=0;i<25;i++)for(let j=0;j<55;j++){const col=mix(sand,stone,rnd()*.19);m.tri(grid[i][j],grid[i+1][j],grid[i][j+1],col);m.tri(grid[i][j+1],grid[i+1][j],grid[i+1][j+1],col);}
    const corals=["bc6f81","b78d64","8a729e","5d9491","d98e71","ba6589"].map(rgb);
    for(const side of [-1,1]){
      for(let i=0;i<30;i++){
        const y=-6.3+(i%10)*1.4+rnd()*.45,z=-7+Math.floor(i/10)*3.6+rnd()*1.6;
        const x=side*(11.9+Math.sin(y*.6)*.56-(y<0?-y*.22:0)+rnd()*.7);
        const sx=1.4+rnd()*1.55,sy=.7+rnd()*.72,sz=1+rnd()*.8;
        m.ellipsoid([x,y,z],[sx,sy,sz],(u,v)=>mix(stone,rgb("64757b"),rnd()*.18+.15*Math.sin(u*15+v*4)),.14,11,16);
        const root=[x-side*sx*.60,y+sy*.7,z+sz*.55],c=corals[Math.floor(rnd()*corals.length)];
        if(i%3===0)for(let k=0;k<4;k++)branch(m,add(root,[k*.11,0,0]),[Math.cos(k*1.8)*.6,1,Math.sin(k*1.8)*.6],.35+rnd()*.45,.047,3,i*4+k,c);
        else if(i%3===1)for(let k=0;k<4;k++)m.ellipsoid(add(root,[-side*k*.13,k*.15,k*.09]),[.57+k*.17,.06,.36+k*.11],c,.10,9,20);
        else for(let k=0;k<5;k++){
          const p=add(root,[(rnd()-.5)*.65,0,(rnd()-.5)*.5]),h=.22+rnd()*.55,r=.11+rnd()*.08;
          m.surface((u,v)=>{const outer=u<.8;const t=outer?u/.8:(1-u)/.2;
            return [p[0]+r*(.65+t*.35)*Math.cos(v)*(outer?1:.66),p[1]+h*t,p[2]+r*(.65+t*.35)*Math.sin(v)*(outer?1:.66)];},(u)=>u<.8?c:mul(c,.35),10,16);
        }
      }
    }
    for(let i=0;i<105;i++){
      const x=(rnd()-.5)*27,z=-7+rnd()*9;if(Math.abs(x)<5&&rnd()<.78)continue;
      const r=.13+rnd()*.44,y=-6.55;
      m.ellipsoid([x,y,z],[r*1.6,r*.55,r],mix(stone,sand,rnd()*.45),.16,8,12);
      if(i%4===0)for(let k=0;k<3;k++)branch(m,[x+k*.12,y+.12,z],[Math.cos(k*2)*.5,1,Math.sin(k*2)*.4],r*.75,.032,2,i+k,corals[i%6]);
    }
    const shoal=new Mesh();fish(shoal,"remora");
    for(let i=0;i<30;i++){
      const scale=.075+rnd()*.055,x=(rnd()-.5)*13,y=-3+rnd()*8,z=-6-rnd()*5;
      for(let j=0;j<shoal.data.length;j+=9){const v=shoal.data.slice(j,j+9);v[0]=v[0]*scale+x;v[1]=v[1]*scale+y;v[2]=v[2]*scale+z;v[6]*=.65;v[7]*=.85;m.data.push(...v);}
    }
    return m;
  }
  if(typeof module!=="undefined"&&module.exports){module.exports={animal,scenery,Mesh};return;}
  const canvas=document.getElementById("reef3D");
  if(!canvas)return;
  const gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false});
  if(!gl)return;
  const vertex=`precision highp float;attribute vec3 aP,aN,aC; uniform vec3 uOffset,uScale;uniform float uTime,uKind,uFacing,uAspect,uDepth,uAmbient;
  varying vec3 vN,vC,vP; varying float vZ;
  void main(){vec3 p=aP;float t=uTime; 
  if(uKind==1.0){float w=max(0.0,p.x+.15);p.z+=sin(t*7.0-p.x*2.6)*w*w*.22;}
  if(uKind==2.0){p.y+=sin(t*5.1-p.x*2.8)*max(0.0,p.x)*.19;}
  if(uKind==3.0){p.y+=sin(t*3.2-abs(p.z)*1.8)*pow(abs(p.z),1.35)*.28;}
  if(uKind==4.0){p.y+=sin(t*3.5+p.x*2.0)*max(0.0,abs(p.z)-.45)*.26;}
  if(uKind==5.0){p.x+=sin(t*2.8+p.z*5.0)*max(0.0,-p.y)*.24;p.z+=cos(t*3.2+p.x*5.0)*max(0.0,-p.y)*.22;}
  if(uKind==6.0){p.xz*=1.0+sin(t*2.7)*.08;p.x+=sin(t*2.7+p.y*5.0)*max(0.0,-p.y)*.15;}
  if(uKind==7.0){p.z+=sin(t*3.8-p.x*3.0)*.12;}
  if(uKind==8.0){p.x+=sin(t*.88+p.y*2.3)*max(0.0,p.y+.5)*.09;}
  float angle=uFacing+(uKind==3.0?-.70:sin(t*.45)*.18); float cs=cos(angle),sn=sin(angle);
  p=vec3(p.x*cs+p.z*sn,p.y,-p.x*sn+p.z*cs);
  vec3 n=vec3(aN.x*cs+aN.z*sn,aN.y,-aN.x*sn+aN.z*cs);
  float pitch=uKind==3.0?-.90:uKind==4.0?-.42:0.;float pc=cos(pitch),ps=sin(pitch);p=vec3(p.x,p.y*pc-p.z*ps,p.y*ps+p.z*pc);n=vec3(n.x,n.y*pc-n.z*ps,n.y*ps+n.z*pc);
  vec3 world=p*uScale+uOffset;vP=world;vN=normalize(n);vC=aC;vZ=world.z;
  float perspective=uAmbient>0.5?1.0/(1.0-world.z*.022):1.0;
  gl_Position=vec4(world.x/(7.9*uAspect)*perspective,world.y/7.9*perspective,clamp(-world.z/24.0,-.99,.99),1.);
  }`;
  const fragment=`precision highp float;varying vec3 vN,vC,vP; varying float vZ;
  uniform float uTime,uHue,uPattern,uAmbient;
  vec3 hue(vec3 c,float a){vec3 k=normalize(vec3(1.));return clamp(c*cos(a)+cross(k,c)*sin(a)+k*dot(k,c)*(1.-cos(a)),0.,1.);}
  float noise(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,31.047)))*43758.5453);}
  void main(){vec3 n=normalize(vN);float diffuse=max(0.,dot(n,normalize(vec3(-.35,.85,.65))));float rim=pow(1.-abs(n.z),3.)*.12;
  vec3 c=hue(vC,uHue); float grain=noise(floor(vP*58.));c*=.97+.06*grain;
  if(uPattern==1.)c*=.75+.25*smoothstep(-.1,.35,sin(vP.x*20.+vP.y*5.));
  if(uPattern==2.)c=mix(c,vec3(.65,.83,.78),step(.88,noise(floor(vP*13.)))*.50);
  if(uPattern==3.)c=mix(c,vec3(.44,.94,.85),step(.94,noise(floor(vP*12.)))*.8);
  float caust=pow(max(0.,sin(vP.x*5.+vP.z*4.+sin(vP.y*4.+uTime*.5))+sin(vP.z*7.-vP.x*3.+uTime*.4))*.5,3.)*.21;
  float fill=max(0.,dot(n,normalize(vec3(.5,-.3,.8))));float spec=pow(max(0.,dot(n,normalize(vec3(-.2,.5,.85)))),22.)*.19;vec3 light=c*(.46+diffuse*.81+fill*.16+caust)+vec3(.13,.20,.22)*rim+vec3(spec);float fog=uAmbient>.5?clamp(.24-vZ*.045,0.,.72):.10;
  gl_FragColor=vec4(mix(light,vec3(.095,.35,.44),fog),1.);}
  `;
  function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
  try{
    const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
    const attrs=["aP","aN","aC"].map(n=>gl.getAttribLocation(program,n)),un={};
    for(const n of ["uOffset","uScale","uTime","uKind","uFacing","uAspect","uDepth","uAmbient","uHue","uPattern"])un[n]=gl.getUniformLocation(program,n);
    const load=m=>{const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.data),gl.STATIC_DRAW);return {buf,count:m.data.length/9};};
    const names=["shark","dolphin","manta","marlin","turtle","cuttlefish","octopus","jellyfish","remora","coral","moray","school"],models=Object.fromEntries(names.map(n=>[n,load(animal(n))]));
    let reef=null, fullGeometry=false;
    const kinds={shark:1,dolphin:2,manta:3,marlin:1,turtle:4,cuttlefish:5,octopus:5,jellyfish:6,remora:1,coral:8,moray:7,school:1};
    const patterns={natural:0,bands:1,speckles:2,glow:3};const hues={natural:0,lagoon:65,violet:135,gold:-105,rose:245};
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    function draw(model,p,s,kind,t,facing,aspect,ambient,hue,pattern){
      gl.bindBuffer(gl.ARRAY_BUFFER,model.buf);attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,i*12);});
      gl.uniform3fv(un.uOffset,p);gl.uniform3fv(un.uScale,s);gl.uniform1f(un.uKind,kind);gl.uniform1f(un.uTime,t);gl.uniform1f(un.uFacing,facing);gl.uniform1f(un.uAspect,aspect);gl.uniform1f(un.uAmbient,ambient);gl.uniform1f(un.uHue,hue);gl.uniform1f(un.uPattern,pattern);gl.drawArrays(gl.TRIANGLES,0,model.count);
    }
    let lastScene=null;
    function render(nodes,looks,clock){
      lastScene={nodes,looks,clock};
      if(canvas.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
      const dpr=Math.min(window.devicePixelRatio||1,1.5),w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const a=w/h;if(fullGeometry){if(!reef)reef=load(scenery());draw(reef,[0,0,-3],[a/1.77,1,1],0,clock,0,a,1,0,0);}
      for(const n of nodes){const l=looks[n.name]||{},width=n.h[5]*(l.size||100)/100,scale=width/100*(15.8*a)/2.85;
        const z=n.name==="octopus"||n.name==="coral"?6:n.name==="moray"?5:8;
        draw(models[n.name],[(n.x/100-.5)*15.8*a,(.5-n.y/100)*15.8,z],[scale,scale,scale],kinds[n.name],n.time,n.yaw||0,a,0,(hues[l.color]||0)*Math.PI/180,patterns[l.pattern]||0);
      }
    }
    canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();canvas.hidden=true;document.getElementById("reefWorld").classList.remove("realistic");window.Reef3D=null;});
    window.Reef3D={render,preview(target,name,look){
      if(canvas.hidden||!models[name]||!lastScene||canvas.width<8||canvas.height<8)return false;
      const w=canvas.width,h=canvas.height,a=w/h;
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const scale=Math.min(15.8*a/3.4,15.8/3.2);
      draw(models[name],[0,0,4],[scale,scale,scale],kinds[name],.2,0,a,0,(hues[look.color]||0)*Math.PI/180,patterns[look.pattern]||0);
      const c=target.getContext("2d");c.clearRect(0,0,target.width,target.height);
      const fit=Math.min(target.width/w,target.height/h),tw=w*fit,th=h*fit;
      c.drawImage(canvas,(target.width-tw)/2,(target.height-th)/2,tw,th);
      const saved=lastScene;render(saved.nodes,saved.looks,saved.clock);return true;
    },setGeometry(value){fullGeometry=!!value;canvas.classList.toggle("geometry",fullGeometry);}};canvas.hidden=false;document.getElementById("reefWorld").classList.add("realistic");
  }catch(error){console.warn("3D reef unavailable; using illustrated reef.",error);canvas.hidden=true;}
})();
