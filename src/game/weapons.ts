import * as THREE from "three";
import { makeMat } from "./psx";

export type WeaponId = "musket" | "repeater" | "mortar";

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;
  fireDelay: number;
  auto: boolean;
  mag: number;
  reloadTime: number;
  spread: number;
  kick: number;
  projectile: boolean;
  unlockWave: number;
  reserveStart: number;
  reservePerKeg: number;
}

/** Authentic 1776 hardware, outrageously enhanced to meet alien firepower. */
export const WEAPONS: WeaponDef[] = [
  {
    id: "musket",
    name: "OLD IRONSIDE MUSKET",
    damage: 64,
    fireDelay: 0.32,
    auto: false,
    mag: 8,
    reloadTime: 1.45,
    spread: 0.012,
    kick: 0.034,
    projectile: false,
    unlockWave: 1,
    reserveStart: 48,
    reservePerKeg: 24,
  },
  {
    id: "repeater",
    name: "MINUTEMAN REPEATER",
    damage: 24,
    fireDelay: 0.095,
    auto: true,
    mag: 32,
    reloadTime: 1.7,
    spread: 0.032,
    kick: 0.011,
    projectile: false,
    unlockWave: 2,
    reserveStart: 128,
    reservePerKeg: 64,
  },
  {
    id: "mortar",
    name: "CONTINENTAL HAND-MORTAR",
    damage: 115,
    fireDelay: 0.95,
    auto: false,
    mag: 3,
    reloadTime: 2.3,
    spread: 0.01,
    kick: 0.05,
    projectile: true,
    unlockWave: 3,
    reserveStart: 12,
    reservePerKeg: 6,
  },
];

export interface Viewmodel {
  group: THREE.Group;
  muzzle: THREE.Object3D;
}

const WOOD = 0x4a2f1b;
const STEEL = 0x87919c;
const BRASS = 0xc9a24b;

export function buildViewmodel(id: WeaponId): Viewmodel {
  const group = new THREE.Group();
  const wood = makeMat(WOOD);
  const steel = makeMat(STEEL);
  const brass = makeMat(BRASS);

  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    group.add(m);
    return m;
  };
  const cyl = (
    r1: number,
    r2: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = Math.PI / 2
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 7), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    group.add(m);
    return m;
  };

  const muzzle = new THREE.Object3D();

  if (id === "musket") {
    box(0.09, 0.14, 0.82, 0, -0.02, 0.12, wood, 0.06);
    cyl(0.028, 0.028, 0.98, 0, 0.05, -0.25, steel);
    box(0.08, 0.08, 0.06, 0, 0.05, 0.08, brass);
    box(0.08, 0.08, 0.06, 0, 0.05, -0.22, brass);
    box(0.05, 0.1, 0.18, 0.055, 0.0, 0.16, steel);
    const bayonet = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.32, 5), steel);
    bayonet.rotation.x = -Math.PI / 2;
    bayonet.position.set(0, 0.05, -0.88);
    group.add(bayonet);
    muzzle.position.set(0, 0.05, -0.76);
  } else if (id === "repeater") {
    box(0.1, 0.15, 0.58, 0, 0, -0.04, wood, 0.04);
    cyl(0.03, 0.03, 0.72, 0, 0.05, -0.32, steel);
    cyl(0.085, 0.085, 0.15, 0, -0.12, -0.08, steel, 0);
    box(0.04, 0.05, 0.1, 0, 0.15, -0.1, brass);
    box(0.06, 0.06, 0.05, 0, 0.05, -0.02, brass);
    muzzle.position.set(0, 0.05, -0.7);
  } else {
    box(0.17, 0.1, 0.42, 0, -0.06, 0.06, wood);
    cyl(0.085, 0.1, 0.52, 0, 0.1, -0.24, steel, Math.PI / 2 - 0.38);
    cyl(0.11, 0.11, 0.07, 0, 0.21, -0.3, brass, Math.PI / 2 - 0.38);
    box(0.05, 0.05, 0.05, 0, 0.0, 0.24, brass);
    muzzle.position.set(0, 0.28, -0.36);
  }

  group.add(muzzle);
  group.position.set(0.34, -0.32, -0.55);
  group.rotation.y = -0.04;
  return { group, muzzle };
}
