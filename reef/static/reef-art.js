"use strict";
// Original, locally rendered marine illustrations. No image downloads or trackers.
(() => {
  const palette = {
    shark:["#d8ecdd","#438da1","#183945"], dolphin:["#b6e9f5","#4e9abb","#234a74"],
    manta:["#8bd5e6","#477d9e","#23445a"], marlin:["#d2e9f5","#547fad","#263e64"],
    turtle:["#e4ce94","#699a78","#355448"], cuttlefish:["#f8c99d","#c77d68","#744a68"],
    octopus:["#ffd0a8","#c77583","#704970"], jellyfish:["#f0b9f8","#af79bf","#48548b"],
    remora:["#c7e1d5","#668d88","#365863"], coral:["#f5b193","#d17a80","#774d79"],
    moray:["#e7d89a","#89995b","#3d6550"], school:["#e4eac1","#82b3ab","#456f86"]
  };
  function paint(ctx, path, fill, stroke, width=1.1) {
    const p=new Path2D(path);
    if(fill){ctx.fillStyle=fill;ctx.fill(p)}
    if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke(p)}
  }
  function gradient(ctx,colors,y1=28,y2=125) {
    const g=ctx.createLinearGradient(0,y1,0,y2);
    g.addColorStop(0,colors[0]);g.addColorStop(.42,colors[1]);g.addColorStop(1,colors[2]);return g;
  }
  function eye(ctx,x,y,r=3.4) {
    ctx.fillStyle="#e3f5d5";ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#071d2a";ctx.beginPath();ctx.arc(x-.7,y,r*.59,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(x-.7,y-1,r*.18,0,Math.PI*2);ctx.fill();
  }
  function line(ctx,p,color="#d7f6ed66",w=1.2){paint(ctx,p,null,color,w)}
  function littleFish(ctx,x,y,scale,color) {
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    paint(ctx,"M-22 0 Q-8 -13 12 -5 L24 -13 L21 0 L24 13 L12 5 Q-8 13 -22 0Z",color);
    ctx.fillStyle="#0b2735";ctx.beginPath();ctx.arc(-14,-1.3,1.7,0,7);ctx.fill();ctx.restore();
  }
  function drawAnimal(canvas) {
    const name=canvas.dataset.animal,ctx=canvas.getContext("2d");
    if(!ctx || !palette[name])return;
    ctx.clearRect(0,0,320,160);ctx.lineJoin="round";ctx.lineCap="round";
    const c=palette[name],g=gradient(ctx,c),edge=c[0]+"88",dark=c[2],highlight=c[0]+"99";
    const body=(path)=>paint(ctx,path,g,edge),fin=(path)=>paint(ctx,path,dark,edge);
    switch(name){
      case "shark":
        fin("M119 66 Q139 35 167 15 Q163 43 181 66Z");
        fin("M126 91 Q151 119 183 133 Q168 111 166 91Z");
        fin("M208 89 Q215 103 235 108 L228 89Z");
        body("M21 76 Q49 51 105 60 Q158 54 203 72 L270 78 Q286 52 300 32 Q291 60 286 81 Q291 99 299 120 Q282 106 270 89 Q204 99 158 101 Q79 108 21 76Z");
        paint(ctx,"M25 79 Q79 88 149 87 Q211 92 270 82 Q222 107 146 102 Q64 100 25 79Z","#d5e8db88");
        eye(ctx,48,72);
        for(let x=82;x<103;x+=5)line(ctx,"M"+x+" 68 Q"+(x-5)+" 79 "+(x+1)+" 88","#173f52",1.4);
        line(ctx,"M31 82 Q42 87 62 87",dark,1.6);break;
      case "dolphin":
        fin("M140 55 Q155 28 179 18 Q170 44 182 56Z");
        fin("M121 85 Q142 111 166 117 L153 83Z");
        body("M22 72 Q36 62 62 61 Q72 39 110 39 Q178 40 225 73 Q246 87 265 84 Q278 68 304 70 L286 91 Q301 103 306 115 Q278 109 263 97 Q181 103 128 91 Q77 91 62 77 Q43 82 22 76Z");
        paint(ctx,"M63 78 Q117 83 152 82 Q218 99 263 91 Q185 109 125 92 Q85 92 63 78Z","#d7eef5aa");
        eye(ctx,78,62);line(ctx,"M25 75 Q50 77 66 71",dark,1.2);
        line(ctx,"M109 43 Q119 38 130 42",highlight);break;
      case "manta":
        line(ctx,"M161 102 Q172 132 229 148",c[0],2.5);
        body("M151 38 Q127 34 90 43 Q44 52 13 22 Q34 75 91 113 Q115 114 145 104 L160 117 L175 104 Q205 114 229 113 Q286 75 307 22 Q276 52 230 43 Q193 34 169 38 Q168 22 185 16 L175 7 Q160 19 160 31 Q160 19 145 7 L135 16 Q152 22 151 38Z");
        paint(ctx,"M151 42 Q111 57 94 101 Q126 92 160 112 Q194 92 226 101 Q209 57 169 42Z","#e1edf622");
        line(ctx,"M151 45 Q154 68 160 102 Q166 68 169 45",highlight,1.7);
        eye(ctx,144,39,2.7);eye(ctx,176,39,2.7);break;
      case "marlin":
        fin("M119 65 Q139 19 206 55 L225 73Z");
        fin("M128 85 L171 114 L164 83Z");
        body("M10 79 L82 71 Q101 51 161 58 Q214 61 262 77 L275 75 L303 40 L290 81 L305 117 L274 88 L262 85 Q179 103 110 93 Q86 86 10 79Z");
        paint(ctx,"M83 81 Q152 91 256 81 Q213 99 131 94Z","#dbe9e5aa");
        for(let i=0;i<7;i++){let x=126+i*12;line(ctx,"M"+x+" 63 L"+(x+3)+" 85","#a4ddf269",2)}
        eye(ctx,102,73);break;
      case "turtle":
        body("M66 66 Q37 42 19 50 Q28 71 62 88 L75 83Z");
        body("M75 97 Q43 99 30 124 Q54 130 90 112Z");
        body("M216 56 Q248 19 285 28 Q260 57 231 82Z");
        body("M211 100 Q254 119 276 143 Q249 144 200 116Z");
        fin("M38 83 L18 88 L40 94Z");
        paint(ctx,"M36 83 Q65 25 141 24 Q210 20 242 77 Q229 131 143 133 Q65 134 36 83Z",g,edge,1.8);
        paint(ctx,"M240 62 Q272 52 296 69 Q309 80 293 94 Q265 109 240 93Z",gradient(ctx,["#d3e4ac","#80a980","#3d6550"]),edge);
        const shell="#294e46";
        line(ctx,"M71 51 L104 36 L132 57 L119 88 L80 93 L58 74 L71 51 M132 57 L172 42 L202 67 L184 94 L119 88 M80 93 L105 117 L150 120 L184 94 L221 100 M202 67 L224 55 M172 42 L162 27",shell,2.4);
        line(ctx,"M57 67 Q92 41 141 40 Q202 42 228 76",highlight,2);
        eye(ctx,284,76);line(ctx,"M291 86 L302 83",dark);break;
      case "octopus":
        for(let i=0;i<8;i++){
          const x=47+i*32,root=126+i*9,endY=137+(i%2)*8;
          const p="M"+root+" 78 C"+root+" 99 "+(x+40)+" 89 "+(x+19)+" 117 S"+(x-8)+" "+(endY-4)+" "+x+" "+endY;
          line(ctx,p,c[2],10);line(ctx,p,c[1],7);line(ctx,p,c[0]+"88",1.3);
          for(let j=0;j<3;j++){ctx.fillStyle="#f5c2a977";ctx.beginPath();ctx.arc(x+18-j*5,117+j*5,1.7,0,7);ctx.fill()}
        }
        body("M118 82 Q95 54 118 29 Q137 13 167 20 Q210 20 209 57 Q209 79 187 93 Q152 104 118 82Z");
        paint(ctx,"M125 45 Q148 25 176 35 Q200 42 190 61 Q152 44 125 65Z","#ffd3b633");
        eye(ctx,131,76,4.8);eye(ctx,181,76,4.8);break;
      case "cuttlefish":
        body("M62 69 Q81 18 148 22 Q227 17 262 79 Q228 140 149 132 Q83 132 62 93Z");
        paint(ctx,"M83 59 Q133 12 190 37 Q239 50 254 76 Q217 58 194 63 Q132 36 83 59Z","#ffe0af44");
        for(let i=0;i<13;i++){let x=83+i*12;line(ctx,"M"+x+" 47 Q"+(x+10)+" 65 "+x+" 83 T"+x+" 113","#704a6855",3)}
        for(let i=0;i<7;i++){let y=58+i*8;line(ctx,"M78 "+y+" Q37 "+(y-15)+" 21 "+(y+4)+" Q9 "+(y+11)+" 26 "+(y+12),c[1],5)}
        body("M58 54 Q86 52 100 80 Q90 107 60 112 Q42 91 58 54Z");
        eye(ctx,66,77,7);line(ctx,"M59 77 L72 77","#223044",2.2);break;
      case "jellyfish":
        for(let i=0;i<9;i++){let x=89+i*18;line(ctx,"M"+x+" 82 C"+(x-22)+" 108 "+(x+25)+" 119 "+x+" 151",i%2?c[0]+"aa":c[1]+"cc",2.3)}
        paint(ctx,"M61 83 Q59 49 88 26 Q113 6 160 10 Q207 6 232 26 Q261 49 259 83 Q242 99 225 88 Q207 103 191 88 Q174 103 158 88 Q141 103 125 88 Q108 103 92 88 Q75 99 61 83Z",gradient(ctx,["#f4c3f4bb","#9a83df99","#4a729c88"],8,100),edge,1.8);
        for(let x=96;x<=224;x+=32)line(ctx,"M160 16 Q"+x+" 38 "+x+" 83","#fae4ff55",1.3);
        line(ctx,"M78 68 Q160 39 242 68","#fff1ff77",2);break;
      case "remora":
        body("M25 80 Q44 63 88 62 L121 62 Q176 55 250 78 L265 78 L292 59 L283 81 L294 103 L264 87 Q211 99 170 99 Q90 104 25 80Z");
        paint(ctx,"M39 60 Q54 47 115 50 Q129 53 122 62 Q68 70 39 60Z","#c6daca88",edge);
        for(let x=50;x<120;x+=8)line(ctx,"M"+x+" 53 L"+(x+3)+" 62",dark,1.6);
        fin("M140 65 L170 48 L203 67Z");eye(ctx,44,78);line(ctx,"M33 90 Q115 87 250 83",highlight);break;
      case "moray":
        body("M21 76 Q35 45 68 47 Q84 48 115 68 Q143 86 172 49 Q202 14 234 44 Q260 66 242 92 Q224 116 260 125 Q282 131 299 115 Q285 146 256 145 Q201 139 214 99 Q235 65 201 65 Q175 72 158 93 Q130 119 96 91 Q63 71 21 87Z");
        eye(ctx,42,64,4);line(ctx,"M21 82 Q47 83 73 75",dark,2);
        for(let i=0;i<28;i++){const x=61+i*7.4,y=68+Math.sin(i*.57)*11;ctx.beginPath();ctx.ellipse(x,y,2.8,1.8,.3,0,7);ctx.fillStyle="#e4cf8c88";ctx.fill()}
        break;
      case "coral":
        for(let i=0;i<10;i++){
          const x=78+i*17,y=23+(i%3)*8;
          const p="M160 144 Q"+(x+16)+" 109 "+x+" "+(y+25)+" Q"+(x-12)+" "+(y+5)+" "+x+" "+y;
          line(ctx,p,c[2],13);line(ctx,p,c[1],9);line(ctx,p,c[0],3);
          line(ctx,"M"+(x+5)+" "+(y+48)+" Q"+(x-21)+" "+(y+37)+" "+(x-22)+" "+(y+19),c[1],6);
          line(ctx,"M"+(x+5)+" "+(y+48)+" Q"+(x+22)+" "+(y+36)+" "+(x+25)+" "+(y+15),c[0],4);
        }
        paint(ctx,"M75 146 Q99 131 137 135 Q164 123 194 134 Q226 132 246 146Z","#45535e");
        break;
      case "school":
        for(let i=0;i<12;i++)littleFish(ctx,46+(i%4)*66+(i%3)*6,38+Math.floor(i/4)*43+(i%2)*8, .72+(i%3)*.13,c[i%3]);
        break;
    }
  }

  function landscape(canvas) {
    const W=1400,H=790;canvas.width=W;canvas.height=H;const ctx=canvas.getContext("2d");if(!ctx)return;
    let seed=89013;
    const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
    const sea=ctx.createLinearGradient(0,0,0,H);
    sea.addColorStop(0,"#134b60");sea.addColorStop(.38,"#103245");sea.addColorStop(.78,"#081e2b");sea.addColorStop(1,"#061620");
    ctx.fillStyle=sea;ctx.fillRect(0,0,W,H);
    const sun=ctx.createRadialGradient(540,-30,5,540,-30,600);
    sun.addColorStop(0,"#b5ece05b");sun.addColorStop(.38,"#5bd7db15");sun.addColorStop(1,"#5bd7db00");
    ctx.fillStyle=sun;ctx.fillRect(0,0,W,H);
    for(let i=0;i<12;i++){
      const x=180+i*100;paint(ctx,"M"+x+" 0 L"+(x+40)+" 0 L"+(x-310)+" 630Z","#6cc9c408");
    }
    for(let i=0;i<500;i++){
      const x=rnd()*W,y=rnd()*H,r=.4+rnd()*2.2;
      ctx.fillStyle="rgba(145,229,219,"+(rnd()*.16)+")";ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();
    }
    for(let y=0;y<4;y++){
      ctx.beginPath();ctx.moveTo(0,H);
      for(let x=0;x<=W;x+=70)ctx.lineTo(x,585+y*49+Math.sin(x*.008+y)*30+rnd()*28);
      ctx.lineTo(W,H);ctx.closePath();ctx.fillStyle=["#123d46","#102f39","#0d2931","#081e28"][y];ctx.fill();
    }
    for(let i=0;i<45;i++){
      let x=rnd()*W,y=660+rnd()*130,w=8+rnd()*65;
      ctx.fillStyle=["#21424b","#173640","#142d35","#0c252d"][i%4];ctx.beginPath();ctx.ellipse(x,y,w,w*.36,rnd()*.4,0,7);ctx.fill();
    }
    function branch(x,y,len,angle,depth,color){
      const x2=x+Math.cos(angle)*len,y2=y+Math.sin(angle)*len;
      ctx.lineWidth=Math.max(1,depth*1.9);ctx.lineCap="round";ctx.strokeStyle=color;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+(rnd()-.5)*len,y-len*.4,x2,y2);ctx.stroke();
      if(depth>1){branch(x2,y2,len*.67,angle-.4-rnd()*.5,depth-1,color);branch(x2,y2,len*.65,angle+.4+rnd()*.5,depth-1,color)}
    }
    const coralColors=["#c17f755f","#a765865e","#599b9d66","#dfb28045","#7d8eac55"];
    for(let i=0;i<25;i++){
      const x=rnd()*W,y=H-6-rnd()*60;
      branch(x,y,22+rnd()*48,-Math.PI/2+(rnd()-.5)*.5,3+Math.floor(rnd()*2),coralColors[i%5]);
    }
    for(let i=0;i<30;i++){
      let x=rnd()*W,len=20+rnd()*95;
      line(ctx,"M"+x+" "+H+" Q"+(x-35)+" "+(H-len/2)+" "+(x+4)+" "+(H-len),"#286c6666",3+rnd()*4);
    }
    ctx.save();ctx.globalAlpha=.17;
    for(let i=0;i<22;i++)littleFish(ctx,100+i*45+rnd()*25,175+Math.sin(i*.55)*36+rnd()*15,.22+rnd()*.16,"#9bdfd7");
    ctx.restore();
  }
  const background=document.getElementById("reefLandscape");
  if(background)landscape(background);
  document.querySelectorAll(".animal-art").forEach(drawAnimal);
})();
