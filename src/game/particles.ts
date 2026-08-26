import * as THREE from "three";
import { makeBasic } from "./psx";

interface Particle {
  alive: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  grav: number;
  drag: number;
}

export interface BurstOpts {
  count: number;
  colors: number[];
  speed: number;
  size?: number;
  life?: number;
  grav?: number;
  drag?: number;
  up?: number;
}

const tmpColor = new THREE.Color();

/** Chunky instanced-cube particle pool — ichor, sparks, smoke, debris. */
export class Particles {
  private mesh: THREE.InstancedMesh;
  private parts: Particle[];
  private dummy = new THREE.Object3D();
  private cursor = 0;

  constructor(scene: THREE.Scene, max = 340) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = makeBasic(0xffffff);
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.parts = [];
    for (let i = 0; i < max; i++) {
      this.parts.push({
        alive: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        spin: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 0.1,
        grav: 12,
        drag: 2,
      });
      this.mesh.setColorAt(i, tmpColor.setHex(0x000000));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.hideAll();
    scene.add(this.mesh);
  }

  private hideAll(): void {
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.parts.length; i++)
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  burst(at: THREE.Vector3, o: BurstOpts): void {
    const n = Math.min(o.count, 40);
    for (let k = 0; k < n; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.parts.length;
      const p = this.parts[i];
      p.alive = true;
      p.pos.copy(at);
      const dir = new THREE.Vector3(
        Math.random() * 2 - 1,
        Math.random() * 2 - 1,
        Math.random() * 2 - 1
      )
        .normalize()
        .multiplyScalar(o.speed * (0.35 + Math.random() * 0.75));
      dir.y += o.speed * (o.up ?? 0.35);
      p.vel.copy(dir);
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.spin.set(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10
      );
      p.maxLife = p.life = (o.life ?? 0.6) * (0.6 + Math.random() * 0.6);
      p.size = (o.size ?? 0.12) * (0.6 + Math.random() * 0.8);
      p.grav = o.grav ?? 14;
      p.drag = o.drag ?? 1.6;
      tmpColor.setHex(o.colors[(Math.random() * o.colors.length) | 0]);
      this.mesh.setColorAt(i, tmpColor);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (!p.alive) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -50, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vel.y -= p.grav * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vel.multiplyScalar(d);
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.04 && p.vel.y < 0) {
        p.pos.y = 0.04;
        p.vel.y *= -0.35;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      const s = p.size * Math.min(1, (p.life / p.maxLife) * 2.2);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(Math.max(0.001, s));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
