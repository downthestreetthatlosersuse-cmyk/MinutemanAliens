import * as THREE from "three";
import { makeMat } from "./psx";
import { collideCircle, type AABB } from "./world";
import { TEX } from "./textures";

export type EnemyKind = "ravager" | "spitter" | "goliath";

export interface EnemyApi {
  playerPos: THREE.Vector3;
  time: number;
  obstacles: AABB[];
  damagePlayer: (dmg: number) => void;
  spit: (from: THREE.Vector3, dir: THREE.Vector3) => void;
  screenShake: (a: number) => void;
  landed: (pos: THREE.Vector3, heavy: boolean) => void;
  sfxCue: (cue: "warn" | "roar") => void;
}

const tmpV = new THREE.Vector3();

export class Enemy {
  kind: EnemyKind;
  group: THREE.Group;
  hitMeshes: THREE.Mesh[] = [];
  private flashMats: THREE.MeshLambertMaterial[] = [];
  private glowMats: THREE.MeshLambertMaterial[] = [];
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  score: number;
  private attackRange: number;
  private attackDelay: number;
  private ranged: boolean;
  private phase = Math.random() * 10;
  private strafeDir = Math.random() < 0.5 ? 1 : -1;
  private strafeT = 0;
  private atkT = Math.random() * 0.5;
  private flash = 0;
  private lunge = 0;
  private baseY = 0;
  private moveAmt = 0;
  spawned = false;
  dead = false;
  /** beam-drop entry: falls from the saucer until grounded */
  private airdrop = true;
  private fallV = 0;
  private landSquash = 0;
  /** death top-over */
  dying = false;
  gone = false;
  private deathT = 0;
  /** spitter telegraph */
  private tellT = 0;
  private told = false;
  /** goliath charge */
  private chargeState = 0; // 0 none, 1 windup, 2 dashing
  private chargeT = 0;
  private chargeCd = 4 + Math.random() * 3;
  private chargeDir = new THREE.Vector3();
  /** floating vitals bar */
  private bar: THREE.Sprite;
  private barMat: THREE.SpriteMaterial;
  private barW = 1.6;

  /* animation refs */
  private legsL: THREE.Group[] = [];
  private legsR: THREE.Group[] = [];
  private sacMesh: THREE.Mesh | null = null;
  private jawL: THREE.Mesh | null = null;
  private jawR: THREE.Mesh | null = null;
  private armL: THREE.Group | null = null;
  private armR: THREE.Group | null = null;

