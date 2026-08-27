import * as THREE from "three";
import { makeMat, makeBasic } from "./psx";
import { TEX } from "./textures";
import { hitsObstacle, type AABB } from "./world";
import type { EnemyKind } from "./enemies";

export interface SaucerApi {
  time: number;
  playerPos: THREE.Vector3;
  obstacles: AABB[];
  wave: number;
  /** Returns the kind of alien the game wants dropped right now, or null. */
  wantKind: () => EnemyKind | null;
  /** Actually create the alien at (x, z). */
  deploy: (kind: EnemyKind, x: number, z: number) => void;
}

type SaucerState = "cruise" | "descend" | "drop" | "ascend";

const CRUISE_ALT = 21;
const DROP_ALT = 9.5;
const BOUNDS = 70;

const tmpV = new THREE.Vector3();

/** Troop-carrier saucer: patrols the colony, hovers, and beams aliens down. */
export class DropSaucer {
  group = new THREE.Group();
  beamOn = false;
  moving = true;

  private state: SaucerState = "cruise";
  private target = new THREE.Vector3(30, 0, -20);
  private alt = CRUISE_ALT;
  private yawA = 0;
  private bank = 0;
  private dropT = 0;
  private batch = 0;
  private beamFlicker = 0;
  private holdT = 0;

  private legs: THREE.Group[] = [];
  private beacons: THREE.MeshBasicMaterial[] = [];
  private iris: THREE.Mesh;
  private hatchGlow: THREE.MeshBasicMaterial;
  private beam: THREE.Mesh;
  private beamCore: THREE.Mesh;
  private beamMat: THREE.MeshBasicMaterial;
  private beamCoreMat: THREE.MeshBasicMaterial;
  private groundGlow: THREE.Mesh;
  private engineGlow: THREE.Mesh;
  private engineMat: THREE.MeshBasicMaterial;
  private tipMat: THREE.MeshBasicMaterial;
  private consoleMats: THREE.MeshBasicMaterial[] = [];

