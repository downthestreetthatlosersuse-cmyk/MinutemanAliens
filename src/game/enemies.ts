import * as THREE from "three";
import { makeMat } from "./psx";
import { collideCircle, type AABB } from "./world";

export type EnemyKind = "ravager" | "spitter" | "goliath";

export interface EnemyApi {
  playerPos: THREE.Vector3;
  time: number;
  obstacles: AABB[];
  damagePlayer: (dmg: number) => void;
  spit: (from: THREE.Vector3, dir: THREE.Vector3) => void;
  screenShake: (a: number) => void;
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
  spawned = false;
  private spawnT = 0;
  dead = false;

  constructor(kind: EnemyKind, pos: THREE.Vector3, wave: number) {
    this.kind = kind;
    this.group = new THREE.Group();
    this.group.position.copy(pos);

    const hpMul = 1 + (wave - 1) * 0.13;
    const dmgMul = 1 + (wave - 1) * 0.06;

    if (kind === "ravager") {
      this.radius = 0.75;
      this.hp = this.maxHp = 45 * hpMul;
      this.speed = 6.6 + Math.min(2.6, (wave - 1) * 0.2);
      this.dmg = 8 * dmgMul;
      this.score = 100;
      this.attackRange = 1.8;
      this.attackDelay = 0.85;
      this.ranged = false;
      this.baseY = 0.55;
      this.buildRavager();
    } else if (kind === "spitter") {
      this.radius = 0.85;
      this.hp = this.maxHp = 78 * hpMul;
      this.speed = 4.7 + Math.min(2, (wave - 1) * 0.15);
      this.dmg = 9 * dmgMul;
      this.score = 150;
      this.attackRange = 34;
      this.attackDelay = 2.1;
      this.ranged = true;
      this.baseY = 1.05;
      this.buildSpitter();
    } else {
      this.radius = 1.5;
      this.hp = this.maxHp = 265 * hpMul;
      this.speed = 3.2 + Math.min(1.4, (wave - 1) * 0.12);
      this.dmg = 22 * dmgMul;
      this.score = 300;
      this.attackRange = 2.9;
      this.attackDelay = 1.5;
      this.ranged = false;
      this.baseY = 0;
      this.buildGoliath();
    }
    this.group.position.y = 0;
    this.group.scale.setScalar(0.02);
  }