  constructor(kind: EnemyKind, pos: THREE.Vector3, wave: number) {
    this.kind = kind;
    this.group = new THREE.Group();
    this.group.position.copy(pos);

    const hpMul = 1 + (wave - 1) * 0.16;
    const dmgMul = 1 + (wave - 1) * 0.08;

    if (kind === "ravager") {
      this.radius = 0.75;
      this.hp = this.maxHp = 48 * hpMul;
      this.speed = 7.3 + Math.min(3.2, (wave - 1) * 0.24);
      this.dmg = 10 * dmgMul;
      this.score = 100;
      this.attackRange = 1.9;
      this.attackDelay = 0.7;
      this.ranged = false;
      this.baseY = 0.55;
      this.buildRavager();
    } else if (kind === "spitter") {
      this.radius = 0.85;
      this.hp = this.maxHp = 84 * hpMul;
      this.speed = 5.2 + Math.min(2.4, (wave - 1) * 0.18);
      this.dmg = 11 * dmgMul;
      this.score = 150;
      this.attackRange = 40;
      this.attackDelay = 1.75;
      this.ranged = true;
      this.baseY = 1.05;
      this.buildSpitter();
    } else {
      this.radius = 1.5;
      this.hp = this.maxHp = 300 * hpMul;
      this.speed = 3.5 + Math.min(1.7, (wave - 1) * 0.14);
      this.dmg = 26 * dmgMul;
      this.score = 300;
      this.attackRange = 3.1;
      this.attackDelay = 1.35;
      this.ranged = false;
      this.baseY = 0;
      this.buildGoliath();
    }
    /* emerge just under the saucer hatch, inside the tractor beam */
    this.group.position.y = 6.4 + Math.random() * 1.4;
    this.group.scale.setScalar(1);

    /* floating vitals bar */
    this.barW = kind === "goliath" ? 2.6 : kind === "spitter" ? 1.7 : 1.4;
    this.barMat = new THREE.SpriteMaterial({
      map: TEX.hpBar,
      color: 0x7dff3f,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.bar = new THREE.Sprite(this.barMat);
    this.bar.scale.set(0, 0.24, 1);
    this.bar.position.y =
      (kind === "goliath" ? 4.3 : kind === "spitter" ? 2.1 : 1.2);
    this.bar.visible = false;
    this.group.add(this.bar);
  }

  beginDeath(): void {
    if (this.dying) return;
    this.dying = true;
    this.dead = true;
    this.bar.visible = false;
  }

  /** Skip the beam drop — appear already grounded (title decor). */
  placeOnGround(): void {
    this.airdrop = false;
    this.spawned = true;
    this.group.position.y = 0;
    this.group.scale.setScalar(1);
  }

  private mat(
    hex: number,
    map?: THREE.Texture,
    flashable = true
  ): THREE.MeshLambertMaterial {
    const m = makeMat(hex, map ? { map } : {});
    m.emissive = new THREE.Color(0xffffff);
    m.emissiveIntensity = 0;
    if (flashable) this.flashMats.push(m);
    return m;
  }
  private glow(hex: number): THREE.MeshLambertMaterial {
    const m = makeMat(hex);
    m.emissive = new THREE.Color(hex);
    m.emissiveIntensity = 1.1;
    this.glowMats.push(m);
    return m;
  }
  private add(mesh: THREE.Mesh, hit = true, head = false): void {
    this.group.add(mesh);
    if (hit) {
      mesh.userData.enemy = this;
      if (head) mesh.userData.head = true;
      this.hitMeshes.push(mesh);
    }
  }

  /* ============ RAVAGER — skittering ripper hound ============ */
  private buildRavager(): void {
    const bodyM = this.mat(0x57b03a, TEX.chitin);
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), bodyM);
    body.scale.set(1, 0.85, 1.35);
    this.add(body);

    /* armored back plates + spines */
    const plateM = this.mat(0x3e7d2c, TEX.hidePlate);
    for (let i = 0; i < 3; i++) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.62 - i * 0.12, 0.12, 0.4), plateM);
      plate.position.set(0, 0.42 - i * 0.04, 0.1 - i * 0.32);
      plate.rotation.x = -0.25;
      this.add(plate, false);
    }
    const spineM = this.mat(0xcfe8a0);
    for (let i = 0; i < 3; i++) {
      const spine = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 4), spineM);
      spine.position.set(0, 0.5, -0.05 - i * 0.3);
      spine.rotation.x = -0.5;
      this.add(spine, false);
    }
    /* tail spike */
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55, 5), this.mat(0x2c6a1e, TEX.chitin));
    tail.position.set(0, 0.12, -0.85);
    tail.rotation.x = -Math.PI / 2 + 0.4;
    this.add(tail, false);

    /* head with jaws + eye cluster */
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.45), bodyM);
    head.position.set(0, 0.1, 0.62);
    this.add(head, true, true);
    const jawM = this.mat(0x24531a, TEX.chitin);
    const jawGeo = new THREE.ConeGeometry(0.08, 0.4, 4);
    const jl = new THREE.Mesh(jawGeo, jawM);
    jl.position.set(0.16, -0.05, 0.78);
    jl.rotation.x = Math.PI / 2 - 0.5;
    const jr = new THREE.Mesh(jawGeo, jawM);
    jr.position.set(-0.16, -0.05, 0.78);
    jr.rotation.x = Math.PI / 2 - 0.5;
    this.jawL = jl;
    this.jawR = jr;
    this.add(jl, false);
    this.add(jr, false);
    const eyeM = this.glow(0xff3524);
    for (const [ex, ey, es] of [
      [-0.16, 0.22, 0.09],
      [0.16, 0.22, 0.09],
      [-0.24, 0.1, 0.05],
      [0.24, 0.1, 0.05],
    ]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(es, 5, 4), eyeM);
      eye.position.set(ex, ey, 0.82);
      this.add(eye, false);
    }

    /* six articulated legs */
    const legM = this.mat(0x2c6a1e, TEX.chitin, false);
    const clawM = this.mat(0xcfe8a0, undefined, false);
    for (let side = 0; side < 2; side++) {
      const s = side === 0 ? 1 : -1;
      for (let i = 0; i < 3; i++) {
        const pivot = new THREE.Group();
        pivot.position.set(0.32 * s, 0.1, 0.35 - i * 0.38);
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.5, 4), legM);
        upper.position.set(0.18 * s, -0.12, 0);
        upper.rotation.z = -0.9 * s;
        const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.5, 4), legM);
        lower.position.set(0.42 * s, -0.42, 0);
        lower.rotation.z = 0.35 * s;
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 4), clawM);
        claw.position.set(0.44 * s, -0.7, 0.05);
        claw.rotation.x = 0.5;
        pivot.add(upper, lower, claw);
        this.group.add(pivot);
        (side === 0 ? this.legsL : this.legsR).push(pivot);
      }
    }
    /* scythe claws */
    const scytheM = this.mat(0xd8f0b0, undefined, false);
    for (const s of [-1, 1]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.42, 4), scytheM);
      claw.position.set(0.3 * s, -0.08, 0.62);
      claw.rotation.x = Math.PI / 2 - 0.35;
      claw.rotation.z = 0.4 * s;
      this.add(claw, false);
    }
  }

  /* ============ SPITTER — bloated acid mortar ============ */
  private buildSpitter(): void {
    const bodyM = this.mat(0x2f9e74, TEX.chitin);
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), bodyM);
    abdomen.scale.set(1, 1.25, 1);
    this.add(abdomen);

    /* pulsing acid sac */
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.44, 7, 5), this.glow(0x6effc0));
    sac.position.y = 0.85;
    this.sacMesh = sac;
    this.add(sac, false);
    const sacRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.07, 5, 8),
      this.mat(0x1f6e52, TEX.chitin, false)
    );
    sacRing.position.y = 0.85;
    sacRing.rotation.x = Math.PI / 2;
    this.add(sacRing, false);

    /* hunched thorax + head */
    const thorax = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), bodyM);
    thorax.position.set(0, 0.1, 0.5);
    thorax.rotation.x = 0.4;
    this.add(thorax);
    const headM = this.mat(0x27875f, TEX.chitin);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.4), headM);
    head.position.set(0, 0.32, 0.85);
    this.add(head, true, true);
    const eyeM = this.glow(0xff3524);
    for (let i = -1; i <= 1; i++) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(i === 0 ? 0.09 : 0.06, 5, 4), eyeM);
      eye.position.set(0.14 * i, 0.42, 1.04);
      this.add(eye, false);
    }
    /* dripping maw with teeth */
    const maw = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 6), makeMat(0x0c1f14));
    maw.position.set(0, 0.16, 1.06);
    maw.rotation.x = Math.PI / 2 + 0.3;
    this.add(maw, false);
    const toothM = this.mat(0xd8f0b0, undefined, false);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 4), toothM);
      tooth.position.set(Math.cos(a) * 0.13, 0.1, 1.08 + Math.sin(a) * 0.06);
      tooth.rotation.x = Math.PI;
      this.add(tooth, false);
    }
    /* back ridge */
    const ridgeM = this.mat(0x1f6e52, TEX.hidePlate, false);
    for (let i = 0; i < 3; i++) {
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 4), ridgeM);
      ridge.position.set(0, 0.35 + i * 0.1, 0.2 - i * 0.28);
      ridge.rotation.x = -0.4;
      this.add(ridge, false);
    }
    /* four stub legs + skirt */
    const legM = this.mat(0x1f6e52, TEX.chitin, false);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.7, 5), legM);
      leg.position.set(Math.cos(a) * 0.5, -0.72, Math.sin(a) * 0.5);
      this.add(leg, false);
    }
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.7, 7), this.mat(0x1f6e52, TEX.chitin, false));
    skirt.position.y = -0.85;
    skirt.rotation.x = Math.PI;
    this.add(skirt, false);
  }

  /* ============ GOLIATH — plated siege brute ============ */
  private buildGoliath(): void {
    const bodyM = this.mat(0x3c7a33, TEX.chitin);
    const plateM = this.mat(0x4a5a40, TEX.hidePlate);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.3, 1.3), bodyM);
    body.position.y = 1.9;
    this.add(body);

    /* chest plate + glowing core */
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 0.3), plateM);
    plate.position.set(0, 1.9, 0.62);
    this.add(plate, false);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.12), this.glow(0x6eff5a));
    core.position.set(0, 1.95, 0.8);
    this.add(core, false);
    const coreRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.06, 4, 8),
      this.mat(0x2c3a28, TEX.hidePlate, false)
    );
    coreRim.position.set(0, 1.95, 0.82);
    this.add(coreRim, false);

    /* belly slab */
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 0.5), this.mat(0x57634e, TEX.stone, false));
    belly.position.set(0, 0.95, 0.42);
    this.add(belly, false);

    /* head: brow, horns, eye slit */
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.75), this.mat(0x356b2d, TEX.chitin));
    head.position.y = 3.35;
    this.add(head, true, true);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.2, 0.3), plateM);
    brow.position.set(0, 3.62, 0.3);
    this.add(brow, false);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.1), this.glow(0xff3524));
    eyes.position.set(0, 3.38, 0.4);
    this.add(eyes, false);
    const hornM = this.mat(0xcfe8a0, undefined, false);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.6, 5), hornM);
      horn.position.set(0.52 * s, 3.75, 0.1);
      horn.rotation.z = -0.6 * s;
      this.add(horn, false);
    }
    /* jaw tusks */
    for (const s of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 4), hornM);
      tusk.position.set(0.32 * s, 3.0, 0.42);
      tusk.rotation.x = -0.3;
      this.add(tusk, false);
    }

    /* shoulders + arms + fists */
    for (const s of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.52, 6, 5), plateM);
      pad.scale.set(1, 0.75, 1);
      pad.position.set(1.25 * s, 2.95, 0);
      this.add(pad, false);
      for (let i = 0; i < 3; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 4), hornM);
        spike.position.set((1.25 + (i - 1) * 0.22) * s, 3.35, (i - 1) * 0.18);
        this.add(spike, false);
      }
      const armG = new THREE.Group();
      armG.position.set(1.3 * s, 2.75, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 1.2, 6), bodyM);
      upper.position.y = -0.6;
      const fore = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.0, 0.42), this.mat(0x2c5a26, TEX.chitin, false));
      fore.position.set(0, -1.45, 0.18);
      fore.rotation.x = 0.35;
      const fist = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.6), plateM);
      fist.position.set(0, -2.05, 0.42);
      armG.add(upper, fore, fist);
      for (let i = 0; i < 3; i++) {
        const knuckle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), hornM);
        knuckle.position.set((i - 1) * 0.16, -2.1, 0.78);
        knuckle.rotation.x = Math.PI / 2;
        armG.add(knuckle);
      }
      this.group.add(armG);
      if (s === 1) this.armR = armG;
      else this.armL = armG;
    }

    /* legs + feet + knee plates */
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.25, 0.65), this.mat(0x28512a, TEX.chitin, false));
      leg.position.set(0.55 * s, 0.62, 0);
      this.add(leg, false);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.3, 1.0), plateM);
      foot.position.set(0.55 * s, 0.15, 0.18);
      this.add(foot, false);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.2), plateM);
      knee.position.set(0.55 * s, 1.0, 0.42);
      this.add(knee, false);
    }
    /* back exhaust vents */
    for (const s of [-1, 1]) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.7, 0.3), plateM);
      vent.position.set(0.45 * s, 2.6, -0.75);
      this.add(vent, false);
      const ventGlow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.06), this.glow(0xff7a2a));
      ventGlow.position.set(0.45 * s, 2.6, -0.92);
      this.add(ventGlow, false);
    }
  }

  takeDamage(d: number): void {
    this.hp -= d;
    this.flash = 1;
  }

  update(dt: number, api: EnemyApi): void {
    /* beam drop: free-fall from the saucer, then thud onto the green */
    if (this.airdrop) {
      this.fallV = Math.min(30, this.fallV + 42 * dt);
      this.group.position.y -= this.fallV * dt;
      this.group.rotation.y += dt * 5;
      if (this.group.position.y <= 0) {
        this.group.position.y = 0;
        this.airdrop = false;
        this.spawned = true;
        this.landSquash = 1;
        api.landed(this.group.position, this.kind === "goliath");
      }
      return;
    }

    /* death: flash out and topple over */
    if (this.dying) {
      this.deathT += dt / 0.42;
      const s = Math.max(0.02, 1 - this.deathT * this.deathT);
      this.group.scale.setScalar(s);
      this.group.rotation.x = this.deathT * 1.25;
      this.group.position.y = -this.deathT * 0.45;
      for (const m of this.flashMats)
        m.emissiveIntensity = (1 - this.deathT) * 1.1;
      if (this.deathT >= 1) this.gone = true;
      return;
    }

    const p = this.group.position;
    const dx = api.playerPos.x - p.x;
    const dz = api.playerPos.z - p.z;
    const dist = Math.hypot(dx, dz);
    const nx = dist > 0.001 ? dx / dist : 0;
    const nz = dist > 0.001 ? dz / dist : 1;

    let mx = 0;
    let mz = 0;
    if (this.ranged) {
      /* spit telegraph: brace, swell the sac, then loose */
      if (
        !this.told &&
        this.spawned &&
        this.atkT <= 0 &&
        dist < this.attackRange &&
        dist > 2
      ) {
        this.told = true;
        this.tellT = 0.36;
        api.sfxCue("warn");
      }
      if (this.told) {
        this.tellT -= dt;
      } else {
        this.strafeT += dt;
        if (this.strafeT > 1.7) {
          this.strafeT = 0;
          this.strafeDir *= -1;
        }
        if (dist < 9) {
          mx = -nx;
          mz = -nz;
        } else if (dist > 19) {
          mx = nx;
          mz = nz;
        } else {
          mx = -nz * this.strafeDir;
          mz = nx * this.strafeDir;
        }
      }
    } else if (this.kind === "goliath") {
      /* siege charge: roar + crouch, then dash */
      this.chargeCd -= dt;
      if (
        this.chargeState === 0 &&
        this.spawned &&
        this.chargeCd <= 0 &&
        dist > 6 &&
        dist < 27
      ) {
        this.chargeState = 1;
        this.chargeT = 0.55;
        api.sfxCue("roar");
      }
      if (this.chargeState === 1) {
        this.chargeT -= dt; /* rooted while winding up */
      } else if (this.chargeState === 2) {
        this.chargeT -= dt;
        mx = this.chargeDir.x * 4.3;
        mz = this.chargeDir.z * 4.3;
      } else if (dist > this.attackRange * 0.8) {
        mx = nx;
        mz = nz;
      }
    } else if (dist > this.attackRange * 0.8) {
      mx = nx;
      mz = nz;
    }

    const wob = 0.85 + 0.15 * Math.sin(api.time * 3 + this.phase);
    /* wounded ravagers frenzy; goliaths stomp harder when hurt */
    const hurt = this.hp / this.maxHp;
    const enr =
      this.kind === "ravager" && hurt < 0.35
        ? 1.35
        : this.kind === "goliath" && hurt < 0.4
          ? 1.18
          : 1;
    p.x += mx * this.speed * wob * enr * dt;
    p.z += mz * this.speed * wob * enr * dt;
    const resolved = collideCircle(p.x, p.z, this.radius, api.obstacles);
    p.x = THREE.MathUtils.clamp(resolved.x, -94, 94);
    p.z = THREE.MathUtils.clamp(resolved.z, -94, 94);
    this.moveAmt = Math.hypot(mx, mz);

    if (dist > 0.5) this.group.rotation.y = Math.atan2(dx, dz);

    /* attacks */
    this.atkT -= dt;
    if (this.ranged) {
      if (this.told && this.tellT <= 0) {
        this.told = false;
        this.atkT = this.attackDelay;
        tmpV.copy(p);
        tmpV.y += 1.2;
        const dir = new THREE.Vector3(dx, 0, dz).normalize();
        api.spit(tmpV, dir);
      }
    } else if (this.kind === "goliath") {
      if (this.chargeState === 1 && this.chargeT <= 0) {
        this.chargeState = 2;
        this.chargeT = 0.62;
        this.chargeDir.set(nx, 0, nz);
        this.lunge = 0.6;
      } else if (this.chargeState === 2) {
        if (dist < this.radius + 1.05) {
          api.damagePlayer(this.dmg * 1.15);
          api.screenShake(0.85);
          this.chargeState = 0;
          this.chargeCd = 5.2;
          this.lunge = 1;
          this.atkT = this.attackDelay;
        } else if (this.chargeT <= 0) {
          this.chargeState = 0;
          this.chargeCd = 4 + Math.random() * 2;
        }
      } else if (this.spawned && this.atkT <= 0 && dist < this.attackRange) {
        this.atkT = this.attackDelay;
        this.lunge = 1;
        api.damagePlayer(this.dmg);
        api.screenShake(0.6);
      }
    } else if (this.spawned && this.atkT <= 0 && dist < this.attackRange) {
      this.atkT = this.attackDelay;
      this.lunge = 1;
      api.damagePlayer(this.dmg);
    }

    /* animation */
    this.phase += dt * this.speed;
    this.lunge = Math.max(0, this.lunge - dt * 4);
    this.landSquash = Math.max(0, this.landSquash - dt * 4.5);
    const lungeScale = 1 + this.lunge * 0.22 + this.landSquash * 0.3;
    const crouch =
      this.kind === "goliath" && this.chargeState === 1
        ? (1 - this.chargeT / 0.55) * 0.16
        : 0;
    this.group.scale.set(
      lungeScale,
      Math.max(0.35, 1 - this.lunge * 0.12 - this.landSquash * 0.32 - crouch),
      lungeScale
    );

    if (this.kind === "ravager") {
      p.y = this.baseY + Math.abs(Math.sin(this.phase * 2.2)) * 0.16;
      /* frenzy glow when wounded */
      const frenz = this.hp < this.maxHp * 0.35;
      for (const m of this.glowMats)
        m.emissiveIntensity = frenz
          ? 1.8 + Math.sin(api.time * 14) * 0.6
          : m.emissiveIntensity;
      this.group.rotation.x = Math.min(0.5, this.speed * 0.03) * (this.moveAmt > 0 ? 1 : 0.3);
      const sw = this.moveAmt > 0 ? 1 : 0.25;
      for (let i = 0; i < this.legsL.length; i++) {
        this.legsL[i].rotation.x = Math.sin(this.phase * 4 + i * 2.1) * 0.55 * sw;
        this.legsR[i].rotation.x = Math.sin(this.phase * 4 + i * 2.1 + Math.PI) * 0.55 * sw;
      }
      const jaw = 0.2 + this.lunge * 0.9 + (this.atkT < 0.3 ? 0.5 : 0);
      if (this.jawL) this.jawL.rotation.z = jaw;
      if (this.jawR) this.jawR.rotation.z = -jaw;
    } else if (this.kind === "spitter") {
      const charge = this.told ? 1 - Math.max(0, this.tellT) / 0.36 : 0;
      p.y = this.baseY + Math.sin(api.time * 2.2 + this.phase) * 0.28;
      this.group.rotation.z = Math.sin(api.time * 1.7 + this.phase) * 0.1;
      this.group.rotation.x = -charge * 0.38;
      for (const m of this.glowMats)
        m.emissiveIntensity =
          0.8 + Math.sin(api.time * 5 + this.phase) * 0.35 + charge * 2.4;
      if (this.sacMesh) {
        const pulse =
          1 + Math.sin(api.time * 5 + this.phase) * 0.14 + charge * 0.85;
        this.sacMesh.scale.setScalar(pulse);
      }
    } else {
      const dash = this.chargeState === 2 ? 1 : 0;
      p.y = Math.abs(Math.sin(this.phase * 1.3)) * 0.14 * (1 - dash);
      this.group.rotation.z =
        Math.sin(this.phase * 1.3) * 0.05 + (this.chargeState === 1 ? 0.1 : 0);
      this.group.rotation.x = dash * 0.24;
      const sw = this.moveAmt > 0 ? 1 : 0.3;
      if (this.armL) this.armL.rotation.x = Math.sin(this.phase * 1.6) * 0.3 * sw - this.lunge * 0.9;
      if (this.armR) this.armR.rotation.x = Math.sin(this.phase * 1.6 + Math.PI) * 0.3 * sw - this.lunge * 0.9;
      for (const m of this.glowMats)
        m.emissiveIntensity = 0.9 + Math.sin(api.time * 4 + this.phase) * 0.3;
    }

    /* floating vitals bar */
    const ratio = Math.max(0, this.hp / this.maxHp);
    if (ratio < 0.995 && !this.dying) {
      this.bar.visible = true;
      this.bar.scale.set(Math.max(0.05, this.barW * ratio), 0.24, 1);
      this.barMat.color.setHex(
        ratio > 0.5 ? 0x7dff3f : ratio > 0.25 ? 0xffd24a : 0xff4a3a
      );
    } else this.bar.visible = false;

    /* hit flash decay */
    this.flash = Math.max(0, this.flash - dt * 6);
    for (const m of this.flashMats) m.emissiveIntensity = this.flash * 1.4;
  }
}

export function makeEnemy(
  kind: EnemyKind,
  pos: THREE.Vector3,
  wave: number
): Enemy {
  return new Enemy(kind, pos, wave);
}