  constructor(scene: THREE.Scene) {
    const hullTop = new THREE.Mesh(
      new THREE.CylinderGeometry(6.8, 10.2, 2.3, 12),
      makeMat(0xa8b8a8, { map: TEX.shipHull })
    );
    hullTop.position.y = 0.6;
    const hullBot = new THREE.Mesh(
      new THREE.CylinderGeometry(10.2, 4.2, 2.0, 12),
      makeMat(0x78877a, { map: TEX.shipHull })
    );
    hullBot.position.y = -1.5;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(10.1, 0.5, 6, 14),
      makeMat(0x565c62, { map: TEX.steel })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.45;
    this.group.add(hullTop, hullBot, rim);

    /* dome with pilot */
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2),
      makeBasic(0x9fd8b0, { transparent: true, opacity: 0.4, fog: false })
    );
    dome.position.y = 1.7;
    const domeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 3.8, 0.5, 10),
      makeMat(0x565c62, { map: TEX.steel })
    );
    domeBase.position.y = 1.75;
    const pilot = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 7, 6),
      makeMat(0x274227)
    );
    pilot.position.set(0, 2.9, 0.4);
    pilot.scale.y = 1.25;
    const pilotBody = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.7), makeMat(0x1e331e));
    pilotBody.position.set(0, 2.15, 0.45);
    this.group.add(dome, domeBase, pilot, pilotBody);
    for (const cx of [-0.8, 0, 0.8]) {
      const cm = makeBasic(0x6fe23c, { fog: false });
      this.consoleMats.push(cm);
      const console = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.3), cm);
      console.position.set(cx, 2.05, 1.55);
      this.group.add(console);
    }

    /* rim beacons */
    for (let i = 0; i < 10; i++) {
      const m = makeBasic(0xff4a2a, { fog: false });
      this.beacons.push(m);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.7), m);
      const a = (i / 10) * Math.PI * 2;
      b.position.set(Math.cos(a) * 10.1, -0.45, Math.sin(a) * 10.1);
      this.group.add(b);
    }

    /* hatch + iris */
    const hatch = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 12),
      makeBasic(0x0a120c)
    );
    hatch.rotation.x = Math.PI / 2;
    hatch.position.y = -2.48;
    this.hatchGlow = makeBasic(0x123a1c, { fog: false });
    const iris = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.28, 5, 12),
      this.hatchGlow
    );
    this.iris = iris;
    iris.rotation.x = Math.PI / 2;
    iris.position.y = -2.44;
    this.group.add(hatch, iris);

    /* engine glow + tractor beam */
    this.engineMat = makeBasic(0x8affd0, {
      map: TEX.glowRadial,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.engineGlow = new THREE.Mesh(new THREE.CircleGeometry(3.6, 14), this.engineMat);
    this.engineGlow.rotation.x = Math.PI / 2;
    this.engineGlow.position.y = -2.55;
    this.group.add(this.engineGlow);

    this.beamMat = makeBasic(0x8affd0, {
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      side: THREE.DoubleSide,
    });
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 4.8, 1, 12, 1, true),
      this.beamMat
    );
    this.beamCoreMat = makeBasic(0xc8ffe4, {
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      side: THREE.DoubleSide,
    });
    this.beamCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 2.2, 1, 10, 1, true),
      this.beamCoreMat
    );
    this.beam.visible = false;
    this.beamCore.visible = false;
    this.group.add(this.beam, this.beamCore);

    const groundMat = makeBasic(0x8affd0, {
      map: TEX.glowRadial,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.groundGlow = new THREE.Mesh(new THREE.CircleGeometry(6, 16), groundMat);
    this.groundGlow.rotation.x = -Math.PI / 2;
    this.groundGlow.visible = false;
    this.group.add(this.groundGlow);

    /* landing legs */
    const legMat = makeMat(0x565c62, { map: TEX.steel });
    const padMat = makeMat(0x3c423c);
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      const a = (i / 3) * Math.PI * 2 + 0.5;
      pivot.position.set(Math.cos(a) * 7.4, -1.6, Math.sin(a) * 7.4);
      pivot.rotation.y = -a;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 4.4, 6), legMat);
      leg.position.y = -2.1;
      leg.rotation.x = 0.22;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1, 0.3, 6), padMat);
      foot.position.set(0, -4.25, 0.95);
      pivot.add(leg, foot);
      pivot.rotation.z = 1.25; /* stowed */
      this.legs.push(pivot);
      this.group.add(pivot);
    }

    /* antenna */
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 1.7, 4),
      makeMat(0x8f9c8f)
    );
    mast.position.set(2.2, 4.6, -1.4);
    mast.rotation.z = 0.18;
    this.tipMat = makeBasic(0xff4a2a, { fog: false });
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), this.tipMat);
    tip.position.set(2.36, 5.5, -1.4);
    this.group.add(mast, tip);

    this.group.position.set(30, CRUISE_ALT, -20);
    scene.add(this.group);
  }

  private pickWaypoint(api: SaucerApi): void {
    for (let tries = 0; tries < 10; tries++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 18 + Math.random() * 26;
      const x = THREE.MathUtils.clamp(
        this.group.position.x + Math.cos(ang) * rad,
        -BOUNDS,
        BOUNDS
      );
      const z = THREE.MathUtils.clamp(
        this.group.position.z + Math.sin(ang) * rad,
        -BOUNDS,
        BOUNDS
      );
      if (hitsObstacle(x, z, api.obstacles, 4)) continue;
      tmpV.set(x - api.playerPos.x, 0, z - api.playerPos.z);
      if (tmpV.length() < 15 && tries < 9) continue;
      this.target.set(x, 0, z);
      return;
    }
    this.target.set(0, 0, 0);
  }

  update(dt: number, api: SaucerApi): void {
    const p = this.group.position;
    const t = api.time;

    /* state machine */
    if (this.state === "cruise") {
      this.moving = true;
      const dx = this.target.x - p.x;
      const dz = this.target.z - p.z;
      const dist = Math.hypot(dx, dz);
      const wantAlt = CRUISE_ALT + Math.sin(t * 0.6) * 1.2;
      this.alt += (wantAlt - this.alt) * Math.min(1, dt * 1.4);
      if (dist < 2.5) {
        if (api.wantKind() !== null) {
          this.state = "descend";
        } else {
          this.pickWaypoint(api);
        }
      } else {
        const sp = 15;
        p.x += (dx / dist) * sp * dt;
        p.z += (dz / dist) * sp * dt;
        const desired = Math.atan2(dx, dz);
        let dy = desired - this.yawA;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        this.yawA += dy * Math.min(1, dt * 2.4);
        this.bank += (THREE.MathUtils.clamp(dy * 1.6, -0.4, 0.4) - this.bank) * Math.min(1, dt * 3);
      }
    } else if (this.state === "descend") {
      this.moving = false;
      this.alt += (DROP_ALT - this.alt) * Math.min(1, dt * 2.4);
      this.bank += (0 - this.bank) * Math.min(1, dt * 3);
      if (this.alt < DROP_ALT + 0.4) {
        this.state = "drop";
        this.beamOn = true;
        this.beam.visible = true;
        this.beamCore.visible = true;
        this.groundGlow.visible = true;
        this.dropT = 0.3;
        this.batch = Math.min(7, 3 + Math.floor(api.wave / 2));
      }
    } else if (this.state === "drop") {
      this.dropT -= dt;
      if (this.dropT <= 0) {
        const kind = api.wantKind();
        if (kind === null || this.batch <= 0) {
          this.state = "ascend";
          this.beamOn = false;
          this.beam.visible = false;
          this.beamCore.visible = false;
          this.groundGlow.visible = false;
        } else {
          this.dropT = 0.42;
          this.batch--;
          const jx = p.x + (Math.random() - 0.5) * 2.4;
          const jz = p.z + (Math.random() - 0.5) * 2.4;
          api.deploy(kind, jx, jz);
          this.beamFlicker = 1;
        }
      }
    } else {
      /* ascend */
      this.moving = true;
      this.alt += (CRUISE_ALT - this.alt) * Math.min(1, dt * 1.2);
      if (this.alt > CRUISE_ALT - 1.5) {
        this.state = "cruise";
        this.holdT = 0.8 + Math.random() * 1.6;
        this.pickWaypoint(api);
      }
    }

    if (this.state === "cruise" && this.holdT > 0) {
      /* brief hover after ascend before seeking */
      this.holdT -= dt;
    }

    p.y = this.alt + (this.state === "cruise" ? Math.sin(t * 1.7) * 0.45 : Math.sin(t * 2.3) * 0.22);
    this.group.rotation.y = this.yawA;
    this.group.rotation.z = this.bank;
    this.group.rotation.x = Math.sin(t * 1.1) * 0.03;

    /* legs */
    const legsOut = this.state === "descend" || this.state === "drop";
    for (const leg of this.legs) {
      const goal = legsOut ? 0.16 : 1.25;
      leg.rotation.z += (goal - leg.rotation.z) * Math.min(1, dt * 2.6);
    }

    /* beam geometry follows altitude */
    if (this.beamOn) {
      const len = this.alt * 1.06;
      this.beam.scale.set(1, len, 1);
      this.beam.position.y = -len / 2 - 2.2;
      this.beamCore.scale.set(1, len, 1);
      this.beamCore.position.y = -len / 2 - 2.2;
      this.groundGlow.position.y = -this.alt + 0.3;
      this.beamFlicker = Math.max(0, this.beamFlicker - dt * 3);
      const fl = 0.11 + 0.05 * Math.sin(t * 26) + this.beamFlicker * 0.16;
      this.beamMat.opacity = fl;
      this.beamCoreMat.opacity = fl * 0.7;
      this.beam.rotation.y += dt * 1.6;
      this.beamCore.rotation.y -= dt * 2.4;
      this.hatchGlow.color.setHex(0x8affd0);
    } else {
      this.hatchGlow.color.setHex(0x123a1c);
    }

    /* running lights */
    for (let i = 0; i < this.beacons.length; i++) {
      const on = Math.floor(t * 2.6 + i) % 2 === 0;
      this.beacons[i].color.setHex(i % 2 === 0 ? (on ? 0xff4a2a : 0x3a120a) : on ? 0x5dff45 : 0x0f2a10);
    }
    this.tipMat.color.setHex(Math.floor(t * 1.4) % 2 === 0 ? 0xff4a2a : 0x3a120a);
    const eg = 0.6 + Math.sin(t * 6.2) * 0.2 + (this.beamOn ? 0.3 : 0);
    this.engineMat.opacity = eg;
    const es = 1 + Math.sin(t * 6.2) * 0.12;
    this.engineGlow.scale.set(es, es, 1);
    for (let i = 0; i < this.consoleMats.length; i++) {
      const on = Math.floor(t * 3.4 + i * 1.7) % 3 !== 0;
      this.consoleMats[i].color.setHex(on ? 0x6fe23c : 0x1d4a20);
    }
    this.iris.rotation.z += dt * (this.beamOn ? 2.6 : 0.4);
  }
}
