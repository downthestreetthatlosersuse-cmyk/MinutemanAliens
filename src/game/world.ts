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
  portals: THREE.Vector3[];
  windmillBlades: THREE.Group;
  ship: THREE.Group;
  lanternMats: THREE.MeshLambertMaterial[];
  shipMats: THREE.MeshBasicMaterial[];
  portalMats: THREE.MeshBasicMaterial[];
  vortexTex: THREE.Texture;
  shipGlow: THREE.Mesh;
  portalShards: THREE.Group[];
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
  const portals: THREE.Vector3[] = [];
  const portalShards: THREE.Group[] = [];
  const lanternMats: THREE.MeshLambertMaterial[] = [];
  const shipMats: THREE.MeshBasicMaterial[] = [];
  const portalMats: THREE.MeshBasicMaterial[] = [];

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

  /* ---------- portals ---------- */
  const shardM = tex(TEX.stone, 0x57675a);
  const portalAt = (x: number, z: number): void => {
    const ringMat = makeBasic(0x5dff45, { fog: false });
    portalMats.push(ringMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4, 0.5, 6, 14), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.35, z);
    const scorch = new THREE.Mesh(
      new THREE.CircleGeometry(4.6, 14),
      makeBasic(0x0a170b)
    );
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.set(x, 0.05, z);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(3.6, 16),
      makeBasic(0xffffff, { map: TEX.vortex, fog: false })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, 0.14, z);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.9, 24, 10, 1, true),
      makeBasic(0x58e83c, {
        fog: false,
        transparent: true,
        opacity: 0.07,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.set(x, 12, z);
    scene.add(ring, scorch, disc, pillar);
    const shardGroup = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.random();
      const shard = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 + Math.random() * 0.3, 0), shardM);
      shard.position.set(Math.cos(a) * 2.6, 1 + i * 0.7, Math.sin(a) * 2.6);
      shard.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      shardGroup.add(shard);
    }
    shardGroup.position.set(x, 0, z);
    scene.add(shardGroup);
    portalShards.push(shardGroup);
    portals.push(new THREE.Vector3(x, 0, z));
  };
  portalAt(-64, -48);
  portalAt(66, -32);
  portalAt(-8, 72);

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
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(15, 12, 10),
    makeBasic(0xffffff, { map: TEX.moon, fog: false })
  );
  moon.position.set(-115, 74, -165);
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

  /* ---------- lights ---------- */
  scene.add(new THREE.AmbientLight(0x2a3d2e, 1.15));
  const moonLight = new THREE.DirectionalLight(0xbfe8c0, 1.9);
  moonLight.position.set(-60, 80, -50);
  scene.add(moonLight);

  return {
    obstacles,
    portals,
    windmillBlades,
    ship,
    lanternMats,
    shipMats,
    portalMats,
    vortexTex: TEX.vortex,
    shipGlow,
    portalShards,
  };
}
