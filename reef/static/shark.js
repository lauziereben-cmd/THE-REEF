// A small parametric reef shark. Rotate the body's elliptical sections and
// propagate a travelling bend down the spine to animate the caudal fin.
(() => {
  const canvas = document.getElementById("shark");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let seed = 54;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  const points = [], lines = [], dust = [], features = [];
  const { sin, cos, PI, min, max } = Math;
  function vertex(x, y, z, light, size = 1) {
    const v = { x, y, z, light, size, u: 0, v: 0 };
    points.push(v);
    return v;
  }

  // Each station gives longitudinal position, back, belly and half-width.
  const spine = [
    [-259, 1, 2, 1], [-254, -4, 7, 11], [-241, -10, 11, 20],
    [-220, -16, 18, 28], [-190, -24, 27, 33], [-145, -32, 36, 38],
    [-96, -39, 39, 40], [-53, -40, 36, 37], [0, -35, 30, 33],
    [58, -26, 22, 26], [108, -18, 15, 17], [160, -11, 8, 9],
    [181, -12, 6, 6], [193, -10, 4, 3],
  ];
  function section(x) {
    const k = spine.findIndex(s => s[0] >= x);
    if (k < 1) return k < 0 ? spine.at(-1) : spine[0];
    const a = spine[k - 1], b = spine[k], t = (x - a[0]) / (b[0] - a[0]);
    return a.map((n, i) => n + (b[i] - n) * t);
  }
  function surface(x, angle) {
    const [, top, bottom, width] = section(x);
    return [x, (top + bottom + sin(angle) * (bottom - top)) / 2, width * cos(angle)];
  }
  function grid(cols, rows, sample, spacing) {
    let prev = [];
    for (let i = 0; i <= cols; i++) {
      const row = [];
      for (let j = 0; j <= rows; j++) {
        const v = sample(i / cols, j / rows, i, j);
        row.push(v);
        if (i && j % spacing === 0) lines.push([prev[j], v, .13]);
        if (j && i % (spacing + 1) === 0) lines.push([row[j - 1], v, .11]);
      }
      prev = row;
    }
  }
  grid(196, 67, (u, v) => {
    const x = -259 + 452 * u;
    const angle = (v - .5) * PI * 1.08;
    const [a, y, z] = surface(x, angle);
    const bright = .36 + .40 * Math.pow(1 - cos(angle), 2) +
      .28 * max(0, -sin(angle)) + .14 * sin(x * .018 + angle * 4);
    return vertex(a + random() * .92, y + random() * .72, z,
      bright * (.35 + random() * 1.25), .52 + random() * .68);
  }, 4);

  // Loft fins between two gently curving edges. Narrow tips stay luminous.
  function fin(root, left, tip, right, end, count, intensity) {
    const bez = (a, b, c, t) => a * (1 - t) ** 2 + 2 * b * t * (1 - t) + c * t * t;
    grid(count, 33, (u, v) => {
      const p = root.map((val, i) => {
        const leading = bez(val, left[i], tip[i], u);
        const trailing = bez(end[i], right[i], tip[i], u);
        return leading + (trailing - leading) * v;
      });
      p[2] += 3 * sin(v * PI) * (1 - u);
      return vertex(...p, intensity * (.36 + random() * .55 + .24 * cos(v * 6)), .8);
    }, 6);
  }
  fin([-92,-36,0], [-46,-96,0], [-20,-105,1], [-43,-43,1], [6,-33,1], 39, .83);
  fin([96,-17,0], [114,-28,0], [125,-38,0], [121,-23,0], [144,-12,0], 15, .66);
  fin([-136,18,24], [-83,85,77], [-14,85,111], [-68,43,62], [-82,23,23], 46, .87);
  fin([-137,27,-22], [-148,69,-66], [-128,79,-100], [-98,43,-54], [-92,27,-22], 28, .26);
  fin([38,20,16], [53,39,30], [88,47,48], [70,30,25], [79,16,16], 17, .60);
  fin([112,11,1], [119,25,2], [140,30,1], [135,16,2], [147,8,1], 13, .53);
  fin([169,-10,0], [214,-70,0], [272,-94,0], [230,-53,0], [207,0,0], 48, .83);
  fin([177,4,0], [194,42,0], [237,57,0], [208,21,0], [207,-6,0], 32, .82);
  const onSkin = (x, y) => {
    const [,top,bottom,r] = section(x);
    const z = r * Math.sqrt(max(0, 1 - ((2 * y - top - bottom) / (bottom - top)) ** 2));
    return vertex(x, y, z + 1, 0, 0);
  };
  const eye = onSkin(-214, -4);
  for (let i=0; i<5; i++) {
    features.push(Array.from({length: 18}, (_, j) => {
      const t = j/17;
      return onSkin(-159 + i*6.5 - 4*sin(t*PI) - t*3, -11 + i + 29*t);
    }));
  }
  features.push(Array.from({length: 30}, (_, j) => {
    const t=j/29;
    return onSkin(-238 + t*47, 7 + 6*sin(t*2.8));
  }));
  for (let i = 0; i < 440; i++) dust.push([random(), random(), random(), random()]);
  const palette = Array.from({length: 32}, (_, i) => {
    const t = i / 31;
    return 'rgba(' + [Math.round(29 + 170*t*t), Math.round(150+105*t),
      Math.round(212+36*t), .045 + .95*t].join(',') + ')';
  });

  let w = 0, h = 0, last = -1000;
  function resize() {
    const d = min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w*d); canvas.height = Math.round(h*d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    draw(0);
  }
  function draw(t) {
    if (!w || !h || document.hidden) return;
    ctx.clearRect(0, 0, w, h);
    const scale = min(w / 670, h / 262);
    const level = min(1, window.reefLevel || 0);
    ctx.save();
    ctx.translate(w/2 + scale*(4*sin(t*.55) - 3), h/2 + scale*(6+4*cos(.75*t)));
    ctx.scale(scale, scale);
    const yaw = .25 + .08 * sin(.65*t);
    const c = cos(yaw), s = sin(yaw);
    const wave = 2.4*t;
    for (const p of points) {
      const progress = (p.x+260)/530;
      const bend = 82*progress**3*sin(wave-5*progress) + 4*sin(wave-5*progress);
      const x = p.x*c - (p.z+bend)*s;
      const z = p.x*s + (p.z+bend)*c;
      const k = 1 - z*.00065;
      p.u = x*k;
      p.v = (p.y + z*.11 + x*.052)*k;
    }
    ctx.lineWidth = .58;
    ctx.beginPath();
    for (const [a,b] of lines) {
      ctx.moveTo(a.u,a.v); ctx.lineTo(b.u,b.v);
    }
    ctx.strokeStyle = "rgba(78,216,237,.24)";
    ctx.stroke();
    for (const p of points) {
      if (!p.size) continue;
      const intensity = p.light * (1 + level*.6 + .18*cos(p.x*.05-wave));
      ctx.fillStyle = palette[min(31, Math.floor(intensity*33))];
      const r = p.size * (1.22 + level*.4);
      ctx.fillRect(p.u, p.v, r, r);
    }
    ctx.lineCap = "round";

    for (const feature of features) {
      ctx.beginPath();
      for (const p of feature) ctx.lineTo(p.u,p.v);
      ctx.strokeStyle = "#011422"; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.beginPath();
      for (const p of feature) ctx.lineTo(p.u+1.35,p.v+.75);
      ctx.strokeStyle = "#66cfe8"; ctx.lineWidth = .54; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(eye.u,eye.v,4.2,0,PI*2);
    ctx.fillStyle = "#051926"; ctx.fill();
    ctx.strokeStyle="#79f2ff"; ctx.lineWidth=1; ctx.stroke();
    ctx.beginPath(); ctx.arc(eye.u-1,eye.v-.7,1.7,0,PI*2);
    ctx.shadowBlur = 6; ctx.shadowColor="#2cffff"; ctx.fillStyle = "#d6fffe"; ctx.fill();
    ctx.restore();
    for (const [a,b,r,phase] of dust) {
      const u = (a+t*.005*(r+.2)) % 1;
      const v = b + sin(t*.28 + phase*9)*.014;
      const alpha = sin(PI*u)*sin(PI*v)*(.3+.23*sin(t+phase*20));
      ctx.fillStyle = palette[max(0,Math.floor(32*alpha))];
      ctx.fillRect(u*w,v*h,1.8*r+.3,1.8*r+.3);
    }
  }
  let frame;
  function animate(t) {
    if (!canvas.clientHeight || document.hidden || reduced.matches) {
      draw(0);
      return;
    }
    if (t-last > 40) { draw(t/1000); last = t; }
    frame = requestAnimationFrame(animate);
  }
  function restart() {
    cancelAnimationFrame(frame);
    resize();
    frame = requestAnimationFrame(animate);
  }
  document.addEventListener("visibilitychange", restart);
  reduced.addEventListener("change", restart);
  new ResizeObserver(restart).observe(canvas);
  restart();
})();
