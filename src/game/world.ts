import * as THREE from "three";
import { makeMat, makeBasic } from "./psx";
import { TEX } from "./textures";

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldRefs {
  obstacles: AABB[];
  windmillBlades: THREE.Group;
  ship: THREE.Group;
  lanternMats: THREE.MeshLambertMaterial[];
  shipMats: THREE.MeshBasicMaterial[];
  shipGlow: THREE.Mesh;
  wheat: THREE.Group[];
  auroraMat: THREE.MeshBasicMaterial;
  fogBanks: { sprite: THREE.Sprite; speed: number }[];
  wisps: THREE.Sprite[];
  torchMats: THREE.MeshLambertMaterial[];
  torchLights: THREE.PointLight[];
  pondMat: THREE.MeshBasicMaterial;
  smokeSpots: THREE.Vector3[];
  clouds: { sprite: THREE.Sprite; ang: number; radius: number; speed: number; baseY: number }[];
  scouts: { mesh: THREE.Group; ang: number; radius: number; h: number; speed: number; tip: THREE.MeshBasicMaterial }[];
  bats: { group: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh; ang: number; radius: number; h: number; speed: number; flap: number }[];
  fireflies: THREE.Sprite[];
  starsTwinkle: THREE.PointsMaterial;
  moonPos: THREE.Vector3;
}

export function collideCircle(
  px: number,
  pz: number,
  r: number,
  obs: AABB[]
): { x: number; z: number } {
  for (const b of obs) {
    const cx = Math.max(b.minX, Math.min(px, b.maxX));
    const cz = Math.max(b.minZ, Math.min(pz, b.maxZ));
    let dx = px - cx;
    let dz = pz - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        dx /= d;
        dz /= d;
        px = cx + dx * r;
        pz = cz + dz * r;
      } else {
        const l = px - b.minX;
        const rr = b.maxX - px;
        const t = pz - b.minZ;
        const bb = b.maxZ - pz;
        const m = Math.min(l, rr, t, bb);
        if (m === l) px = b.minX - r;
        else if (m === rr) px = b.maxX + r;
        else if (m === t) pz = b.minZ - r;
        else pz = b.maxZ + r;
      }
    }
  }
  return { x: px, z: pz };
}

export function hitsObstacle(
  x: number,
  z: number,
  obs: AABB[],
  margin = 0.25
): boolean {
  for (const b of obs)
    if (
      x > b.minX - margin &&
      x < b.maxX + margin &&
      z > b.minZ - margin &&
      z < b.maxZ + margin
    )
      return true;
  return false;
}

const PATHS: number[][] = [
  [0, -2, 24, -28],
  [0, 0, -36, 26],
  [0, 0, -18, -46],
  [4, 3, 34, 30],
  [-2, -2, -30, -20],
];

