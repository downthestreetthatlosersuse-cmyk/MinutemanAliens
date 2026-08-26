import * as THREE from "three";
import { makeMat, makeBasic } from "./psx";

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

/** Build the colonial homestead under siege. Everything is flat-shaded low-poly. */
export function buildWorld(scene: THREE.Scene): WorldRefs {
  const obstacles: AABB[] = [];
  const portals: THREE.Vector3[] = [];
  const lanternMats: THREE.MeshLambertMaterial[] = [];
  const shipMats: THREE.MeshBasicMaterial[] = [];
  const portalMats: THREE.MeshBasicMaterial[] = [];

  scene.background = new THREE.Color(0x08140d);
  scene.fog = new THREE.Fog(0x08140d, 38, 165);

  /* ---------- ground ---------- */
  const geo = new THREE.PlaneGeometry(240, 240, 46, 46);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors: number[] = [];
  const palette = [0x1e3b23, 0x26502c, 0x16291a, 0x20421f];
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, (Math.random() - 0.5) * 0.3);
    const dirt = Math.random() < 0.14;
    c.setHex(dirt ? 0x39321f : palette[(Math.random() * palette.length) | 0]);
    c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.03);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(
    geo,
    makeMat(0xffffff, { vertexColors: true })
  );
  scene.add(ground);

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: number,
    opts: Partial<THREE.MeshLambertMaterialParameters> = {},
    rotY = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), makeMat(color, opts));
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    scene.add(m);
    return m;
  };
  const addObs = (
    x: number,
    z: number,
    hw: number,
    hd: number
  ): void => {
    obstacles.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  };

  /* ---------- houses ---------- */
  const house = (x: number, z: number, s: number, rotY: number): void => {
    const g = new THREE.Group();
    const w = 8 * s;
    const h = 4.6 * s;
    const d = 6 * s;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), makeMat(0x7a6242));
    body.position.y = h / 2;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3 * s, 4),
      makeMat(0x4a3222)
    );
    roof.position.y = h + 1.5 * s;
    roof.rotation.y = Math.PI / 4;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.4 * s, 2.4 * s, 0.15),
      makeMat(0x2e1f12)
    );
    door.position.set(0, 1.2 * s, d / 2 + 0.08);
    const winMat = makeMat(0xffc06a, {
      emissive: 0xff8c2a,
      emissiveIntensity: 0.9,
    });
    lanternMats.push(winMat);
    const win1 = new THREE.Mesh(new THREE.BoxGeometry(1.1 * s, 1.1 * s, 0.12), winMat);
    win1.position.set(-2.2 * s, 2.4 * s, d / 2 + 0.08);
    const win2 = win1.clone();
    win2.position.x = 2.2 * s;
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(1 * s, 2.4 * s, 1 * s),
      makeMat(0x55504a)
    );
    chimney.position.set(2.4 * s, h + 1.6 * s, -1 * s);
    g.add(body, roof, door, win1, win2, chimney);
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
    const body = new THREE.Mesh(new THREE.BoxGeometry(13, 6, 9), makeMat(0x7c2f22));
    body.position.y = 3;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(9.6, 3.6, 4), makeMat(0x3a2a1c));
    roof.position.y = 7.6;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.75);
    const doorM = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.4, 0.2), makeMat(0x471d14));
    doorM.position.set(0, 2.2, 4.55);
    g.add(body, roof, doorM);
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
      makeMat(0x6b5a3c)
    );
    body.position.y = 4.5;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.2, 6), makeMat(0x40301e));
    cap.position.y = 10;
    windmillBlades = new THREE.Group();
    const bladeMat = makeMat(0xd8cfa8);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.4, 0.16), bladeMat);
      blade.position.y = 3.3;
      const holder = new THREE.Group();
      holder.rotation.z = (i * Math.PI) / 2;
      holder.add(blade);
      windmillBlades.add(holder);
    }
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), makeMat(0x2e2417));
    windmillBlades.add(hub);
    windmillBlades.position.set(0, 8.6, 2.3);
    g.add(body, cap, windmillBlades);
    g.position.set(-30, 0, -20);
    scene.add(g);
    addObs(-30, -20, 3.3, 3.3);
  }

  /* ---------- well ---------- */
  {
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.3, 1.1, 8),
      makeMat(0x575c53)
    );
    base.position.set(9, 0.55, 13);
    scene.add(base);
    const postMat = makeMat(0x4a3320);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.18), postMat);
    p1.position.set(8.1, 1.8, 13);
    const p2 = p1.clone();
    p2.position.x = 9.9;
    const wr = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1, 4), makeMat(0x3a2a1c));
    wr.position.set(9, 3.4, 13);
    wr.rotation.y = Math.PI / 4;
    scene.add(p1, p2, wr);
    addObs(9, 13, 1.35, 1.35);
  }

  /* ---------- lantern posts ---------- */
  const lantern = (x: number, z: number): void => {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 2.9, 5),
      makeMat(0x232823)
    );
    pole.position.set(x, 1.45, z);
    const headMat = makeMat(0xffb158, {
      emissive: 0xff8c2a,
      emissiveIntensity: 1.4,
    });
    lanternMats.push(headMat);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.42), headMat);
    head.position.set(x, 3.05, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.4, 4), makeMat(0x232823));
    cap.position.set(x, 3.5, z);
    const light = new THREE.PointLight(0xff9a3c, 26, 24, 2);
    light.position.set(x, 3.1, z);
    scene.add(pole, head, cap, light);
    addObs(x, z, 0.25, 0.25);
  };
  lantern(7, -5);
  lantern(-9, 7);

  /* ---------- fences ---------- */
  const fence = (
    x: number,
    z: number,
    len: number,
    rotY: number
  ): void => {
    const g = new THREE.Group();
    const mat = makeMat(0x5d452a);
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.1), mat);
    rail1.position.y = 0.75;
    const rail2 = rail1.clone();
    rail2.position.y = 0.4;
    g.add(rail1, rail2);
    const nPosts = Math.max(2, Math.round(len / 2.4));
    for (let i = 0; i <= nPosts; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), mat);
      post.position.set(-len / 2 + (i * len) / nPosts, 0.52, 0);
      g.add(post);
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

  /* ---------- crates & barrels ---------- */
  const crate = (x: number, z: number, s = 1, rotY = 0): void => {
    addBox(1.25 * s, 1.25 * s, 1.25 * s, x, 0.62 * s, z, 0x6b4a28, {}, rotY);
    addBox(1.3 * s, 0.16 * s, 1.3 * s, x, 1.3 * s, z, 0x7d5a32, {}, rotY);
    addObs(x, z, 0.75 * s, 0.75 * s);
  };
  crate(-4, -15);
  crate(15, 7, 1, 0.5);
  crate(-20, -7, 0.85);
  crate(28, -10, 1.1, 0.3);
  crate(-33, -3, 0.9, 0.8);
  crate(3, 26, 1);

  const barrel = (x: number, z: number): void => {
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 1, 8),
      makeMat(0x5a3b22)
    );
    b.position.set(x, 0.5, z);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.48, 0.12, 8),
      makeMat(0x8a6a2e)
    );
    band.position.set(x, 0.55, z);
    scene.add(b, band);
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
      new THREE.CylinderGeometry(0.3 * s, 0.45 * s, 2.4 * s, 5),
      makeMat(0x4a3320)
    );
    trunk.position.set(x, 1.2 * s, z);
    const f1 = new THREE.Mesh(
      new THREE.ConeGeometry(2.3 * s, 3.6 * s, 6),
      makeMat(0x16301a)
    );
    f1.position.set(x, 3.6 * s, z);
    const f2 = new THREE.Mesh(
      new THREE.ConeGeometry(1.6 * s, 2.6 * s, 6),
      makeMat(0x1d3b20)
    );
    f2.position.set(x, 5.4 * s, z);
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

  /* ---------- grass tufts & rocks ---------- */
  const tuftMat = makeMat(0x2c5a2e);
  const rockMat = makeMat(0x4c524a);
  for (let i = 0; i < 70; i++) {
    const x = (Math.random() - 0.5) * 190;
    const z = (Math.random() - 0.5) * 190;
    if (Math.abs(x) < 10 && Math.abs(z) < 10) continue;
    if (Math.random() < 0.7) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 4), tuftMat);
      t.position.set(x, 0.35, z);
      scene.add(t);
    } else {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.45), rockMat);
      r.position.set(x, 0.17, z);
      r.rotation.y = Math.random() * 3;
      scene.add(r);
    }
  }

  /* ---------- portals ---------- */
  const portalAt = (x: number, z: number): void => {
    const ringMat = makeBasic(0x5dff45, { fog: false });
    portalMats.push(ringMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4, 0.5, 6, 14), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.35, z);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(3.5, 14),
      makeBasic(0x0f2a10, { fog: false })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, 0.12, z);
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
    scene.add(ring, disc, pillar);
    portals.push(new THREE.Vector3(x, 0, z));
  };
  portalAt(-64, -48);
  portalAt(66, -32);
  portalAt(-8, 72);

  /* ---------- distant hills ---------- */
  const hillMat = makeMat(0x0b1a10);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const r = 132 + Math.random() * 26;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(26 + Math.random() * 22, 16 + Math.random() * 18, 6),
      hillMat
    );
    hill.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    scene.add(hill);
  }

  /* ---------- sky: moon, mothership, stars ---------- */
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(15, 10, 8),
    makeBasic(0xcfe8ae, { fog: false })
  );
  moon.position.set(-115, 74, -165);
  scene.add(moon);

  const ship = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.CylinderGeometry(13, 19, 4.5, 8),
    makeBasic(0x131c16, { fog: false })
  );
  const dome = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 9, 3, 8),
    makeBasic(0x1a2620, { fog: false })
  );
  dome.position.y = 3.4;
  ship.add(hull, dome);
  for (let i = 0; i < 8; i++) {
    const lm = makeBasic(0xff4a2a, { fog: false });
    shipMats.push(lm);
    const l = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.1), lm);
    const a = (i / 8) * Math.PI * 2;
    l.position.set(Math.cos(a) * 15.6, -0.5, Math.sin(a) * 15.6);
    ship.add(l);
  }
  ship.position.set(52, 62, -130);
  scene.add(ship);

  const starPos: number[] = [];
  for (let i = 0; i < 240; i++) {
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
  starGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(starPos, 3)
  );
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      color: 0x9fd8b0,
      size: 1.6,
      sizeAttenuation: false,
      fog: false,
    })
  );
  scene.add(stars);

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
  };
}
