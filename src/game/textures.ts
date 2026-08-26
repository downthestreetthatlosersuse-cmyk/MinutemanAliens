import * as THREE from "three";

/**
 * PS2-style procedural texture library.
 * Every texture is a tiny canvas (16–128px) with Nearest filtering —
 * chunky texels, hard dithering, visible seams. Exactly like 2001.
 */

type DrawFn = (ctx: CanvasRenderingContext2D, s: number) => void;

function makeTex(size: number, draw: DrawFn, tiled = true): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  if (tiled) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

function makeTexW(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  tiled = true
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  if (tiled) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

/* deterministic speckle noise */
function speckle(
  ctx: CanvasRenderingContext2D,
  s: number,
  n: number,
  colors: string[],
  alpha: number,
  size = 1
): void {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.globalAlpha = alpha * (0.4 + Math.random() * 0.6);
    ctx.fillRect(
      (Math.random() * s) | 0,
      (Math.random() * s) | 0,
      size,
      size
    );
  }
  ctx.globalAlpha = 1;
}

function grayscaleBase(ctx: CanvasRenderingContext2D, s: number, base: string): void {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
}

function starPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r1: number,
  r2: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? r1 : r2;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export const TEX = {
  /* ---- terrain ---- */
  grass: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#25472a");
    speckle(ctx, s, 700, ["#1b3520", "#2f5a33", "#17291a", "#3a6b3a", "#223f24"], 0.85);
    speckle(ctx, s, 90, ["#4a7a3f"], 0.5);
    /* tiny blades */
    ctx.strokeStyle = "#31592f";
    for (let i = 0; i < 60; i++) {
      const x = (Math.random() * s) | 0;
      const y = (Math.random() * s) | 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((Math.random() * 3 - 1) | 0), y - 2);
      ctx.stroke();
    }
  }),

  /* ---- wood ---- */
  planks: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#8d8578");
    for (let row = 0; row < 8; row++) {
      const y = row * 8;
      ctx.fillStyle = row % 2 ? "#82796c" : "#958c7e";
      ctx.fillRect(0, y, s, 8);
      /* grain streaks */
      for (let g = 0; g < 5; g++) {
        ctx.fillStyle = "rgba(40,32,22,0.25)";
        const gy = y + 1 + ((Math.random() * 6) | 0);
        ctx.fillRect(0, gy, s, 1);
      }
      /* knots */
      if (Math.random() < 0.5) {
        ctx.fillStyle = "rgba(35,26,16,0.7)";
        ctx.fillRect((Math.random() * (s - 6)) | 0, y + 2, 3, 3);
      }
      /* plank gap + nails */
      ctx.fillStyle = "#33291c";
      ctx.fillRect(0, y + 7, s, 1);
      ctx.fillStyle = "#4b4136";
      ctx.fillRect(3, y + 3, 1, 1);
      ctx.fillRect(s - 5, y + 3, 1, 1);
    }
    speckle(ctx, s, 160, ["#6e6558", "#9c9284"], 0.4);
  }),

  logs: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#8a7a62");
    for (let row = 0; row < 4; row++) {
      const y = row * 16;
      const g = ctx.createLinearGradient(0, y, 0, y + 16);
      g.addColorStop(0, "#a3927a");
      g.addColorStop(0.45, "#8a7a62");
      g.addColorStop(1, "#5f5140");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, s, 16);
      ctx.fillStyle = "#4a3d2c";
      ctx.fillRect(0, y + 15, s, 1);
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = "rgba(60,45,28,0.35)";
        ctx.fillRect((Math.random() * s) | 0, y + 3 + ((Math.random() * 9) | 0), 6 + ((Math.random() * 10) | 0), 1);
      }
    }
    speckle(ctx, s, 120, ["#75664f", "#998a70"], 0.35);
  }),

  woodGrain: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#8f7a5c");
    for (let x = 0; x < s; x += 3) {
      ctx.fillStyle = x % 6 ? "rgba(70,50,30,0.3)" : "rgba(120,95,65,0.3)";
      ctx.fillRect(x, 0, 1, s);
    }
    for (let i = 0; i < 5; i++) {
      const x = (Math.random() * s) | 0;
      ctx.strokeStyle = "rgba(50,35,20,0.5)";
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 4, s / 3, x - 4, (2 * s) / 3, x + 2, s);
      ctx.stroke();
    }
    speckle(ctx, s, 140, ["#6e5a40", "#a08a68"], 0.4);
  }),

  roof: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#5c5348");
    for (let row = 0; row < 8; row++) {
      const y = row * 8;
      const off = row % 2 ? 8 : 0;
      for (let x = -8; x < s; x += 16) {
        ctx.fillStyle = (x + row) % 3 ? "#635a4e" : "#564e43";
        ctx.fillRect(x + off, y, 15, 7);
        ctx.fillStyle = "#39332b";
        ctx.fillRect(x + off, y + 6, 15, 1);
        ctx.fillRect(x + off + 14, y, 1, 7);
      }
    }
    speckle(ctx, s, 200, ["#4a4237", "#6e6457"], 0.4);
  }),

  stone: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#6e6e66");
    for (let row = 0; row < 6; row++) {
      const y = row * 11;
      let x = row % 2 ? -8 : 0;
      while (x < s) {
        const w = 10 + ((Math.random() * 12) | 0);
        const shade = 96 + ((Math.random() * 40) | 0);
        ctx.fillStyle = `rgb(${shade},${shade},${shade - 8})`;
        ctx.fillRect(x + 1, y + 1, w - 2, 9);
        ctx.fillStyle = "rgba(255,255,255,0.14)";
        ctx.fillRect(x + 1, y + 1, w - 2, 2);
        ctx.fillStyle = "#40403a";
        ctx.fillRect(x, y, w, 1);
        x += w;
      }
    }
    speckle(ctx, s, 160, ["#57574f", "#82827a"], 0.4);
  }),

  bark: makeTex(32, (ctx, s) => {
    grayscaleBase(ctx, s, "#6d563c");
    for (let x = 0; x < s; x += 2) {
      const d = Math.random();
      ctx.fillStyle = d < 0.3 ? "#4e3b28" : d < 0.7 ? "#79603f" : "#5c4731";
      ctx.fillRect(x, 0, 2, s);
    }
    for (let i = 0; i < 14; i++) {
      const x = (Math.random() * s) | 0;
      const y = (Math.random() * s) | 0;
      ctx.fillStyle = "#3c2d1e";
      ctx.fillRect(x, y, 2, 5 + ((Math.random() * 8) | 0));
    }
  }),

  foliage: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#2d5a2a");
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = 4 + Math.random() * 8;
      ctx.fillStyle = Math.random() < 0.5 ? "#234a20" : "#377034";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    }
    speckle(ctx, s, 300, ["#1c3a1a", "#41803c", "#2a5228"], 0.8);
    speckle(ctx, s, 60, ["#54964a"], 0.6);
  }),

  hay: makeTex(32, (ctx, s) => {
    grayscaleBase(ctx, s, "#b59a4e");
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = Math.random() < 0.5 ? "#93793a" : "#cbb262";
      const y = (Math.random() * s) | 0;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(s, y + ((Math.random() * 4 - 2) | 0));
      ctx.stroke();
    }
    ctx.fillStyle = "#6e5a28";
    ctx.fillRect(0, 0, s, 1);
    ctx.fillRect(0, s - 1, s, 1);
  }),

  staves: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#84684a");
    for (let x = 0; x < s; x += 8) {
      ctx.fillStyle = x % 16 ? "#7b6043" : "#8d7050";
      ctx.fillRect(x, 0, 7, s);
      ctx.fillStyle = "#4e3b26";
      ctx.fillRect(x + 7, 0, 1, s);
      ctx.fillStyle = "rgba(50,36,20,0.4)";
      ctx.fillRect(x + 2, 0, 1, s);
    }
    speckle(ctx, s, 120, ["#6b5238", "#97795a"], 0.35);
  }),

  /* ---- alien + metal ---- */
  chitin: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#9aa08e");
    for (let row = 0; row < 8; row++) {
      const y = row * 8;
      const off = row % 2 ? 4 : 0;
      for (let x = -8; x < s; x += 8) {
        const shade = 128 + ((Math.random() * 50) | 0);
        ctx.fillStyle = `rgb(${shade},${shade + 6},${shade - 10})`;
        ctx.beginPath();
        ctx.arc(x + off + 4, y + 8, 5.5, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = "rgba(40,50,35,0.55)";
        ctx.fillRect(x + off - 1, y + 7, 10, 1);
      }
    }
    /* glowing vein cracks */
    ctx.strokeStyle = "rgba(190,255,170,0.5)";
    for (let i = 0; i < 5; i++) {
      let x = (Math.random() * s) | 0;
      let y = 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      while (y < s) {
        x += ((Math.random() * 6 - 3) | 0);
        y += 4 + ((Math.random() * 5) | 0);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    speckle(ctx, s, 140, ["#7d836f", "#aeb4a0"], 0.35);
  }),

  hidePlate: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#5a6152");
    /* big armor plates */
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 16;
        const y = row * 16;
        const shade = 78 + ((Math.random() * 30) | 0);
        ctx.fillStyle = `rgb(${shade},${shade + 4},${shade - 6})`;
        ctx.fillRect(x + 1, y + 1, 14, 14);
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(x + 1, y + 1, 14, 3);
        /* rivets */
        ctx.fillStyle = "#2c322a";
        ctx.fillRect(x + 2, y + 2, 2, 2);
        ctx.fillRect(x + 12, y + 2, 2, 2);
        ctx.fillRect(x + 2, y + 12, 2, 2);
        ctx.fillRect(x + 12, y + 12, 2, 2);
      }
    }
    speckle(ctx, s, 120, ["#4a5145", "#6c7463"], 0.3);
  }),

  steel: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#7c8288");
    for (let y = 0; y < s; y += 2) {
      ctx.fillStyle = y % 4 ? "rgba(96,102,108,0.5)" : "rgba(138,144,150,0.5)";
      ctx.fillRect(0, y, s, 1);
    }
    /* scratches */
    ctx.strokeStyle = "rgba(220,226,232,0.4)";
    for (let i = 0; i < 10; i++) {
      const x = (Math.random() * s) | 0;
      const y = (Math.random() * s) | 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((Math.random() * 14 - 7) | 0), y + ((Math.random() * 6 - 3) | 0));
      ctx.stroke();
    }
    /* plate seams + rivets */
    ctx.fillStyle = "#43484e";
    ctx.fillRect(0, 31, s, 2);
    ctx.fillRect(31, 0, 2, s);
    ctx.fillStyle = "#31363b";
    for (const rx of [6, 24, 40, 58])
      for (const ry of [6, 24, 40, 58]) ctx.fillRect(rx, ry, 2, 2);
    speckle(ctx, s, 120, ["#666c72", "#9aa0a6"], 0.3);
  }),

  brassMetal: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#9d8a5c");
    for (let y = 0; y < s; y += 2) {
      ctx.fillStyle = y % 4 ? "rgba(120,102,60,0.5)" : "rgba(170,150,100,0.5)";
      ctx.fillRect(0, y, s, 1);
    }
    /* patina blotches */
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = "rgba(90,120,90,0.25)";
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 2 + Math.random() * 4, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(240,220,160,0.45)";
    for (let i = 0; i < 8; i++) {
      const x = (Math.random() * s) | 0;
      const y = (Math.random() * s) | 0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((Math.random() * 10) | 0), y + ((Math.random() * 4 - 2) | 0));
      ctx.stroke();
    }
  }),

  /* ---- props ---- */
  crate: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#8a7355");
    for (let row = 0; row < 4; row++) {
      ctx.fillStyle = row % 2 ? "#7d6849" : "#947c5c";
      ctx.fillRect(0, row * 16, s, 16);
      ctx.fillStyle = "#453823";
      ctx.fillRect(0, row * 16 + 15, s, 1);
    }
    /* corner iron + stencil */
    ctx.fillStyle = "#55524c";
    ctx.fillRect(0, 0, 6, 6);
    ctx.fillRect(s - 6, 0, 6, 6);
    ctx.fillRect(0, s - 6, 6, 6);
    ctx.fillRect(s - 6, s - 6, 6, 6);
    ctx.fillStyle = "rgba(58,46,26,0.85)";
    starPath(ctx, s / 2, s / 2 - 4, 12, 5);
    ctx.fill();
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("CONT.ARMY", s / 2, s - 9);
    speckle(ctx, s, 90, ["#6a573d", "#a08863"], 0.35);
  }),

  windowGlow: makeTex(32, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s * 0.72);
    g.addColorStop(0, "#ffe9b0");
    g.addColorStop(0.55, "#f0a948");
    g.addColorStop(1, "#a35c1c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    /* mullion cross */
    ctx.fillStyle = "#3a2a17";
    ctx.fillRect(0, s / 2 - 1, s, 3);
    ctx.fillRect(s / 2 - 1, 0, 3, s);
    ctx.fillRect(0, 0, s, 2);
    ctx.fillRect(0, s - 2, s, 2);
    ctx.fillRect(0, 0, 2, s);
    ctx.fillRect(s - 2, 0, 2, s);
  }, false),

  lanternGlass: makeTex(16, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s * 0.7);
    g.addColorStop(0, "#fff3c8");
    g.addColorStop(0.6, "#ffae4c");
    g.addColorStop(1, "#8a4a12");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#2a2318";
    ctx.fillRect(s / 2 - 1, 0, 1, s);
    ctx.fillRect(0, 0, s, 1);
    ctx.fillRect(0, s - 1, s, 1);
  }, false),

  /* ---- sky & tech ---- */
  moon: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#c8dcae");
    speckle(ctx, s, 420, ["#b8cf9d", "#d5e6bc"], 0.5);
    for (let i = 0; i < 9; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = 2 + Math.random() * 6;
      ctx.fillStyle = "#a8bd8c";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
      ctx.fillStyle = "#93a97a";
      ctx.beginPath();
      ctx.arc(x - r * 0.2, y - r * 0.2, r * 0.6, 0, 7);
      ctx.fill();
      ctx.fillStyle = "rgba(240,250,220,0.5)";
      ctx.beginPath();
      ctx.arc(x + r * 0.35, y + r * 0.35, r * 0.3, 0, 7);
      ctx.fill();
    }
  }, false),

  shipHull: makeTex(64, (ctx, s) => {
    grayscaleBase(ctx, s, "#2e3630");
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * 16;
        const y = row * 16;
        const shade = 40 + ((Math.random() * 16) | 0);
        ctx.fillStyle = `rgb(${shade},${shade + 8},${shade + 4})`;
        ctx.fillRect(x + 1, y + 1, 14, 14);
      }
    }
    ctx.fillStyle = "#161c18";
    for (let i = 0; i <= 4; i++) {
      ctx.fillRect(0, i * 16 - 1, s, 2);
      ctx.fillRect(i * 16 - 1, 0, 2, s);
    }
    /* vents + glowing seams */
    ctx.fillStyle = "#0d120f";
    for (let i = 0; i < 6; i++)
      ctx.fillRect(4 + ((Math.random() * 48) | 0), 4 + ((Math.random() * 48) | 0), 6, 2);
    ctx.fillStyle = "rgba(110,255,120,0.6)";
    ctx.fillRect(0, 47, s, 1);
    speckle(ctx, s, 90, ["#3a443d", "#222a25"], 0.4);
  }),

  vortex: makeTex(128, (ctx, s) => {
    grayscaleBase(ctx, s, "#061107");
    const cx = s / 2;
    const cy = s / 2;
    for (let arm = 0; arm < 5; arm++) {
      const a0 = (arm / 5) * Math.PI * 2;
      for (let r = 4; r < s / 2; r += 2) {
        const a = a0 + r * 0.09;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        const bright = Math.max(0, 1 - r / (s / 2));
        ctx.fillStyle = `rgba(${90 + bright * 90},${200 + bright * 55},${80 + bright * 80},${0.16 + bright * 0.5})`;
        ctx.fillRect(x, y, 3, 3);
      }
    }
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 14);
    g.addColorStop(0, "#eaffe4");
    g.addColorStop(0.5, "#7dff64");
    g.addColorStop(1, "rgba(20,60,20,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, 7);
    ctx.fill();
    speckle(ctx, s, 200, ["#1c4a1e", "#3fae42"], 0.3);
  }, false),

  glowRadial: makeTex(64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.35, "rgba(255,255,255,0.4)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, false),

  /* apothecary paper label with red cross */
  paper: makeTex(32, (ctx, s) => {
    grayscaleBase(ctx, s, "#e2d5ae");
    speckle(ctx, s, 90, ["#cdbf96", "#efe4c2"], 0.5);
    ctx.fillStyle = "#8a1e14";
    ctx.fillRect(s / 2 - 4, s / 2 - 11, 8, 22);
    ctx.fillRect(s / 2 - 11, s / 2 - 4, 22, 8);
    ctx.strokeStyle = "rgba(90,60,30,0.5)";
    ctx.strokeRect(2.5, 2.5, s - 5, s - 5);
    ctx.fillStyle = "rgba(90,70,40,0.6)";
    ctx.fillRect(6, s - 8, s - 12, 2);
  }, false),

  /* enemy vitals bar (fill portion, tinted per-material) */
  hpBar: makeTex(16, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = "#0a0f0a";
    ctx.fillRect(0, 6, s, 4);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(1, 7, s - 2, 2);
  }, false),

  /* sailcloth for windmill */
  sail: makeTex(32, (ctx, s) => {
    grayscaleBase(ctx, s, "#b8ad8e");
    for (let x = 0; x < s; x += 4) {
      ctx.fillStyle = "rgba(90,80,60,0.3)";
      ctx.fillRect(x, 0, 1, s);
    }
    for (let y = 0; y < s; y += 8) {
      ctx.fillStyle = "rgba(90,80,60,0.45)";
      ctx.fillRect(0, y, s, 1);
    }
    speckle(ctx, s, 60, ["#9c9172", "#c9bf9f"], 0.35);
  }),

  /* ---------- backdrop ---------- */
  skyGradient: makeTex(32, (ctx, s) => {
    /* top half = dome above the horizon. Bottom half = below the horizon,
       matched to the scene fog color so the ground plane, ground mist and
       forest wall all melt into it — no bright band under the treeline. */
    const g = ctx.createLinearGradient(0, 0, 0, s * 0.5);
    g.addColorStop(0, "#020911");
    g.addColorStop(0.38, "#07222c");
    g.addColorStop(0.7, "#0e3a33");
    g.addColorStop(0.9, "#1d4531");
    g.addColorStop(1, "#122b1c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s * 0.5 + 1);
    ctx.fillStyle = "#08140d";
    ctx.fillRect(0, s * 0.5, s, s * 0.5);
  }, false),

  aurora: makeTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let band = 0; band < 3; band++) {
      const yMid = s * (0.24 + band * 0.22);
      for (let x = 0; x < s; x++) {
        const wob =
          Math.sin(x * 0.09 + band * 2.1) * 6 + Math.sin(x * 0.023 + band) * 4;
        const thick = 5 + Math.sin(x * 0.05 + band * 4) * 2.5;
        const g = ctx.createLinearGradient(0, yMid + wob - thick, 0, yMid + wob + thick);
        const a = 0.55 - band * 0.14;
        const col = band === 1 ? "110,255,200" : "84,230,120";
        g.addColorStop(0, "rgba(84,230,120,0)");
        g.addColorStop(0.5, `rgba(${col},${a})`);
        g.addColorStop(1, "rgba(84,230,120,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x, yMid + wob - thick, 1, thick * 2);
      }
    }
  }),

  /* soft cloud puff cluster for drifting sky banks */
  cloudPuff: makeTex(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 7; i++) {
      const cx = s * (0.25 + Math.random() * 0.5);
      const cy = s * (0.35 + Math.random() * 0.3);
      const r = s * (0.14 + Math.random() * 0.16);
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
      g.addColorStop(0, "rgba(255,255,255,0.85)");
      g.addColorStop(0.6, "rgba(255,255,255,0.35)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 7);
      ctx.fill();
    }
  }, false),

  tavernSign: makeTex(128, (ctx, s) => {
    grayscaleBase(ctx, s, "#5a422a");
    for (let y = 0; y < s; y += 14) {
      ctx.fillStyle = y % 28 ? "#523b24" : "#61482e";
      ctx.fillRect(0, y, s, 14);
      ctx.fillStyle = "rgba(40,28,14,0.55)";
      ctx.fillRect(0, y + 13, s, 1);
      for (let g2 = 0; g2 < 4; g2++) {
        ctx.fillStyle = "rgba(38,26,14,0.3)";
        ctx.fillRect(0, y + ((Math.random() * 12) | 0), s, 1);
      }
    }
    ctx.strokeStyle = "#2e2012";
    ctx.lineWidth = 7;
    ctx.strokeRect(4, 4, s - 8, s - 8);
    ctx.fillStyle = "#c9a24b";
    for (const [nx, ny] of [[10, 10], [s - 10, 10], [10, s - 10], [s - 10, s - 10]])
      ctx.fillRect(nx - 2, ny - 2, 5, 5);
    ctx.fillStyle = "#e8d9a8";
    ctx.font = "bold 17px serif";
    ctx.textAlign = "center";
    ctx.fillText("GREEN DRAGON", s / 2, 34);
    ctx.fillStyle = "#d8a648";
    ctx.fillRect(s / 2 - 40, 41, 80, 3);
    /* tankard */
    ctx.fillStyle = "#c9a24b";
    ctx.fillRect(s / 2 - 12, 52, 20, 26);
    ctx.strokeStyle = "#c9a24b";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(s / 2 + 13, 65, 8, -1.2, 1.2);
    ctx.stroke();
    ctx.fillStyle = "#f0e6c8";
    ctx.fillRect(s / 2 - 12, 49, 20, 6);
    ctx.fillStyle = "#8a6a34";
    ctx.font = "bold 12px serif";
    ctx.fillText("TAVERN  •  1776", s / 2, 100);
    speckle(ctx, s, 220, ["#4a3520", "#6b5334"], 0.3);
  }, false),

  /* painted far-forest panorama — wide canvas so texels stay near-square
     when wrapped around the horizon cylinder */
  forestWall: makeTexW(1024, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    /* one pine = stacked triangles; drawn as a filled path */
    const pine = (
      x: number,
      baseY: number,
      ph: number,
      pw: number,
      fill: string
    ): void => {
      ctx.fillStyle = fill;
      const tiers = 3 + ((Math.random() * 2) | 0);
      for (let t = 0; t < tiers; t++) {
        const ty = baseY - (ph * t) / tiers;
        const tw = pw * (1 - (t / tiers) * 0.55);
        const th = ph / tiers + ph * 0.16;
        ctx.beginPath();
        ctx.moveTo(x - tw / 2, ty);
        ctx.lineTo(x + tw / 2, ty);
        ctx.lineTo(x, ty - th);
        ctx.closePath();
        ctx.fill();
      }
    };
    /* far band: hazy, low, tight jagged ridge */
    for (let x = -40; x < w + 40; x += 12 + Math.random() * 9) {
      const ph = 26 + Math.random() * 22;
      pine(x, h * 0.58, ph, ph * 0.5, "#0e2415");
    }
    ctx.fillStyle = "#0e2415";
    ctx.fillRect(0, h * 0.56, w, h * 0.44);
    /* valley haze between the far and mid bands — must be painted BEFORE the
       sky-erase pass so nothing of it leaks into the transparent sky region */
    const haze = ctx.createLinearGradient(0, h * 0.58, 0, h * 0.72);
    haze.addColorStop(0, "rgba(22,46,32,0)");
    haze.addColorStop(0.5, "rgba(22,46,32,0.22)");
    haze.addColorStop(1, "rgba(22,46,32,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, h * 0.58, w, h * 0.14);
    /* mid band */
    for (let x = -40; x < w + 40; x += 17 + Math.random() * 13) {
      const ph = 38 + Math.random() * 32;
      pine(x, h * 0.74, ph, ph * 0.46, "#081a0e");
    }
    ctx.fillStyle = "#081a0e";
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    /* near band: tall pines, some with bare dead tops */
    for (let x = -40; x < w + 40; x += 24 + Math.random() * 22) {
      const ph = 62 + Math.random() * 66;
      pine(x, h * 0.9, ph, ph * 0.42, "#040f08");
      if (Math.random() < 0.1) {
        /* dead snag poking above the canopy */
        ctx.fillStyle = "#040f08";
        const sy = h * 0.9 - ph - 12 - Math.random() * 12;
        ctx.fillRect(x - 1.5, sy, 3, 16 + ph * 0.1);
        ctx.fillRect(x - 6, sy + 7, 5, 2);
        ctx.fillRect(x + 2, sy + 12, 5, 2);
      }
    }
    ctx.fillStyle = "#040f08";
    ctx.fillRect(0, h * 0.88, w, h * 0.12);
    /* erase the top so the sky shows through above the treeline */
    const fade = ctx.createLinearGradient(0, 0, 0, h * 0.55);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(0.5, "rgba(0,0,0,1)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h * 0.55);
    ctx.globalCompositeOperation = "source-over";
    /* ground mist blending the base into the fog color — fully opaque at the
       very bottom so the band fuses with the terrain instead of floating */
    const mist = ctx.createLinearGradient(0, h * 0.78, 0, h);
    mist.addColorStop(0, "rgba(8,20,13,0)");
    mist.addColorStop(0.6, "rgba(8,20,13,0.85)");
    mist.addColorStop(1, "rgba(8,20,13,1)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
  }),
};
