import * as THREE from "three";
import { makeMat } from "./psx";
import { TEX } from "./textures";

export type WeaponId = "musket" | "repeater" | "rocket";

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
    id: "rocket",
    name: "RED GLARE ROCKET-TUBE",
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
    /* ---- RED GLARE ROCKET-TUBE: civil-war bazooka + alien propellant ---- */
    /* launcher tube on the shoulder */
    cyl(0.058, 0.058, 1.06, 0, 0.07, -0.26, steel, Math.PI / 2 - 0.055, 10);
    /* rear venturi bell */
    cyl(0.085, 0.062, 0.16, 0, 0.045, 0.28, steelDark, Math.PI / 2 - 0.055, 10);
    cyl(0.09, 0.09, 0.03, 0, 0.036, 0.36, brass, Math.PI / 2 - 0.055, 10);
    /* brass reinforcement rings */
    cyl(0.063, 0.063, 0.05, 0, 0.078, -0.05, brass, Math.PI / 2 - 0.055, 10);
    cyl(0.063, 0.063, 0.05, 0, 0.062, -0.42, brass, Math.PI / 2 - 0.055, 10);
    /* alien glow bands + exhaust vents */
    const glowM = makeMat(0x58e83c, { emissive: 0x58e83c, emissiveIntensity: 1.3 });
    cyl(0.061, 0.061, 0.028, 0, 0.074, -0.14, glowM, Math.PI / 2 - 0.055, 10);
    cyl(0.061, 0.061, 0.028, 0, 0.066, -0.32, glowM, Math.PI / 2 - 0.055, 10);
    box(0.012, 0.02, 0.05, 0.062, 0.07, -0.22, glowM);
    box(0.012, 0.02, 0.05, -0.062, 0.07, -0.22, glowM);
    /* front sight ring + post */
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.01, 5, 10), brass);
    ring.position.set(0, 0.105, -0.72);
    group.add(ring);
    box(0.012, 0.05, 0.012, 0, 0.175, -0.72, steel);
    /* rear iron sight */
    box(0.05, 0.04, 0.016, 0, 0.145, 0.16, steelDark);
    box(0.012, 0.03, 0.016, 0, 0.165, 0.16, steel);
    /* walnut shoulder rest + pistol grip */
    box(0.09, 0.12, 0.3, 0, -0.045, 0.16, wood, 0.05);
    box(0.085, 0.16, 0.09, 0, -0.13, 0.26, woodDark, -0.35);
    box(0.075, 0.03, 0.22, 0, 0.005, 0.12, hideM, 0.05); /* leather cheek pad */
    /* trigger housing + guard */
    box(0.055, 0.06, 0.1, 0, -0.05, 0.02, steelDark);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.011, 5, 8, Math.PI), brass);
    guard.position.set(0, -0.115, 0.02);
    guard.rotation.y = Math.PI / 2;
    guard.rotation.z = Math.PI;
    group.add(guard);
    /* loaded rocket: warhead cone + fins proud of the muzzle */
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 6), makeMat(0x8a2f22, { map: TEX.steel }));
    warhead.rotation.x = -Math.PI / 2;
    warhead.position.set(0, 0.115, -0.86);
    group.add(warhead);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.16, 6), makeMat(0x3a3f44, { map: TEX.steel }));
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0.112, -0.73);
    group.add(shaft);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.008, 0.09), brass);
      const fa = (i / 4) * Math.PI * 2 + Math.PI / 4;
      fin.position.set(Math.cos(fa) * 0.05, 0.112 + Math.sin(fa) * 0.05, -0.66);
      fin.rotation.z = fa;
      group.add(fin);
    }
    /* ignition cable to a brass spark-box */
    cyl(0.008, 0.008, 0.2, 0.055, 0.0, -0.3, steelDark, Math.PI / 2 - 0.9, 5);
    box(0.04, 0.05, 0.04, 0.085, -0.06, -0.2, brass);
    muzzle.position.set(0, 0.11, -0.95);
  }

  group.add(muzzle);
  group.position.set(0.34, -0.32, -0.55);
  group.rotation.y = -0.04;
  return { group, muzzle };
}