function distSeg(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/** Build the colonial homestead under siege — flat-shaded, PS2-textured. */
export function buildWorld(scene: THREE.Scene): WorldRefs {
  const obstacles: AABB[] = [];
  const lanternMats: THREE.MeshLambertMaterial[] = [];
  const shipMats: THREE.MeshBasicMaterial[] = [];
  const clouds: WorldRefs["clouds"] = [];
  const scouts: WorldRefs["scouts"] = [];
  const bats: WorldRefs["bats"] = [];
  const fireflies: THREE.Sprite[] = [];

  scene.background = new THREE.Color(0x08140d);
  scene.fog = new THREE.Fog(0x08140d, 38, 165);

  /* ---------- helpers ---------- */
  const tex = (
    map: THREE.Texture,
    tint: number,
    opts: Partial<THREE.MeshLambertMaterialParameters> = {}
  ): THREE.MeshLambertMaterial => makeMat(tint, { map, ...opts });

  const addObs = (x: number, z: number, hw: number, hd: number): void => {
    obstacles.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  };

  /* ---------- ground with worn dirt paths ---------- */
  TEX.grass.repeat.set(58, 58);
  const geo = new THREE.PlaneGeometry(240, 240, 52, 52);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors: number[] = [];
  const palette = [0x214024, 0x2a552e, 0x182d1b, 0x234723];
  const dirtCols = [0x3a3320, 0x2f2a19, 0x453b24];
  const c = new THREE.Color();
  const dirt = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, (Math.random() - 0.5) * 0.22);
    const x = pos.getX(i);
    const z = pos.getZ(i);
    c.setHex(
      Math.random() < 0.12
        ? dirtCols[(Math.random() * dirtCols.length) | 0]
        : palette[(Math.random() * palette.length) | 0]
    );
    let d = 1e9;
    for (const p of PATHS) d = Math.min(d, distSeg(x, z, p[0], p[1], p[2], p[3]));
    if (d < 1.7) {
      const w =
        (1 - d / 1.7) * (0.72 + Math.random() * 0.28);
      dirt.setHex(dirtCols[(Math.random() * dirtCols.length) | 0]);
      c.lerp(dirt, w);
    }
    c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.03);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  scene.add(
    new THREE.Mesh(geo, makeMat(0xffffff, { vertexColors: true, map: TEX.grass }))
  );

  /* ---------- sky dome ---------- */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(248, 16, 12),
    new THREE.MeshBasicMaterial({
      map: TEX.skyGradient,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    })
  );
  scene.add(sky);

  /* ---------- alien aurora ribbons ---------- */
  const auroraMat = new THREE.MeshBasicMaterial({
    map: TEX.aurora,
    fog: false,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const aurora1 = new THREE.Mesh(new THREE.PlaneGeometry(360, 74), auroraMat);
  aurora1.position.set(0, 98, -196);
  scene.add(aurora1);
  const aurora2 = new THREE.Mesh(new THREE.PlaneGeometry(300, 62), auroraMat);
  aurora2.rotation.y = Math.PI / 2.4;
  aurora2.position.set(-180, 88, 50);
  scene.add(aurora2);

  /* ---------- drifting fog banks ---------- */
  const fogBanks: { sprite: THREE.Sprite; speed: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.glowRadial,
      color: 0x33523f,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const a = (i / 6) * Math.PI * 2 + Math.random();
    const r = 86 + Math.random() * 28;
    sp.position.set(Math.cos(a) * r, 2.5 + Math.random() * 4.5, Math.sin(a) * r);
    sp.scale.set(44 + Math.random() * 28, 13 + Math.random() * 9, 1);
    scene.add(sp);
    fogBanks.push({ sprite: sp, speed: 0.5 + Math.random() * 0.9 });
  }

  /* ---------- horizon tree-line + nearer ridge ---------- */
  const lineM = makeMat(0x0d2413);
  const lineM2 = makeMat(0x0a1c0e);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2 + Math.random() * 0.12;
    const r = 118 + Math.random() * 16;
    const h = 9 + Math.random() * 11;
    const t = new THREE.Mesh(
      new THREE.ConeGeometry(3 + Math.random() * 2.6, h, 5),
      Math.random() < 0.5 ? lineM : lineM2
    );
    t.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r);
    scene.add(t);
  }
  const ridgeM = makeMat(0x0f2a16);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.22;
    const r = 100 + Math.random() * 12;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(18 + Math.random() * 14, 8 + Math.random() * 7, 6),
      ridgeM
    );
    hill.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    scene.add(hill);
  }

  /* ---------- painted far-forest panorama cylinder ---------- */
  {
    const wallTex = TEX.forestWall.clone();
    wallTex.needsUpdate = true;
    wallTex.repeat.x = 4;
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(230, 230, 40, 48, 1, true),
      new THREE.MeshBasicMaterial({
        map: wallTex,
        transparent: true,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      })
    );
    /* sunk below terrain so the treeline melts into the ground, not floats above it */
    wall.position.y = 10;
    scene.add(wall);
  }

  /* ---------- burning farmhouse (out of reach) ---------- */
  const smokeSpots: THREE.Vector3[] = [];
  const torchLights: THREE.PointLight[] = [];
  {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 5.4), makeMat(0x241a10, { map: TEX.logs }));
    body.position.y = 2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.4, 2.6, 4), makeMat(0x17110a, { map: TEX.roof }));
    roof.position.y = 5.2;
    roof.rotation.y = Math.PI / 4;
    const winM = makeMat(0xff6a24, {
      map: TEX.windowGlow,
      emissive: 0xff4a10,
      emissiveIntensity: 1.6,
    });
    lanternMats.push(winM);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), winM);
    win.position.set(-1.6, 2.2, 2.72);
    const win2 = win.clone();
    win2.position.x = 1.2;
    const doorM = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.3), makeBasic(0x0a0705));
    doorM.position.set(-0.2, 1.15, 2.73);
    const burnLight = new THREE.PointLight(0xff6a24, 30, 34, 2);
    burnLight.position.set(0, 4.5, 0);
    torchLights.push(burnLight);
    g.add(body, roof, win, win2, doorM, burnLight);
    g.position.set(-98, 0, 54);
    g.rotation.y = 0.8;
    scene.add(g);
    smokeSpots.push(new THREE.Vector3(-98, 6.5, 54));
  }

  /* ---------- houses ---------- */
  const windowMat = (): THREE.MeshLambertMaterial => {
    const m = makeMat(0xffd9a0, {
      map: TEX.windowGlow,
      emissive: 0xffb158,
      emissiveMap: TEX.windowGlow,
      emissiveIntensity: 1.1,
    });
    lanternMats.push(m);
    return m;
  };

  const house = (x: number, z: number, s: number, rotY: number): void => {
    const g = new THREE.Group();
    const w = 8 * s;
    const h = 4.6 * s;
    const d = 6 * s;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tex(TEX.logs, 0x93795a));
    body.position.y = h / 2 + 0.7 * s;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.3, 0.9 * s, d + 0.3),
      tex(TEX.stone, 0x8d8a7c)
    );
    base.position.y = 0.45 * s;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3 * s, 4),
      tex(TEX.roof, 0x6e6154)
    );
    roof.position.y = h + 0.7 * s + 1.5 * s;
    roof.rotation.y = Math.PI / 4;
    const trimMat = tex(TEX.woodGrain, 0xd9c9a2);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.28, h, 0.28), trimMat);
        corner.position.set((sx * w) / 2, h / 2 + 0.7 * s, (sz * d) / 2);
        g.add(corner);
      }
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.4 * s, 2.4 * s, 0.18),
      tex(TEX.planks, 0x4e3820)
    );
    door.position.set(0, 1.2 * s + 0.6, d / 2 + 0.1);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.06), tex(TEX.brassMetal, 0xd8b25a));
    knob.position.set(0.45 * s, 1.25 * s + 0.6, d / 2 + 0.22);
    const hingeM = tex(TEX.steel, 0x4a4f54);
    const hinge1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), hingeM);
    hinge1.position.set(-0.55 * s, 2.1 * s, d / 2 + 0.22);
    const hinge2 = hinge1.clone();
    hinge2.position.y = 0.9 * s + 0.6;
    const step = new THREE.Mesh(new THREE.BoxGeometry(2 * s, 0.24, 0.9), tex(TEX.stone, 0x83806f));
    step.position.set(0, 0.12, d / 2 + 0.55);
    const winFrame = tex(TEX.woodGrain, 0x3a2c1a);
    for (const sx of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15 * s, 1.15 * s), windowMat());
      win.position.set(2.2 * s * sx, 2.5 * s, d / 2 + 0.12);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4 * s, 1.4 * s, 0.1), winFrame);
      frame.position.set(2.2 * s * sx, 2.5 * s, d / 2 + 0.05);
      const shutterM = tex(TEX.planks, 0x2e4632);
      const sh1 = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 1.3 * s, 0.09), shutterM);
      sh1.position.set(2.2 * s * sx - 0.85 * s, 2.5 * s, d / 2 + 0.11);
      const sh2 = sh1.clone();
      sh2.position.x = 2.2 * s * sx + 0.85 * s;
      g.add(win, frame, sh1, sh2);
    }
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(1 * s, 2.6 * s, 1 * s),
      tex(TEX.stone, 0x97927f)
    );
    chimney.position.set(2.4 * s, h + 1.4 * s, -1 * s);
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.25 * s, 0.22, 1.25 * s), tex(TEX.stone, 0x6e6a5c));
    chimCap.position.set(2.4 * s, h + 2.75 * s, -1 * s);
    g.add(body, base, roof, door, knob, hinge1, hinge2, step, chimney, chimCap);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    addObs(x, z, w / 2 + 0.3, d / 2 + 0.3);
  };
  house(24, -28, 1, 0.2);
  house(-36, 26, 0.9, -0.5);
  house(-18, -46, 0.8, 2.4);

  /* ---------- barn ---------- */
  {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(13, 6, 9), tex(TEX.planks, 0x8a3a28));
    body.position.y = 3;
    const trimMat = tex(TEX.woodGrain, 0xd9cfae);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 0.3), trimMat);
        corner.position.set(sx * 6.4, 3, sz * 4.4);
        g.add(corner);
      }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(9.6, 3.6, 4), tex(TEX.roof, 0x4c4136));
    roof.position.y = 7.6;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.75);
    const doorM = new THREE.Mesh(new THREE.BoxGeometry(3.6, 4.6, 0.22), tex(TEX.planks, 0x5e2a1c));
    doorM.position.set(0, 2.3, 4.55);
    const braceM = tex(TEX.woodGrain, 0xc9b98e);
    const brace1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.4, 0.08), braceM);
    brace1.position.set(0, 2.3, 4.7);
    brace1.rotation.z = 0.66;
    const brace2 = brace1.clone();
    brace2.rotation.z = -0.66;
    const loft = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.2, 0.12), makeBasic(0x120b06));
    loft.position.set(0, 5.1, 4.53);
    const loftFrame = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 0.08), trimMat);
    loftFrame.position.set(0, 5.1, 4.5);
    g.add(body, roof, doorM, brace1, brace2, loft, loftFrame);
    /* hay bales */
    for (const hb of [
      [8.4, 2.4, 0.4],
      [9.6, 1.4, -0.3],
      [9.0, 3.6, 1.1],
    ]) {
      const bale = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 1.1), tex(TEX.hay, 0xd8c070));
      bale.position.set(hb[0], 0.42, hb[1]);
      bale.rotation.y = hb[2];
      g.add(bale);
    }
    g.position.set(34, 0, 30);
    g.rotation.y = -0.35;
    scene.add(g);
    addObs(34, 30, 6.9, 4.9);
  }

  /* ---------- windmill ---------- */
  let windmillBlades = new THREE.Group();
  {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 3.1, 9, 6),
      tex(TEX.stone, 0x9b937f)
    );
    body.position.y = 4.5;
    const bandM = tex(TEX.woodGrain, 0x4e3b24);
    for (const y of [2.6, 6.2]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.62, 2.72, 0.34, 6), bandM);
      band.position.y = y;
      g.add(band);
    }
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.2, 6), tex(TEX.roof, 0x57493a));
    cap.position.y = 10;
    windmillBlades = new THREE.Group();
    const frameM = tex(TEX.woodGrain, 0x5d4527);
    const sailM = tex(TEX.sail, 0xd8cfb0);
    for (let i = 0; i < 4; i++) {
      const holder = new THREE.Group();
      const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 6.6, 0.12), frameM);
      rail1.position.set(-0.5, 3.4, 0);
      const rail2 = rail1.clone();
      rail2.position.x = 0.5;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.92, 5.2, 0.06), sailM);
      sail.position.set(0, 3.7, 0);
      holder.add(rail1, rail2, sail);
      for (const cy of [1.4, 3.4, 5.4]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.1), frameM);
        bar.position.set(0, cy, 0);
        holder.add(bar);
      }
      holder.rotation.z = (i * Math.PI) / 2;
      windmillBlades.add(holder);
    }
    const hub = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), frameM);
    windmillBlades.add(hub);
    const tailPole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 3.4), frameM);
    tailPole.position.set(0, 0, -2);
    const vane = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1, 0.08), sailM);
    vane.position.set(0, 0, -3.4);
    windmillBlades.add(tailPole, vane);
    windmillBlades.position.set(0, 8.6, 2.3);
    const platform = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 0.24, 8), frameM);
    platform.position.y = 0.12;
    g.add(body, cap, windmillBlades, platform);
    g.position.set(-30, 0, -20);
    scene.add(g);
    addObs(-30, -20, 3.3, 3.3);
  }

  /* ---------- well ---------- */
  {
    const g = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.3, 1.1, 8),
      tex(TEX.stone, 0x8f8d80)
    );
    base.position.y = 0.55;
    const rimM = tex(TEX.woodGrain, 0x5d4527);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.22, 8), rimM);
    rim.position.y = 1.2;
    const postMat = tex(TEX.bark, 0x6e5233);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.4, 0.2), postMat);
    p1.position.set(-0.95, 2.2, 0);
    const p2 = p1.clone();
    p2.position.x = 0.95;
    const cross = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.18), rimM);
    cross.position.y = 3.35;
    const crank1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.1), tex(TEX.steel, 0x5a6066));
    crank1.position.set(1.35, 3.35, 0);
    const crank2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1), tex(TEX.steel, 0x5a6066));
    crank2.position.set(1.6, 3.15, 0);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 4), tex(TEX.hay, 0xb09a60));
    rope.position.set(0, 2.4, 0);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.32, 6), tex(TEX.staves, 0x8a6a42));
    bucket.position.set(0, 1.55, 0);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1, 4), tex(TEX.roof, 0x57493a));
    canopy.position.y = 3.9;
    canopy.rotation.y = Math.PI / 4;
    g.add(base, rim, p1, p2, cross, crank1, crank2, rope, bucket, canopy);
    g.position.set(9, 0, 13);
    scene.add(g);
    addObs(9, 13, 1.35, 1.35);
  }

  /* ---------- lantern posts ---------- */
  const lantern = (x: number, z: number): void => {
    const g = new THREE.Group();
    const steelM = tex(TEX.steel, 0x3c423c);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.9, 5), steelM);
    pole.position.y = 1.45;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.2, 6), steelM);
    foot.position.y = 0.1;
    const cageTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.5), steelM);
    cageTop.position.y = 3.36;
    const cageBot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.09, 0.5), steelM);
    cageBot.position.y = 2.74;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.42, 4), steelM);
    cap.position.y = 3.66;
    cap.rotation.y = Math.PI / 4;
    const glassM = makeBasic(0xffffff, { map: TEX.lanternGlass });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.54, 0.4), glassM);
    glass.position.y = 3.05;
    const coreM = makeMat(0xffc078, {
      emissive: 0xff9a3c,
      emissiveIntensity: 1.5,
    });
    lanternMats.push(coreM);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.2), coreM);
    core.position.y = 3.05;
    for (const [bx, bz] of [
      [-0.22, -0.22],
      [0.22, -0.22],
      [-0.22, 0.22],
      [0.22, 0.22],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.05), steelM);
      bar.position.set(bx, 3.05, bz);
      g.add(bar);
    }
    const light = new THREE.PointLight(0xff9a3c, 26, 24, 2);
    light.position.y = 3.1;
    g.add(pole, foot, cageTop, cageBot, cap, glass, core, light);
    g.position.set(x, 0, z);
    scene.add(g);
    addObs(x, z, 0.25, 0.25);
  };
  lantern(7, -5);
  lantern(-9, 7);

  /* ---------- fences ---------- */
  const fence = (x: number, z: number, len: number, rotY: number): void => {
    const g = new THREE.Group();
    const mat = tex(TEX.planks, 0x7a6547);
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.1), mat);
    rail1.position.y = 0.78;
    const rail2 = rail1.clone();
    rail2.position.y = 0.4;
    g.add(rail1, rail2);
    const nPosts = Math.max(3, Math.round(len / 1.1));
    for (let i = 0; i <= nPosts; i++) {
      const px = -len / 2 + (i * len) / nPosts;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.02, 0.05), mat);
      post.position.set(px, 0.51, 0);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 4), mat);
      tip.position.set(px, 1.1, 0);
      g.add(post, tip);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    const hw = rotY === 0 ? len / 2 : 0.3;
    const hd = rotY === 0 ? 0.3 : len / 2;
    obstacles.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  };
  fence(0, -32, 18, 0);
  fence(-16, 20, 14, Math.PI / 2);
  fence(22, 4, 12, 0);

  /* ---------- crates ---------- */
  const crate = (x: number, z: number, s = 1, rotY = 0): void => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.25 * s, 1.2 * s, 1.25 * s), makeMat(0xc9b489, { map: TEX.crate }));
    body.position.y = 0.6 * s;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.32 * s, 0.14 * s, 1.32 * s), tex(TEX.planks, 0x8a7350));
    lid.position.y = 1.27 * s;
    g.add(body, lid);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
    addObs(x, z, 0.75 * s, 0.75 * s);
  };
  crate(-4, -15);
  crate(15, 7, 1, 0.5);
  crate(-20, -7, 0.85);
  crate(28, -10, 1.1, 0.3);
  crate(-33, -3, 0.9, 0.8);
  crate(3, 26, 1);

  /* ---------- barrels ---------- */
  const barrel = (x: number, z: number): void => {
    const g = new THREE.Group();
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 1, 8),
      tex(TEX.staves, 0x96734a)
    );
    b.position.y = 0.5;
    const bandM = tex(TEX.steel, 0x565c62);
    const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.1, 8), bandM);
    band1.position.y = 0.22;
    const band2 = band1.clone();
    band2.position.y = 0.78;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 8), tex(TEX.woodGrain, 0x6e5233));
    top.position.y = 1.01;
    g.add(b, band1, band2, top);
    g.position.set(x, 0, z);
    scene.add(g);
    addObs(x, z, 0.55, 0.55);
  };
  barrel(13, -21);
  barrel(14, -20.4);
  barrel(-26, 11);
  barrel(-25, 12);
  barrel(42, 12);

  /* ---------- trees ---------- */
  const tree = (x: number, z: number, s: number): void => {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3 * s, 0.48 * s, 2.4 * s, 5),
      tex(TEX.bark, 0x6e5638)
    );
    trunk.position.set(x, 1.2 * s, z);
    const f1 = new THREE.Mesh(
      new THREE.ConeGeometry(2.3 * s, 3.6 * s, 6),
      tex(TEX.foliage, 0x1c3c1e)
    );
    f1.position.set(x, 3.6 * s, z);
    f1.rotation.y = Math.random() * 3;
    const f2 = new THREE.Mesh(
      new THREE.ConeGeometry(1.6 * s, 2.6 * s, 6),
      tex(TEX.foliage, 0x25512a)
    );
    f2.position.set(x, 5.4 * s, z);
    f2.rotation.y = Math.random() * 3;
    scene.add(trunk, f1, f2);
    addObs(x, z, 0.5 * s, 0.5 * s);
  };
  tree(-62, 42, 1.2);
  tree(57, -37, 1);
  tree(-72, -55, 1.3);
  tree(72, 22, 1.1);
  tree(-52, -32, 0.9);
  tree(50, 57, 1.2);
  tree(-22, 62, 1);
  tree(66, -70, 1.25);
  tree(-78, 12, 1);
  tree(18, -62, 1.1);
  tree(80, 55, 1);
  tree(-60, 75, 1.15);

  /* ---------- rocks ---------- */
  const rockM = tex(TEX.stone, 0x7e8176);
  for (const [rx, rz, rs] of [
    [-14, -30, 0.7],
    [30, -20, 0.9],
    [-40, 4, 0.6],
    [18, 22, 0.8],
    [48, -6, 0.65],
    [-12, 40, 0.75],
    [55, 40, 0.9],
    [-52, -48, 0.8],
    [-2, -55, 0.7],
    [38, 48, 0.6],
  ]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockM);
    rock.position.set(rx, rs * 0.4, rz);
    rock.rotation.set(Math.random(), Math.random() * 3, Math.random());
    rock.scale.set(1, 0.7, 1.1);
    scene.add(rock);
  }

  /* ---------- grass tufts ---------- */
  const tuftA = makeMat(0x2f6a30);
  const tuftB = makeMat(0x3a7a34);
  for (let i = 0; i < 80; i++) {
    const x = (Math.random() - 0.5) * 190;
    const z = (Math.random() - 0.5) * 190;
    if (Math.abs(x) < 8 && Math.abs(z) < 8) continue;
    const t = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.75, 4),
      Math.random() < 0.5 ? tuftA : tuftB
    );
    t.position.set(x, 0.37, z);
    t.rotation.y = Math.random() * 3;
    scene.add(t);
  }

  /* ---------- scorch marks (old landing zones) ---------- */
  const scorchM = makeBasic(0x0a170b);
  for (const [sx, sz] of [
    [-64, -48],
    [66, -32],
    [-8, 72],
    [40, -58],
    [-58, 52],
  ]) {
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(3.2 + Math.random() * 1.6, 12), scorchM);
    scorch.rotation.x = -Math.PI / 2;
    scorch.rotation.z = Math.random() * 3;
    scorch.position.set(sx, 0.05, sz);
    scene.add(scorch);
  }

  /* ---------- distant hills ---------- */
  const hillM = tex(TEX.foliage, 0x122415);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const r = 132 + Math.random() * 26;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(26 + Math.random() * 22, 16 + Math.random() * 18, 6),
      hillM
    );
    hill.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    scene.add(hill);
  }

  /* ---------- sky: moon + halo ---------- */
  const moonPos = new THREE.Vector3(-115, 74, -165);
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(15, 12, 10),
    makeBasic(0xffffff, { map: TEX.moon, fog: false })
  );
  moon.position.copy(moonPos);
  scene.add(moon);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: TEX.glowRadial,
      color: 0xbfe8ae,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
  );
  halo.position.set(-112, 74, -158);
  halo.scale.setScalar(78);
  scene.add(halo);

  /* ---------- mothership ---------- */
  const ship = new THREE.Group();
  const hullM = makeBasic(0xffffff, { map: TEX.shipHull, fog: false });
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(13, 19, 4.5, 8), hullM);
  const dome = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 9, 3, 8),
    makeBasic(0xb8c8b8, { map: TEX.shipHull, fog: false })
  );
  dome.position.y = 3.4;
  const finM = makeBasic(0x8f9c8f, { map: TEX.shipHull, fog: false });
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 5, 4), finM);
    const a = (i / 3) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 12.5, 2.4, Math.sin(a) * 12.5);
    fin.rotation.y = -a;
    ship.add(fin);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 5, 4), finM);
  mast.position.y = 7.2;
  const tipM = makeBasic(0xff4a2a, { fog: false });
  shipMats.push(tipM);
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), tipM);
  tip.position.y = 9.9;
  ship.add(hull, dome, mast, tip);
  for (let i = 0; i < 8; i++) {
    const lm = makeBasic(0xff4a2a, { fog: false });
    shipMats.push(lm);
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.1), lm);
    const a = (i / 8) * Math.PI * 2;
    l.position.set(Math.cos(a) * 15.6, -0.5, Math.sin(a) * 15.6);
    ship.add(l);
  }
  const shipGlow = new THREE.Mesh(
    new THREE.CircleGeometry(11, 16),
    makeBasic(0x46ff5a, {
      map: TEX.glowRadial,
      fog: false,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  shipGlow.rotation.x = -Math.PI / 2;
  shipGlow.position.y = -2.8;
  ship.add(shipGlow);
  ship.position.set(52, 62, -130);
  scene.add(ship);

  /* ---------- stars ---------- */
  const starPos: number[] = [];
  for (let i = 0; i < 300; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = Math.random() * Math.PI * 0.45 + 0.06;
    const r = 255;
    starPos.push(
      Math.cos(a) * Math.cos(e) * r,
      Math.sin(e) * r,
      Math.sin(a) * Math.cos(e) * r
    );
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0x9fd8b0,
        size: 1.6,
        sizeAttenuation: false,
        fog: false,
      })
    )
  );
  /* brighter twinkle layer */
  const starPos2: number[] = [];
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = Math.random() * Math.PI * 0.42 + 0.1;
    const r = 252;
    starPos2.push(
      Math.cos(a) * Math.cos(e) * r,
      Math.sin(e) * r,
      Math.sin(a) * Math.cos(e) * r
    );
  }
  const starGeo2 = new THREE.BufferGeometry();
  starGeo2.setAttribute("position", new THREE.Float32BufferAttribute(starPos2, 3));
  const starsTwinkle = new THREE.PointsMaterial({
    color: 0xeaffec,
    size: 2.6,
    sizeAttenuation: false,
    fog: false,
    transparent: true,
    opacity: 0.7,
  });
  scene.add(new THREE.Points(starGeo2, starsTwinkle));

  /* ---------- drifting cloud banks ---------- */
  for (let i = 0; i < 9; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.cloudPuff,
      color: 0x16281d,
      transparent: true,
      opacity: 0.55 - Math.random() * 0.15,
      depthWrite: false,
      fog: false,
    });
    const sp = new THREE.Sprite(mat);
    const ang = Math.random() * Math.PI * 2;
    const radius = 150 + Math.random() * 60;
    const baseY = 42 + Math.random() * 46;
    sp.position.set(Math.cos(ang) * radius, baseY, Math.sin(ang) * radius);
    sp.scale.set(58 + Math.random() * 44, 16 + Math.random() * 12, 1);
    scene.add(sp);
    clouds.push({ sprite: sp, ang, radius, speed: 0.006 + Math.random() * 0.01, baseY });
  }

  /* ---------- alien scout drones crossing the far sky ---------- */
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.5, 0),
      makeBasic(0x1c2620, { fog: false })
    );
    hull.scale.set(1.5, 0.45, 1.5);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 6, 5),
      makeBasic(0x2c3a30, { fog: false })
    );
    dome.position.y = 0.55;
    const tipM = makeBasic(0xff4a2a, { fog: false });
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.4), tipM);
    tip.position.y = 1.15;
    const eng = new THREE.Mesh(
      new THREE.ConeGeometry(0.4, 1.4, 5),
      makeBasic(0x46ff8a, {
        fog: false,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    eng.rotation.x = Math.PI / 2;
    eng.position.z = -2.4;
    g.add(hull, dome, tip, eng);
    scene.add(g);
    scouts.push({
      mesh: g,
      ang: (i / 3) * Math.PI * 2,
      radius: 122 + i * 13,
      h: 46 + i * 11,
      speed: 0.07 + i * 0.03,
      tip: tipM,
    });
  }

  /* ---------- bats circling the moon ---------- */
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const wingM = new THREE.MeshBasicMaterial({
      color: 0x070d08,
      side: THREE.DoubleSide,
      fog: false,
    });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 4), wingM);
    body.rotation.x = Math.PI / 2;
    const wingGeo = new THREE.PlaneGeometry(0.9, 0.3);
    wingGeo.translate(0.45, 0, 0);
    const wingL = new THREE.Mesh(wingGeo, wingM);
    const wingR = new THREE.Mesh(wingGeo, wingM);
    wingR.scale.x = -1;
    g.add(body, wingL, wingR);
    scene.add(g);
    bats.push({
      group: g,
      wingL,
      wingR,
      ang: Math.random() * Math.PI * 2,
      radius: 16 + Math.random() * 26,
      h: 34 + Math.random() * 22,
      speed: 0.35 + Math.random() * 0.4,
      flap: Math.random() * 6,
    });
  }

  /* ---------- third aurora ribbon, low over the far ridge ---------- */
  const aurora3 = new THREE.Mesh(new THREE.PlaneGeometry(280, 46), auroraMat);
  aurora3.rotation.y = -Math.PI + 0.5;
  aurora3.position.set(150, 58, 130);
  scene.add(aurora3);

  /* ---------- low ground fog ---------- */
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.glowRadial,
      color: 0x3f6650,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const a = Math.random() * Math.PI * 2;
    const r = 40 + Math.random() * 50;
    sp.position.set(Math.cos(a) * r, 1.1, Math.sin(a) * r);
    sp.scale.set(34 + Math.random() * 18, 7, 1);
    scene.add(sp);
    fogBanks.push({ sprite: sp, speed: 0.25 + Math.random() * 0.3 });
  }

  /* ---------- fireflies over the green ---------- */
  for (let i = 0; i < 22; i++) {
    const mat = new THREE.SpriteMaterial({
      map: TEX.glowRadial,
      color: 0xc8e86a,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const f = new THREE.Sprite(mat);
    const a = Math.random() * Math.PI * 2;
    const r = 6 + Math.random() * 42;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const by = 0.4 + Math.random() * 1.6;
    f.position.set(bx, by, bz);
    f.scale.setScalar(0.24 + Math.random() * 0.16);
    f.userData.baseX = bx;
    f.userData.baseY = by;
    scene.add(f);
    fireflies.push(f);
  }

  /* ---------- distant colonial village (beyond the treeline) ---------- */
  {
    const vwinM = new THREE.MeshBasicMaterial({ color: 0xffc06a, fog: false });
    const vbodyM = makeMat(0x2a241a, { map: TEX.logs });
    const vroofM = makeMat(0x20180e, { map: TEX.roof });
    const spotsV: [number, number, number][] = [
      [-58, -122, 0.4],
      [-42, -128, -0.7],
      [-74, -116, 1.3],
    ];
    for (const [vx, vz, vr] of spotsV) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(7, 4.4, 5.6), vbodyM);
      body.position.y = 2.2;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 2.8, 4), vroofM);
      roof.position.y = 5.7;
      roof.rotation.y = Math.PI / 4;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), vwinM);
      win.position.set(0, 2.4, 2.83);
      const win2 = win.clone();
      win2.position.x = -2.3;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), makeMat(0x1c1812));
      chimney.position.set(2.2, 5.6, -1);
      g.add(body, roof, win, win2, chimney);
      g.position.set(vx, 0, vz);
      g.rotation.y = vr;
      scene.add(g);
    }
    /* village chapel spire */
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.4, 12, 4), makeMat(0x1e2a20));
    spire.position.set(-92, 6, -104);
    spire.rotation.y = Math.PI / 4;
    const nave = new THREE.Mesh(new THREE.BoxGeometry(6, 4, 9), makeMat(0x26211a));
    nave.position.set(-92, 2, -104);
    const spireWin = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2), vwinM);
    spireWin.position.set(-92, 6.5, -101.4);
    scene.add(spire, nave, spireWin);
  }

  /* ---------- burning watchtower on the ridge ---------- */
  {
    const g = new THREE.Group();
    const postM = makeMat(0x241a10, { map: TEX.bark });
    for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 15, 0.4), postM);
      post.position.set(px, 7.5, pz);
      g.add(post);
    }
    const platM = makeMat(0x2c2013, { map: TEX.planks });
    for (const py of [7, 12, 15]) {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 3.6), platM);
      plat.position.y = py;
      g.add(plat);
    }
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3, 2.6, 3), makeMat(0x221708, { map: TEX.planks }));
    cabin.position.y = 16.5;
    const cabWin = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      new THREE.MeshBasicMaterial({ color: 0xff7a30, fog: false })
    );
    cabWin.position.set(0, 16.6, 1.52);
    const fireGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: TEX.glowRadial,
        color: 0xff7a2a,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      })
    );
    fireGlow.position.y = 18.6;
    fireGlow.scale.setScalar(9);
    g.add(cabin, cabWin, fireGlow);
    g.position.set(96, 0, 40);
    scene.add(g);
    smokeSpots.push(new THREE.Vector3(96, 18, 40));
  }

  /* ---------- moonlight pool on the green ---------- */
  {
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(11, 18),
      new THREE.MeshBasicMaterial({
        map: TEX.glowRadial,
        color: 0xbfe8c0,
        transparent: true,
        opacity: 0.06,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(8, 0.03, -4);
    scene.add(pool);
  }

  /* ---------- flagpole on the green ---------- */
  {
    const g = new THREE.Group();
    const poleM = tex(TEX.steel, 0x6a7076);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 7, 5), poleM);
    pole.position.y = 3.5;
    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.05), makeBasic(0xb23b2e));
    flag.position.set(1.1, 6.2, 0);
    const canton = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.06), makeBasic(0x2a3c78));
    canton.position.set(0.4, 6.42, 0);
    const ballTop = new THREE.Mesh(new THREE.SphereGeometry(0.12, 5, 4), tex(TEX.brassMetal, 0xd8b25a));
    ballTop.position.y = 7.05;
    g.add(pole, flag, canton, ballTop);
    g.position.set(2, 0, -8);
    g.rotation.y = 0.6;
    scene.add(g);
    addObs(2, -8, 0.2, 0.2);
  }

  /* ---------- wheat field (three sway groups) ---------- */
  const wheat: THREE.Group[] = [];
  {
    const cx = 40;
    const cz = -14;
    const W = 15;
    const D = 11;
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(W + 1.5, 0.14, D + 1.5),
      makeMat(0x4a4026, { map: TEX.grass })
    );
    bed.position.set(cx, 0.07, cz);
    scene.add(bed);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const stalkCols = [0x9a8a3e, 0xb09a4a, 0x8a7a34, 0xc0aa55];
    for (let gI = 0; gI < 3; gI++) {
      const grp = new THREE.Group();
      grp.position.set(cx, 0, cz);
      const n = 165;
      const im = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.09, 1.3, 0.09),
        makeMat(0xffffff),
        n
      );
      for (let i = 0; i < n; i++) {
        dummy.position.set(
          -W / 2 + Math.random() * W,
          0.62,
          -D / 2 + Math.random() * D
        );
        dummy.rotation.set(
          (Math.random() - 0.5) * 0.16,
          Math.random() * 3,
          (Math.random() - 0.5) * 0.16
        );
        dummy.scale.setScalar(0.8 + Math.random() * 0.5);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        col.setHex(stalkCols[(Math.random() * stalkCols.length) | 0]);
        im.setColorAt(i, col);
      }
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false;
      grp.add(im);
      scene.add(grp);
      wheat.push(grp);
    }
    /* scarecrow */
    const sc = new THREE.Group();
    const poleM = tex(TEX.bark, 0x6e5233);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.3, 5), poleM);
    pole.position.y = 1.65;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.09, 0.09), poleM);
    arm.position.y = 2.55;
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 1, 0.5),
      makeMat(0x7a4a3a, { map: TEX.planks })
    );
    shirt.position.y = 2.15;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 6, 5),
      makeMat(0xc0a860, { map: TEX.hay })
    );
    head.position.y = 3.05;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 7), makeMat(0x4a3a20, { map: TEX.hay }));
    brim.position.y = 3.28;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.5, 6), makeMat(0x4a3a20, { map: TEX.hay }));
    crown.position.y = 3.5;
    sc.add(pole, arm, shirt, head, brim, crown);
    sc.position.set(cx, 0, cz);
    sc.rotation.y = -2.3;
    scene.add(sc);
    addObs(cx, cz, 0.35, 0.35);
  }

  /* ---------- pumpkin patch ---------- */
  {
    const bed = new THREE.Mesh(
      new THREE.CircleGeometry(6.2, 12),
      makeMat(0x33291a, { map: TEX.grass })
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(-42, 0.04, -6);
    scene.add(bed);
    const pM = makeMat(0xc96a1e);
    const pM2 = makeMat(0xb25a18);
    const stemM = makeMat(0x4a6a2a);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 5;
      const x = -42 + Math.cos(a) * r;
      const z = -6 + Math.sin(a) * r * 0.7;
      const s = 0.28 + Math.random() * 0.26;
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(s, 7, 5),
        Math.random() < 0.5 ? pM : pM2
      );
      p.scale.y = 0.72;
      p.position.set(x, s * 0.68, z);
      p.rotation.y = Math.random() * 3;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.18, 4), stemM);
      stem.position.set(x, s * 1.42, z);
      scene.add(p, stem);
    }
  }

  /* ---------- garden rows ---------- */
  {
    const soilM = makeMat(0x33291a, { map: TEX.grass });
    const cropM = makeMat(0x3a7a34);
    const cropM2 = makeMat(0x2c6a2e);
    for (let r = 0; r < 3; r++) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(5, 0.3, 1.3), soilM);
      bed.position.set(-46, 0.15, 15 + r * 2.2);
      scene.add(bed);
      for (let i = 0; i < 7; i++) {
        const cr = new THREE.Mesh(
          new THREE.ConeGeometry(0.15, 0.42, 4),
          Math.random() < 0.5 ? cropM : cropM2
        );
        cr.position.set(-48 + i * 0.72, 0.52, 15 + r * 2.2 + (Math.random() - 0.5) * 0.3);
        scene.add(cr);
      }
    }
  }

  /* ---------- haystacks by the barn ---------- */
  {
    const hayM = makeMat(0xc0a860, { map: TEX.hay });
    for (const [hx, hz, hs] of [
      [43, 21, 1.2],
      [45.5, 25, 1],
      [40, 26.5, 0.9],
    ]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.05 * hs, 1.3 * hs, 1.7 * hs, 7), hayM);
      stack.position.set(hx, 0.85 * hs, hz);
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.25 * hs, 1.1 * hs, 7), hayM);
      top.position.set(hx, 2.05 * hs, hz);
      scene.add(stack, top);
      addObs(hx, hz, 1.15 * hs, 1.15 * hs);
    }
  }

  /* ---------- farm cart ---------- */
  {
    const g = new THREE.Group();
    const woodM = tex(TEX.planks, 0x8a6a42);
    const darkWood = tex(TEX.woodGrain, 0x5d4527);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 1.5), woodM);
    bed.position.y = 0.72;
    g.add(bed);
    for (const sz of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 0.09), woodM);
      side.position.set(0, 1.0, 0.72 * sz);
      g.add(side);
    }
    for (const sx of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.42, 1.5), woodM);
      end.position.set(1.38 * sx, 1.0, 0);
      g.add(end);
    }
    for (const [wx, wz] of [
      [-0.9, -0.86],
      [-0.9, 0.86],
      [0.9, -0.86],
      [0.9, 0.86],
    ]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.1, 8), darkWood);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.44, wz);
      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.16), darkWood);
      hub.position.set(wx, 0.44, wz);
      g.add(wheel, hub);
    }
    for (const hz of [-0.3, 0.3]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.08), darkWood);
      handle.position.set(-2.1, 0.68, hz);
      handle.rotation.z = 0.12;
      g.add(handle);
    }
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), makeMat(0xc9b489, { map: TEX.crate }));
    cargo.position.set(0.5, 1.2, 0.1);
    cargo.rotation.y = 0.4;
    const pump = new THREE.Mesh(new THREE.SphereGeometry(0.34, 7, 5), makeMat(0xc96a1e));
    pump.scale.y = 0.72;
    pump.position.set(-0.55, 1.05, -0.2);
    g.add(cargo, pump);
    g.position.set(24, 0, 14);
    g.rotation.y = 0.5;
    scene.add(g);
    addObs(24, 14, 1.5, 1.1);
  }

  /* ---------- stone walls ---------- */
  {
    const wallM = tex(TEX.stone, 0x8d8a7c);
    const stoneWall = (x: number, z: number, len: number, rotY: number): void => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(len, 0.72, 0.55), wallM);
      body.position.y = 0.36;
      const capM = tex(TEX.stone, 0xa09c8c);
      for (let i = 0; i < Math.round(len / 0.9); i++) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.6), capM);
        cap.position.set(-len / 2 + 0.45 + i * 0.9 + (Math.random() - 0.5) * 0.1, 0.78, 0);
        cap.rotation.y = (Math.random() - 0.5) * 0.3;
        g.add(cap);
      }
      g.add(body);
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      scene.add(g);
      const hw = rotY === 0 ? len / 2 : 0.35;
      const hd = rotY === 0 ? 0.35 : len / 2;
      obstacles.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
    };
    stoneWall(14, -26, 7, 0);
    stoneWall(-22, -12, 8, Math.PI / 2);
    stoneWall(47, 6, 6, 0);
  }

  /* ---------- graveyard with wisps ---------- */
  const wisps: THREE.Sprite[] = [];
  {
    const gM = tex(TEX.stone, 0x9a968a);
    const stones: [number, number, number, boolean][] = [
      [55, 13, 0.08, false],
      [57.5, 15, -0.12, false],
      [60, 13.5, 0.05, false],
      [56, 17.5, -0.06, false],
      [59, 18.5, 0.1, false],
      [61.5, 16, -0.04, true],
      [53.8, 15.6, 0.15, false],
    ];
    for (const [gx, gz, tilt, isCross] of stones) {
      const g = new THREE.Group();
      if (isCross) {
        const v = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.14), gM);
        v.position.y = 0.75;
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.18, 0.14), gM);
        h.position.y = 1.1;
        g.add(v, h);
      } else {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.92, 0.14), gM);
        slab.position.y = 0.46;
        const capB = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.14), gM);
        capB.position.y = 0.95;
        g.add(slab, capB);
      }
      g.position.set(gx, 0, gz);
      g.rotation.z = tilt;
      g.rotation.y = Math.random() * 0.7 - 0.35;
      scene.add(g);
    }
    /* dead tree */
    const dead = new THREE.Group();
    const barkM = tex(TEX.bark, 0x4e4033);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 3.6, 5), barkM);
    trunk.position.y = 1.8;
    dead.add(trunk);
    for (const [ba, bl, by] of [
      [0.6, 1.5, 2.6],
      [2.4, 1.3, 3.0],
      [4.4, 1.7, 2.2],
      [5.4, 1.1, 3.3],
    ]) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, bl, 4), barkM);
      branch.position.set(Math.cos(ba) * bl * 0.35, by, Math.sin(ba) * bl * 0.35);
      branch.rotation.z = Math.cos(ba) * 1.0;
      branch.rotation.x = -Math.sin(ba) * 1.0;
      dead.add(branch);
    }
    dead.position.set(63.5, 0, 19);
    scene.add(dead);
    addObs(63.5, 19, 0.4, 0.4);
    /* wisps */
    for (const [wx2, wy2, wz2] of [
      [56, 1.2, 16],
      [60.5, 1.5, 13.8],
    ]) {
      const mat = new THREE.SpriteMaterial({
        map: TEX.glowRadial,
        color: 0x9fe8b0,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(wx2, wy2, wz2);
      sp.scale.setScalar(1.25);
      sp.userData.baseX = wx2;
      sp.userData.baseY = wy2;
      scene.add(sp);
      wisps.push(sp);
    }
  }

  /* ---------- pond ---------- */
  const pondMat = new THREE.MeshBasicMaterial({
    color: 0x16343c,
    transparent: true,
    opacity: 0.92,
  });
  {
    const pond = new THREE.Mesh(new THREE.CircleGeometry(5.2, 18), pondMat);
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(-54, 0.05, 44);
    scene.add(pond);
    const rockM = tex(TEX.stone, 0x6e7168);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + Math.random() * 0.3;
      const r = 5.1 + Math.random() * 0.6;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.4), rockM);
      st.position.set(-54 + Math.cos(a) * r, 0.14, 44 + Math.sin(a) * r);
      st.rotation.y = Math.random() * 3;
      scene.add(st);
    }
    const reedM = makeMat(0x2c5a2e);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.15 + (i / 9) * Math.PI * 0.9;
      const r = 4.6 + Math.random() * 0.8;
      const reed = new THREE.Mesh(new THREE.ConeGeometry(0.07, 1.1 + Math.random() * 0.5, 4), reedM);
      reed.position.set(-54 + Math.cos(a) * r, 0.6, 44 + Math.sin(a) * r);
      reed.rotation.z = (Math.random() - 0.5) * 0.2;
      scene.add(reed);
    }
    const lilyM = makeMat(0x2c6a30);
    for (const [lx, lz] of [
      [-55.4, 43.2],
      [-52.6, 45.4],
      [-54.8, 46.2],
    ]) {
      const lily = new THREE.Mesh(new THREE.CircleGeometry(0.36, 7), lilyM);
      lily.rotation.x = -Math.PI / 2;
      lily.position.set(lx, 0.08, lz);
      scene.add(lily);
    }
  }

  /* ---------- clothesline ---------- */
  {
    const poleM = tex(TEX.woodGrain, 0x5d4527);
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 5), poleM);
    p1.position.set(12, 1.35, -29);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 5), poleM);
    p2.position.set(17, 1.35, -27);
    scene.add(p1, p2);
    const rope = new THREE.Mesh(new THREE.BoxGeometry(5.45, 0.035, 0.035), makeMat(0xb09a60));
    rope.position.set(14.5, 2.6, -28);
    rope.rotation.y = Math.atan2(2, 5);
    scene.add(rope);
    const shirtCols = [0xd8d0b8, 0xa23a2c, 0x7a8a5a];
    const dirX = 5 / 5.385;
    const dirZ = 2 / 5.385;
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 1.55;
      const shirt = new THREE.Mesh(
        new THREE.PlaneGeometry(0.72, 0.95),
        makeMat(shirtCols[i], { side: THREE.DoubleSide })
      );
      shirt.position.set(14.5 + dirX * off, 2.08, -28 + dirZ * off);
      shirt.rotation.y = Math.atan2(2, 5);
      shirt.rotation.z = 0.08 + i * 0.04;
      scene.add(shirt);
    }
  }

  /* ---------- tavern signpost ---------- */
  {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.8, 0.14), tex(TEX.woodGrain, 0x4e3b24));
    pole.position.y = 1.4;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 0.09), tex(TEX.planks, 0x6e5233));
    board.position.y = 2.35;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.72, 0.87),
      makeBasic(0xffffff, { map: TEX.tavernSign })
    );
    face.position.set(0, 2.35, 0.052);
    const bracket1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.09), tex(TEX.steel, 0x4a4f54));
    bracket1.position.set(-0.7, 2.75, 0);
    const bracket2 = bracket1.clone();
    bracket2.position.x = 0.7;
    const small = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 0.07), tex(TEX.planks, 0x5d4527));
    small.position.set(0.1, 1.45, 0);
    small.rotation.y = 2.6;
    g.add(pole, board, face, bracket1, bracket2, small);
    g.position.set(5, 0, -13);
    g.rotation.y = -0.4;
    scene.add(g);
    addObs(5, -13, 0.25, 0.25);
  }

  /* ---------- torches ---------- */
  const torchMats: THREE.MeshLambertMaterial[] = [];
  {
    const torchAt = (x: number, z: number): void => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.3, 5), tex(TEX.bark, 0x5d4527));
      pole.position.y = 1.15;
      const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.2), makeMat(0x8a6a42, { map: TEX.hay }));
      wrap.position.y = 2.2;
      const headM = makeMat(0xff9a3c, { emissive: 0xff7a1c, emissiveIntensity: 1.6 });
      torchMats.push(headM);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.24), headM);
      head.position.y = 2.42;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.5, 5),
        makeBasic(0xffc26a, {
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        })
      );
      flame.position.y = 2.72;
      const light = new THREE.PointLight(0xff8a2c, 14, 15, 2);
      light.position.y = 2.5;
      torchLights.push(light);
      g.add(pole, wrap, head, flame, light);
      g.position.set(x, 0, z);
      scene.add(g);
      addObs(x, z, 0.2, 0.2);
    };
    torchAt(1, 3);
    torchAt(-13, -8);
    torchAt(51, 11);
  }

  /* ---------- woodpile ---------- */
  {
    const logM = tex(TEX.bark, 0x6e5638);
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 4 - row; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.8, 6), logM);
        log.rotation.z = Math.PI / 2;
        log.position.set(-31, 0.24 + row * 0.42, 30.3 + i * 0.46 + row * 0.23);
        scene.add(log);
      }
    addObs(-31, 31, 0.55, 1.25);
  }

  /* ---------- stumps & fallen logs ---------- */
  {
    const barkM = tex(TEX.bark, 0x6e5638);
    const stump1 = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.52, 0.55, 6), barkM);
    stump1.position.set(-11, 0.27, -27);
    const stump2 = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 0.42, 6), barkM);
    stump2.position.set(30, 0.21, 42);
    const fallen = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 3.4, 6), barkM);
    fallen.rotation.z = Math.PI / 2;
    fallen.rotation.y = 0.7;
    fallen.position.set(17, 0.3, -38);
    const fallen2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 2.8, 6), barkM);
    fallen2.rotation.z = Math.PI / 2;
    fallen2.rotation.y = -0.9;
    fallen2.position.set(-58, 0.26, -14);
    scene.add(stump1, stump2, fallen, fallen2);
    addObs(-11, -27, 0.45, 0.45);
    addObs(30, 42, 0.4, 0.4);
  }

  /* ---------- lights ---------- */
  scene.add(new THREE.AmbientLight(0x2a3d2e, 1.15));
  const moonLight = new THREE.DirectionalLight(0xbfe8c0, 1.9);
  moonLight.position.set(-60, 80, -50);
  scene.add(moonLight);

  return {
    obstacles,
    windmillBlades,
    ship,
    lanternMats,
    shipMats,
    shipGlow,
    wheat,
    auroraMat,
    fogBanks,
    wisps,
    torchMats,
    torchLights,
    pondMat,
    smokeSpots,
    clouds,
    scouts,
    bats,
    fireflies,
    starsTwinkle,
    moonPos,
  };
}