  private mat(hex: number, flashable = true): THREE.MeshLambertMaterial {
    const m = makeMat(hex);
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
  private add(mesh: THREE.Mesh, hit = true): void {
    this.group.add(mesh);
    if (hit) {
      mesh.userData.enemy = this;
      this.hitMeshes.push(mesh);
    }
  }

  private buildRavager(): void {
    const bodyM = this.mat(0x4fae35);
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), bodyM);
    body.scale.set(1, 0.85, 1.15);
    this.add(body);
    const eyeM = this.glow(0xff3524);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 5, 4), eyeM);
      eye.position.set(0.2 * s, 0.18, 0.48);
      this.add(eye, false);
    }
    const legM = this.mat(0x2c6a1e);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const leg = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.6, 4), legM);
      leg.position.set(Math.cos(a) * 0.4, -0.55, Math.sin(a) * 0.4);
      leg.rotation.z = Math.cos(a) * 0.4;
      this.add(leg, false);
    }
    const clawM = this.mat(0xcfe8a0);
    for (const s of [-1, 1]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 4), clawM);
      claw.position.set(0.42 * s, -0.05, 0.42);
      claw.rotation.x = Math.PI / 2;
      this.add(claw, false);
    }
    this.group.position.y = 0;
  }

  private buildSpitter(): void {
    const bodyM = this.mat(0x2f9e74);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.65, 7, 5), bodyM);
    body.scale.set(1, 1.25, 1);
    this.add(body);
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.44, 6, 5), this.glow(0x6effc0));
    sac.position.y = 0.85;
    this.add(sac, false);
    const eyeM = this.glow(0xff3524);
    for (let i = -1; i <= 1; i++) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 5, 4), eyeM);
      eye.position.set(0.18 * i, 0.22, 0.6);
      this.add(eye, false);
    }
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.7, 6), this.mat(0x1f6e52));
    skirt.position.y = -0.85;
    skirt.rotation.x = Math.PI;
    this.add(skirt, false);
  }

  private buildGoliath(): void {
    const bodyM = this.mat(0x3c7a33);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.3, 1.3), bodyM);
    body.position.y = 1.9;
    this.add(body);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3, 0.3), this.mat(0x2c5a26));
    plate.position.set(0, 1.9, 0.62);
    this.add(plate, false);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.75), this.mat(0x356b2d));
    head.position.y = 3.35;
    this.add(head);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.1), this.glow(0xff3524));
    eyes.position.set(0, 3.4, 0.4);
    this.add(eyes, false);
    const armM = this.mat(0x2c5a26);
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.9), armM);
      sh.position.set(1.25 * s, 2.85, 0);
      this.add(sh, false);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.1, 6), armM);
      arm.position.set(1.3 * s, 1.7, 0.25);
      arm.rotation.x = 0.25;
      this.add(arm, false);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.2, 0.6), this.mat(0x28512a));
      leg.position.set(0.5 * s, 0.6, 0);
      this.add(leg, false);
    }
  }

  takeDamage(d: number): void {
    this.hp -= d;
    this.flash = 1;
  }

  update(dt: number, api: EnemyApi): void {
    /* spawn rise from the portal */
    if (!this.spawned) {
      this.spawnT += dt / 0.55;
      const s = Math.min(1, this.spawnT);
      this.group.scale.setScalar(Math.max(0.02, s));
      if (s >= 1) this.spawned = true;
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
      this.strafeT += dt;
      if (this.strafeT > 2.4) {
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
    } else if (dist > this.attackRange * 0.8) {
      mx = nx;
      mz = nz;
    }

    const wob = 0.85 + 0.15 * Math.sin(api.time * 3 + this.phase);
    p.x += mx * this.speed * wob * dt;
    p.z += mz * this.speed * wob * dt;
    const resolved = collideCircle(p.x, p.z, this.radius, api.obstacles);
    p.x = THREE.MathUtils.clamp(resolved.x, -94, 94);
    p.z = THREE.MathUtils.clamp(resolved.z, -94, 94);

    if (dist > 0.5) this.group.rotation.y = Math.atan2(dx, dz);

    /* attacks */
    this.atkT -= dt;
    if (this.spawned && this.atkT <= 0) {
      if (this.ranged) {
        if (dist < this.attackRange && dist > 2) {
          this.atkT = this.attackDelay;
          tmpV.copy(p);
          tmpV.y += 1.2;
          const dir = new THREE.Vector3(dx, 0, dz).normalize();
          api.spit(tmpV, dir);
        }
      } else if (dist < this.attackRange) {
        this.atkT = this.attackDelay;
        this.lunge = 1;
        api.damagePlayer(this.dmg);
        if (this.kind === "goliath") api.screenShake(0.6);
      }
    }

    /* animation */
    this.phase += dt * this.speed;
    this.lunge = Math.max(0, this.lunge - dt * 4);
    const lungeScale = 1 + this.lunge * 0.22;
    this.group.scale.set(lungeScale, 1 - this.lunge * 0.12, lungeScale);

    if (this.kind === "ravager") {
      p.y = this.baseY + Math.abs(Math.sin(this.phase * 2.2)) * 0.16;
      this.group.rotation.x = Math.min(0.5, this.speed * 0.03) * (mx !== 0 || mz !== 0 ? 1 : 0.3);
    } else if (this.kind === "spitter") {
      p.y = this.baseY + Math.sin(api.time * 2.2 + this.phase) * 0.28;
      this.group.rotation.z = Math.sin(api.time * 1.7 + this.phase) * 0.1;
      for (const m of this.glowMats)
        m.emissiveIntensity = 0.8 + Math.sin(api.time * 5 + this.phase) * 0.35;
    } else {
      p.y = Math.abs(Math.sin(this.phase * 1.3)) * 0.14;
      this.group.rotation.z = Math.sin(this.phase * 1.3) * 0.05;
    }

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
