import * as THREE from "three";
import { makeMat } from "./psx";
import { TEX } from "./textures";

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

const WOOD = 0x8a6a44;
const WOOD_DARK = 0x5e4226;
const STEEL = 0x87919c;
const STEEL_DARK = 0x5a6068;
const BRASS = 0xd8b25a;

type Mat = THREE.MeshLambertMaterial;

export function buildViewmodel(id: WeaponId): Viewmodel {
  const group = new THREE.Group();
  const wood: Mat = makeMat(WOOD, { map: TEX.woodGrain });
  const woodDark: Mat = makeMat(WOOD_DARK, { map: TEX.woodGrain });
  const steel: Mat = makeMat(STEEL, { map: TEX.steel });
  const steelDark: Mat = makeMat(STEEL_DARK, { map: TEX.steel });
  const brass: Mat = makeMat(BRASS, { map: TEX.brassMetal });
  const hideM: Mat = makeMat(0x7a6647, { map: TEX.hidePlate });

  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rx = 0,
    rz = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.rotation.z = rz;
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
    rx = Math.PI / 2,
    seg = 8
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    group.add(m);
    return m;
  };

  const muzzle = new THREE.Object3D();

  if (id === "musket") {
    /* full-length walnut stock with butt flare */
    box(0.09, 0.15, 0.85, 0, -0.02, 0.12, wood, 0.06);
    box(0.09, 0.2, 0.3, 0, -0.07, 0.5, woodDark, 0.22);
    box(0.085, 0.09, 0.16, 0, 0.05, 0.34, wood); /* cheek rest */
    /* octagonal barrel + bands */
    cyl(0.03, 0.03, 1.0, 0, 0.055, -0.25, steel, Math.PI / 2, 8);
    cyl(0.034, 0.034, 0.05, 0, 0.055, -0.05, brass, Math.PI / 2, 8);
    cyl(0.034, 0.034, 0.05, 0, 0.055, -0.4, brass, Math.PI / 2, 8);
    cyl(0.036, 0.036, 0.05, 0, 0.055, 0.1, brass, Math.PI / 2, 8);
    cyl(0.038, 0.03, 0.08, 0, 0.055, -0.74, steelDark, Math.PI / 2, 8); /* muzzle swell */
    box(0.015, 0.04, 0.02, 0, 0.1, -0.66, brass); /* front sight */
    /* lock plate, hammer and pan */
    box(0.012, 0.09, 0.2, 0.052, 0.0, 0.12, steel);
    box(0.05, 0.11, 0.03, 0.06, 0.07, 0.18, steelDark, -0.5);
    box(0.045, 0.05, 0.04, 0.055, 0.02, 0.14, brass);
    /* trigger guard + trigger */
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 5, 8, Math.PI), brass);
    guard.position.set(0, -0.13, 0.24);
    guard.rotation.y = Math.PI / 2;
    guard.rotation.z = Math.PI;
    group.add(guard);
    box(0.012, 0.05, 0.015, 0, -0.11, 0.24, steelDark);
    /* ramrod under the barrel */
    cyl(0.011, 0.011, 0.8, 0, -0.02, -0.15, woodDark, Math.PI / 2, 5);
    cyl(0.014, 0.014, 0.04, 0, -0.02, -0.56, brass, Math.PI / 2, 5);
    /* socket bayonet */
    cyl(0.037, 0.037, 0.07, 0, 0.055, -0.8, steelDark, Math.PI / 2, 6);
    const bayonet = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.34, 5), steel);
    bayonet.rotation.x = -Math.PI / 2;
    bayonet.position.set(0, 0.055, -0.98);
    group.add(bayonet);
    muzzle.position.set(0, 0.055, -0.82);
  } else if (id === "repeater") {
    /* receiver + stock */
    box(0.1, 0.16, 0.6, 0, 0, -0.02, wood, 0.04);
    box(0.095, 0.18, 0.3, 0, 0.02, 0.02, steelDark);
    box(0.012, 0.14, 0.26, 0.054, 0.02, 0.02, brass); /* side plate */
    cyl(0.032, 0.032, 0.75, 0, 0.05, -0.34, steel, Math.PI / 2, 8);
    cyl(0.036, 0.032, 0.07, 0, 0.05, -0.7, steelDark, Math.PI / 2, 8);
    /* ribbed forend */
    box(0.085, 0.1, 0.3, 0, -0.02, -0.3, woodDark, 0.02);
    box(0.09, 0.02, 0.3, 0, 0.035, -0.3, brass);
    /* drum magazine with rivets */
    cyl(0.09, 0.09, 0.17, 0, -0.13, -0.08, steel, 0, 10);
    cyl(0.094, 0.094, 0.03, 0, -0.2, -0.08, brass, 0, 10);
    cyl(0.02, 0.02, 0.05, 0, -0.25, -0.08, steelDark, 0, 6); /* wind key */
    /* lever loop */
    const lever = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.013, 5, 8, Math.PI), brass);
    lever.position.set(0, -0.12, 0.14);
    lever.rotation.y = Math.PI / 2;
    lever.rotation.z = Math.PI;
    group.add(lever);
    /* hammer + top sight */
    box(0.014, 0.07, 0.04, 0.04, 0.14, 0.12, steel, -0.4);
    box(0.016, 0.035, 0.02, 0, 0.12, -0.05, brass);
    box(0.016, 0.04, 0.02, 0, 0.1, -0.62, steel);
    muzzle.position.set(0, 0.05, -0.74);
  } else {
    /* mortar tube with reinforcing rings */
    cyl(0.09, 0.105, 0.52, 0, 0.1, -0.24, steel, Math.PI / 2 - 0.38, 10);
    cyl(0.115, 0.115, 0.07, 0, 0.22, -0.29, brass, Math.PI / 2 - 0.38, 10);
    cyl(0.1, 0.1, 0.06, 0, 0.02, -0.18, steelDark, Math.PI / 2 - 0.38, 10);
    cyl(0.125, 0.105, 0.09, 0, 0.33, -0.35, brass, Math.PI / 2 - 0.38, 10); /* bell mouth */
    /* wooden carriage base + iron brackets */
    box(0.18, 0.11, 0.44, 0, -0.06, 0.06, wood);
    box(0.2, 0.03, 0.1, 0, -0.12, 0.06, steelDark);
    box(0.02, 0.14, 0.03, 0.09, -0.02, -0.1, steelDark, 0.35);
    box(0.02, 0.14, 0.03, -0.09, -0.02, -0.1, steelDark, 0.35);
    /* carry handle + powder keg on a strap */
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 5, 8, Math.PI), brass);
    handle.position.set(0, 0.0, 0.22);
    handle.rotation.y = Math.PI / 2;
    group.add(handle);
    cyl(0.05, 0.05, 0.1, 0.11, -0.09, 0.2, woodDark, 0, 7);
    cyl(0.052, 0.052, 0.02, 0.11, -0.09, 0.2, hideM, 0, 7);
    /* rear sight */
    box(0.06, 0.035, 0.02, 0, 0.12, -0.02, brass);
    muzzle.position.set(0, 0.38, -0.39);
  }

  group.add(muzzle);
  group.position.set(0.34, -0.32, -0.55);
  group.rotation.y = -0.04;
  return { group, muzzle };
}
