import * as THREE from "three";
import { buildWorld, collideCircle, hitsObstacle, type WorldRefs } from "./world";
import { WEAPONS, buildViewmodel, type Viewmodel, type WeaponDef } from "./weapons";
import { Enemy, makeEnemy, type EnemyApi, type EnemyKind } from "./enemies";
import { DropSaucer, type SaucerApi } from "./saucer";
import { Particles } from "./particles";
import { SFX } from "./audio";
import { snapUniform, makeMat, makeBasic } from "./psx";
import { TEX } from "./textures";

export type GameState = "title" | "playing" | "paused" | "gameover";

export interface HudState {
  hp: number;
  maxHp: number;
  slot: number;
  weaponName: string;
  ammo: number;
  magSize: number;
  reserve: number;
  reloading: boolean;
  unlocked: boolean[];
  wave: number;
  remaining: number;
  score: number;
  kills: number;
  intermission: boolean;
  bloom: number;
  streak: number;
  streakMult: number;
}

export interface FinalStats {
  score: number;
  kills: number;
  wave: number;
  accuracy: number;
  time: number;
}

export interface GameHooks {
  onHud: (h: HudState) => void;
  onState: (s: GameState) => void;
  onBanner: (title: string, sub: string) => void;
  onHitmarker: (kill: boolean, crit: boolean) => void;
  onHurt: () => void;
  onToast: (text: string) => void;
}

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  kind: "rocket" | "plasma";
  life: number;
  dmg: number;
  swirlAxis: THREE.Vector3;
  swirlRate: number;
  trailT: number;
}

interface Pickup {
  group: THREE.Group;
  ring: THREE.Mesh;
  kind: "health" | "powder";
  t: number;
}

const WAVE_SUBS = [
  "DROP SAUCERS INBOUND",
  "HOLD THE LINE, MINUTEMAN",
  "NO QUARTER ON THE GREEN",
  "POWDER, BALL AND GLORY",
  "THEY RAIN FROM THE SKY",
];

const tmpV1 = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpV3 = new THREE.Vector3();
const UP_AXIS = new THREE.Vector3(0, 1, 0);

export class Game {
  private canvas: HTMLCanvasElement;
  private hooks: GameHooks;
  private sfx = new SFX();

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private yaw = new THREE.Group();
  private pitch = new THREE.Group();
  private world: WorldRefs;
  private particles: Particles;

  private viewmodels: Viewmodel[];
  private flashGroup = new THREE.Group();
  private muzzleLight: THREE.PointLight;
  private explosionLight: THREE.PointLight;

  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private saucer: DropSaucer;
  private prevBeam = false;
  private titleDropT = 1.5;

  /* shooting feel */
  private bloom = 0;
  private swapT = 1;
  private meleeT = 0;
  private meleeCd = 0;
  private swayX = 0;
  private swayY = 0;
  private swayTX = 0;
  private swayTY = 0;
  private tracers: { mesh: THREE.Mesh; t: number }[] = [];
  /* kill streaks */
  private streak = 0;
  private streakT = 0;
  private smokeT = 0;
  private starT = 4;

  state: GameState = "title";

  /* player */
  private hp = 100;
  private vel = new THREE.Vector3();
  private vy = 0;
  private onGround = true;
  private walkT = 0;
  private stepAcc = 0;
  private shake = 0;
  private kick = 0;
  private recoil = 0;
  private flashT = 0;

  /* weapons */
  private slot = 0;
  private ammoArr = WEAPONS.map((w) => ({ ammo: w.mag, reserve: w.reserveStart }));
  private unlocked = WEAPONS.map((w) => w.unlockWave <= 1);
  private reloading = false;
  private reloadT = 0;
  private reloadSnd = false;
  private cooldown = 0;

  /* waves / score */
  private wave = 0;
  private spawnQueue = 0;
  private intermission = true;
  private interT = 2.2;
  private score = 0;
  private kills = 0;
  private shots = 0;
  private hits = 0;

  /* timing */
  private time = 0;
  private playT = 0;
  private attractT = 0;
  private hudT = 0;
  private raf = 0;
  private lastT = 0;

  private keys = new Set<string>();
  private mouseDown = false;
  private raycaster = new THREE.Raycaster();


  private boundKeyDown = (e: KeyboardEvent) => this.onKeyDown(e);
  private boundKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private boundMouseMove = (e: MouseEvent) => this.onMouseMove(e);
  private boundMouseDown = (e: MouseEvent) => this.onMouseDown(e);
  private boundMouseUp = () => (this.mouseDown = false);
  private boundWheel = (e: WheelEvent) => this.onWheel(e);
  private boundLock = () => this.onLockChange();
  private boundResize = () => this.resize();
  private boundCtx = (e: Event) => e.preventDefault();
  private boundBlur = () => {
    this.keys.clear();
    this.mouseDown = false;
  };

  constructor(canvas: HTMLCanvasElement, hooks: GameHooks) {
    this.canvas = canvas;
    this.hooks = hooks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(1);
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.08, 420);
    this.yaw.add(this.pitch);
    this.pitch.add(this.camera);
    this.scene.add(this.yaw);
    this.yaw.position.set(0, 1.7, 14);

    this.world = buildWorld(this.scene);
    this.particles = new Particles(this.scene);
    this.saucer = new DropSaucer(this.scene);

    /* viewmodels + muzzle hardware */
    this.viewmodels = WEAPONS.map((w) => {
      const vm = buildViewmodel(w.id);
      this.camera.add(vm.group);
      return vm;
    });
    this.setViewmodelVisible();

    const flashMat = makeBasic(0xffd9a0, {
      map: TEX.glowRadial,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const fp1 = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), flashMat);
    const fp2 = fp1.clone();
    fp2.rotation.y = Math.PI / 2;
    this.flashGroup.add(fp1, fp2);
    this.flashGroup.visible = false;

    this.muzzleLight = new THREE.PointLight(0xffb158, 0, 16, 2);
    this.muzzleLight.position.set(0.34, -0.2, -1);
    this.camera.add(this.muzzleLight);

    this.explosionLight = new THREE.PointLight(0xffa050, 0, 36, 2);
    this.explosionLight.position.set(0, 2, 0);
    this.scene.add(this.explosionLight);

    /* ambient critters for the attract screen */
    this.spawnDecor();

    window.addEventListener("keydown", this.boundKeyDown);
    window.addEventListener("keyup", this.boundKeyUp);
    window.addEventListener("mousemove", this.boundMouseMove);
    canvas.addEventListener("mousedown", this.boundMouseDown);
    window.addEventListener("mouseup", this.boundMouseUp);
    canvas.addEventListener("wheel", this.boundWheel, { passive: true });
    canvas.addEventListener("contextmenu", this.boundCtx);
    document.addEventListener("pointerlockchange", this.boundLock);
    window.addEventListener("resize", this.boundResize);
    window.addEventListener("blur", this.boundBlur);

    this.resize();
    this.pushHud();
    this.lastT = performance.now();
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      this.tick(t);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /* ============================== lifecycle ============================== */

  startGame(): void {
    this.clearCombat();
    this.hp = 100;
    this.score = 0;
    this.kills = 0;
    this.shots = 0;
    this.hits = 0;
    this.playT = 0;
    this.wave = 0;
    this.slot = 0;
    this.ammoArr = WEAPONS.map((w) => ({ ammo: w.mag, reserve: w.reserveStart }));
    this.unlocked = WEAPONS.map((w) => w.unlockWave <= 1);
    this.reloading = false;
    this.cooldown = 0;
    this.intermission = true;
    this.interT = 2.0;
    this.spawnQueue = 0;
    this.titleDropT = 0;
    this.shake = 0;
    this.kick = 0;
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.yaw.position.set(0, 1.7, 14);
    this.yaw.rotation.set(0, 0, 0);
    this.pitch.rotation.set(0, 0, 0);
    this.setViewmodelVisible();
    this.setState("playing");
    this.sfx.ensure();
    this.sfx.startAmbient();
    this.lockPointer();
    this.pushHud();
  }

  resumeGame(): void {
    if (this.state !== "paused") return;
    this.sfx.ensure();
    this.lockPointer();
  }

  quitToTitle(): void {
    this.clearCombat();
    this.spawnDecor();
    this.sfx.stopAmbient();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.setState("title");
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.boundKeyDown);
    window.removeEventListener("keyup", this.boundKeyUp);
    window.removeEventListener("mousemove", this.boundMouseMove);
    this.canvas.removeEventListener("mousedown", this.boundMouseDown);
    window.removeEventListener("mouseup", this.boundMouseUp);
    this.canvas.removeEventListener("wheel", this.boundWheel);
    this.canvas.removeEventListener("contextmenu", this.boundCtx);
    document.removeEventListener("pointerlockchange", this.boundLock);
    window.removeEventListener("resize", this.boundResize);
    window.removeEventListener("blur", this.boundBlur);
    this.sfx.stopAmbient();
    this.renderer.dispose();
  }

  getFinalStats(): FinalStats {
    return {
      score: this.score,
      kills: this.kills,
      wave: this.wave,
      accuracy: this.shots > 0 ? Math.round((this.hits / this.shots) * 100) : 0,
      time: Math.floor(this.playT),
    };
  }

  private setState(s: GameState): void {
    this.state = s;
    this.hooks.onState(s);
  }

  private lockPointer(): void {
    try {
      const r = this.canvas.requestPointerLock() as unknown as
        | Promise<void>
        | undefined;
      if (r && typeof r.catch === "function") r.catch(() => undefined);
    } catch {
      /* pointer lock unavailable */
    }
  }

  private clearCombat(): void {
    for (const e of this.enemies) this.scene.remove(e.group);
    this.enemies = [];
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const p of this.pickups) this.scene.remove(p.group);
    this.pickups = [];
    for (const t of this.tracers) this.scene.remove(t.mesh);
    this.tracers = [];
    this.streak = 0;
    this.streakT = 0;
    this.bloom = 0;
  }

  private spawnDecor(): void {
    const spots: [EnemyKind, number, number][] = [
      ["ravager", -8, -6],
      ["ravager", 10, 4],
      ["spitter", -14, 8],
      ["goliath", 6, -12],
    ];
    for (const [k, x, z] of spots) {
      const e = makeEnemy(k, new THREE.Vector3(x, 0, z), 1);
      e.placeOnGround();
      this.enemies.push(e);
      this.scene.add(e.group);
    }
  }

  /* ============================== input ============================== */

  private onLockChange(): void {
    const locked = document.pointerLockElement === this.canvas;
    if (!locked && this.state === "playing") {
      this.setState("paused");
    } else if (locked && this.state === "paused") {
      this.setState("playing");
      this.lastT = performance.now();
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code))
      e.preventDefault();
    this.keys.add(e.code);
    if (this.state !== "playing") return;
    if (e.code === "KeyR") this.startReload();
    if (e.code === "Digit1") this.switchSlot(0);
    if (e.code === "Digit2") this.switchSlot(1);
    if (e.code === "Digit3") this.switchSlot(2);
  }

  private onMouseDown(e: MouseEvent): void {
    if (this.state !== "playing" || document.pointerLockElement !== this.canvas) return;
    if (e.button === 2) {
      this.meleeAttack();
      return;
    }
    if (e.button !== 0) return;
    this.mouseDown = true;
    if (!WEAPONS[this.slot].auto) this.tryFire();
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.state !== "playing" || document.pointerLockElement !== this.canvas) return;
    this.yaw.rotation.y -= e.movementX * 0.0021;
    this.pitch.rotation.x = THREE.MathUtils.clamp(
      this.pitch.rotation.x - e.movementY * 0.0021,
      -1.45,
      1.45
    );
    /* feed weapon sway lag from look speed */
    this.swayTX = THREE.MathUtils.clamp(this.swayTX - e.movementX * 0.0011, -0.09, 0.09);
    this.swayTY = THREE.MathUtils.clamp(this.swayTY - e.movementY * 0.0009, -0.06, 0.06);
  }

  private onWheel(e: WheelEvent): void {
    if (this.state !== "playing") return;
    const dir = e.deltaY > 0 ? 1 : -1;
    for (let i = 1; i <= WEAPONS.length; i++) {
      const s = (this.slot + dir * i + WEAPONS.length * 3) % WEAPONS.length;
      if (this.unlocked[s]) {
        this.switchSlot(s);
        return;
      }
    }
  }

  private switchSlot(i: number): void {
    if (i === this.slot) return;
    if (!this.unlocked[i]) {
      this.sfx.empty();
      this.hooks.onToast(`LOCKED — SURVIVE TO WAVE ${WEAPONS[i].unlockWave}`);
      return;
    }
    this.slot = i;
    this.reloading = false;
    this.cooldown = Math.max(this.cooldown, 0.22);
    this.swapT = 0;
    this.setViewmodelVisible();
    this.sfx.ui();
    this.pushHud();
  }

  private setViewmodelVisible(): void {
    this.viewmodels.forEach((vm, i) => (vm.group.visible = i === this.slot));
  }

  /* ============================== combat ============================== */

  private startReload(): void {
    const def = WEAPONS[this.slot];
    const a = this.ammoArr[this.slot];
    if (this.reloading || a.ammo >= def.mag || a.reserve <= 0) return;
    this.reloading = true;
    this.reloadT = def.reloadTime;
    this.reloadSnd = false;
    this.sfx.reload(0);
  }

  private tryFire(): void {
    const def = WEAPONS[this.slot];
    const a = this.ammoArr[this.slot];
    if (this.reloading || this.cooldown > 0) return;
    if (a.ammo <= 0) {
      this.sfx.empty();
      this.cooldown = 0.28;
      if (a.reserve > 0) this.startReload();
      this.pushHud();
      return;
    }
    a.ammo--;
    this.shots++;
    this.cooldown = def.fireDelay;
    this.recoil = 1;
    this.kick = Math.min(0.1, this.kick + def.kick);
    this.flashT = 0.055;
    this.flashGroup.visible = true;
    this.flashGroup.scale.setScalar(0.75 + Math.random() * 0.6);
    this.flashGroup.rotation.z = Math.random() * Math.PI;
    const vm = this.viewmodels[this.slot];
    vm.muzzle.add(this.flashGroup);
    this.muzzleLight.intensity = 50;
    if (def.id === "musket") this.sfx.musket();
    else if (def.id === "repeater") this.sfx.repeater();
    else this.sfx.rocketFire();

    /* smoke puff at the muzzle */
    vm.muzzle.getWorldPosition(tmpV1);
    this.particles.burst(tmpV1, {
      count: def.id === "musket" ? 7 : 4,
      colors: [0x9aa5a0, 0x6d7672, 0xc9cfc9],
      speed: 1.2,
      size: def.id === "musket" ? 0.14 : 0.1,
      life: 0.7,
      grav: -1.5,
      drag: 3,
      up: 0.3,
    });

    /* crosshair bloom + ejected brass */
    this.bloom = Math.min(1, this.bloom + def.kick * 7.5);
    if (!def.projectile) {
      vm.group.getWorldPosition(tmpV2);
      this.camera.getWorldDirection(tmpV3);
      tmpV2.addScaledVector(tmpV3, 0.2);
      tmpV2.y -= 0.05;
      this.particles.burst(tmpV2, {
        count: 1,
        colors: [0xc9a24b, 0xa8842f, 0xe8c96a],
        speed: 2.6,
        size: 0.045,
        life: 0.65,
        grav: 17,
        up: 0.5,
        drag: 0.4,
      });
    }

    if (def.projectile) {
      this.spawnRocket(def);
    } else {
      this.hitscan(def);
    }
    this.pushHud();
  }

  /** Right-click bayonet / pistol-whip lunge. */
  private meleeAttack(): void {
    if (this.meleeCd > 0 || this.reloading) return;
    this.meleeCd = 0.55;
    this.meleeT = 1;
    this.sfx.bayonet();
    this.kick = Math.min(0.1, this.kick + 0.012);

    this.camera.getWorldPosition(tmpV1);
    this.camera.getWorldDirection(tmpV2);
    let struck = false;
    for (const e of [...this.enemies]) {
      if (!e.spawned || e.dead || e.dying) continue;
      tmpV3.copy(e.group.position);
      tmpV3.y += this.kind_height(e.kind) * 0.5;
      const toE = tmpV3.clone().sub(tmpV1);
      const d = toE.length();
      if (d > 3.1) continue;
      if (toE.normalize().dot(tmpV2) < 0.45) continue;
      struck = true;
      e.takeDamage(45);
      /* knockback */
      const push = e.kind === "goliath" ? 0.25 : 1.15;
      e.group.position.x = THREE.MathUtils.clamp(
        e.group.position.x + tmpV2.x * push,
        -94,
        94
      );
      e.group.position.z = THREE.MathUtils.clamp(
        e.group.position.z + tmpV2.z * push,
        -94,
        94
      );
      this.particles.burst(tmpV3, {
        count: 12,
        colors: [0x7dff3f, 0x4fae35, 0xb6ff7a],
        speed: 6,
        size: 0.12,
        life: 0.5,
        grav: 15,
        up: 0.5,
      });
      if (e.hp <= 0) {
        this.killEnemy(e);
        this.hooks.onHitmarker(true, false);
      } else {
        this.sfx.bayonetHit();
        this.hooks.onHitmarker(false, false);
      }
    }
    if (!struck) this.bloom = Math.min(1, this.bloom + 0.15);
  }

  private hitscan(def: WeaponDef): void {
    this.camera.getWorldPosition(tmpV1);
    this.camera.getWorldDirection(tmpV2);
    tmpV3.set(
      (Math.random() - 0.5) * def.spread,
      (Math.random() - 0.5) * def.spread,
      0
    )
      .applyQuaternion(this.camera.quaternion)
      .add(tmpV2)
      .normalize();
    this.raycaster.set(tmpV1, tmpV3);
    this.raycaster.far = 220;
    const targets: THREE.Object3D[] = [];
    for (const e of this.enemies)
      if (e.spawned && !e.dead && !e.dying) targets.push(...e.hitMeshes);
    const hit = this.raycaster.intersectObjects(targets, false)[0];

    /* tracer streak from muzzle */
    const vm = this.viewmodels[this.slot];
    vm.muzzle.getWorldPosition(tmpV1);
    const end = hit ? hit.point.clone() : tmpV1.clone().addScaledVector(tmpV3, 90);
    this.spawnTracer(tmpV1.clone(), end);

    if (!hit) return;
    const enemy = (hit.object.userData.enemy as Enemy | undefined);
    if (!enemy || enemy.dead) return;
    this.hits++;
    const crit = hit.object.userData.head === true;
    enemy.takeDamage(def.damage * (crit ? 2 : 1));
    this.sfx.alienHit();
    if (crit) this.sfx.crit();
    this.particles.burst(hit.point, {
      count: crit ? 16 : 10,
      colors: crit
        ? [0xffe98a, 0xb6ff7a, 0x7dff3f]
        : [0x7dff3f, 0x4fae35, 0xb6ff7a],
      speed: crit ? 7 : 5,
      size: 0.11,
      life: 0.5,
      grav: 16,
      up: 0.5,
    });
    if (enemy.hp <= 0) {
      this.killEnemy(enemy);
      this.hooks.onHitmarker(true, crit);
      this.sfx.hitmark(true);
    } else {
      this.hooks.onHitmarker(false, crit);
      this.sfx.hitmark(false);
    }
  }

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3): void {
    const len = from.distanceTo(to);
    if (len < 0.5) return;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.035, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffe3a0,
        fog: false,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.scale.z = len;
    mesh.lookAt(to);
    this.scene.add(mesh);
    this.tracers.push({ mesh, t: 0 });
  }

  private spawnRocket(def: WeaponDef): void {
    const vm = this.viewmodels[this.slot];
    vm.muzzle.getWorldPosition(tmpV1);
    this.camera.getWorldDirection(tmpV2);
    /* rocket built along +Y, oriented to flight dir each frame */
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.06, 0.34, 6),
      makeMat(0x3a3f44, { map: TEX.steel })
    );
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.2, 6),
      makeMat(0x8a2f22, { map: TEX.steel })
    );
    nose.position.y = 0.27;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.05, 6),
      makeMat(0xc9a24b, { map: TEX.brassMetal })
    );
    band.position.y = 0.05;
    const glowRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.066, 0.03, 6),
      makeBasic(0x58e83c, {
        fog: false,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glowRing.position.y = -0.08;
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.012, 0.1),
        makeMat(0xc9a24b, { map: TEX.brassMetal })
      );
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      fin.position.set(Math.cos(a) * 0.08, -0.16, Math.sin(a) * 0.08);
      fin.rotation.y = -a;
      mesh.add(fin);
    }
    mesh.add(nose, band, glowRing);
    mesh.position.copy(tmpV1);
    this.scene.add(mesh);
    /* swirl axis: perpendicular to the flight direction */
    const axis = new THREE.Vector3(tmpV2.z, 0, -tmpV2.x);
    if (axis.lengthSq() < 1e-4) axis.set(0, 1, 0);
    axis.normalize();
    this.projectiles.push({
      mesh,
      pos: tmpV1.clone(),
      vel: tmpV2.clone().multiplyScalar(34),
      kind: "rocket",
      life: 4,
      dmg: def.damage,
      swirlAxis: axis,
      swirlRate: 1.15,
      trailT: 0,
    });
  }

  spawnPlasma(from: THREE.Vector3, dir: THREE.Vector3): void {
    if (this.state !== "playing") return;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 6, 5),
      makeBasic(0x46ffb0, {
        fog: false,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.95,
      })
    );
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 5, 4),
      makeBasic(0xd8ffe8, { fog: false })
    );
    mesh.add(core);
    mesh.position.copy(from);
    this.scene.add(mesh);
    const aim = dir.clone();
    /* slight lead toward player head */
    tmpV1.copy(this.yaw.position).sub(from);
    tmpV1.y += 0.2;
    if (tmpV1.length() > 0.01) aim.lerp(tmpV1.normalize(), 0.75).normalize();
    this.projectiles.push({
      mesh,
      pos: from.clone(),
      vel: aim.multiplyScalar(18.5),
      kind: "plasma",
      life: 5,
      dmg: 10 + this.wave * 0.9,
      swirlAxis: tmpV1.set(0, 1, 0).clone(),
      swirlRate: 0,
      trailT: 0,
    });
    this.sfx.spit();
    this.particles.burst(from, {
      count: 5,
      colors: [0x46ffb0, 0x6effc0],
      speed: 2.5,
      size: 0.08,
      life: 0.3,
      grav: 0,
      up: 0,
    });
  }

  private explode(p: Projectile): void {
    this.scene.remove(p.mesh);
    if (p.kind === "rocket") {
      this.sfx.explosion();
      this.explosionLight.position.copy(p.pos);
      this.explosionLight.intensity = 120;
      this.shake = Math.min(1.3, this.shake + 0.8);
      this.particles.burst(p.pos, {
        count: 30,
        colors: [0xffa050, 0xffd27a, 0x5a5148, 0xff6a30, 0x9dff5a],
        speed: 12,
        size: 0.2,
        life: 0.8,
        grav: 10,
        up: 0.7,
      });
      const R = 5.9;
      for (const e of [...this.enemies]) {
        if (!e.spawned || e.dead) continue;
        const d = e.group.position.distanceTo(p.pos);
        if (d < R + e.radius) {
          const fall = 1 - (d / (R + e.radius)) * 0.55;
          e.takeDamage(p.dmg * Math.max(0.25, fall));
          if (e.hp <= 0) {
            this.killEnemy(e);
          } else {
            this.sfx.alienHit();
          }
        }
      }
    } else {
      this.particles.burst(p.pos, {
        count: 8,
        colors: [0x46ffb0, 0x2f9e74],
        speed: 3.5,
        size: 0.09,
        life: 0.35,
        grav: 4,
        up: 0.3,
      });
    }
  }

  private killEnemy(e: Enemy): void {
    if (e.dead) return;
    e.beginDeath();
    this.kills++;

    /* kill streak bonus */
    this.streak = this.streakT > 0 ? this.streak + 1 : 1;
    this.streakT = 3.5;
    const mult = Math.min(3, 1 + (this.streak - 1) * 0.25);
    this.score += Math.round(e.score * mult);
    if (this.streak === 3 || this.streak === 5 || this.streak === 8 || this.streak === 12) {
      this.hooks.onToast(
        this.streak >= 8
          ? `VIRGINIA REEL — BOUNTY ×${mult.toFixed(2)}`
          : `FUSILLADE ×${this.streak} — BOUNTY ×${mult.toFixed(2)}`
      );
      this.sfx.chime(this.streak);
    }

    this.sfx.alienDie();
    const pos = e.group.position;
    pos.y += this.kind_height(e.kind) * 0.5;
    this.particles.burst(pos, {
      count: 22,
      colors: [0x7dff3f, 0x4fae35, 0x2c6a1e, 0xb6ff7a],
      speed: 7.5,
      size: 0.16,
      life: 0.8,
      grav: 14,
      up: 0.7,
    });

    const dropAt = e.group.position.clone();
    dropAt.y = 0;
    const roll = Math.random();
    if (roll < 0.17) this.spawnPickup("health", dropAt);
    else if (roll < 0.39) this.spawnPickup("powder", dropAt);
    this.pushHud();
  }

  private kind_height(k: EnemyKind): number {
    return k === "goliath" ? 3.4 : k === "spitter" ? 1.4 : 0.8;
  }

  private damagePlayer(d: number): void {
    if (this.state !== "playing") return;
    this.hp = Math.max(0, this.hp - d);
    this.shake = Math.min(1.3, this.shake + 0.45);
    this.hooks.onHurt();
    this.sfx.hurt();
    this.pushHud();
    if (this.hp <= 0) {
      this.sfx.stopAmbient();
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      this.setState("gameover");
    }
  }

  /* ============================== pickups ============================== */

  private spawnPickup(kind: "health" | "powder", at: THREE.Vector3): void {
    if (this.pickups.length > 8) {
      const old = this.pickups.shift();
      if (old) this.scene.remove(old.group);
    }
    const group = new THREE.Group();
    if (kind === "health") {
      const flask = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.26, 0.5, 6),
        makeMat(0xd03030)
      );
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.235, 0.255, 0.2, 6),
        makeMat(0xe8d9a8, { map: TEX.paper ? TEX.paper : TEX.hay })
      );
      const cork = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.12, 5),
        makeMat(0x8a6a2e, { map: TEX.woodGrain })
      );
      cork.position.y = 0.3;
      group.add(flask, label, cork);
    } else {
      const keg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.44, 7),
        makeMat(0x96734a, { map: TEX.staves })
      );
      keg.rotation.z = Math.PI / 2;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.1, 7),
        makeMat(0xc9a24b, { map: TEX.brassMetal })
      );
      band.rotation.z = Math.PI / 2;
      group.add(keg, band);
    }
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.06, 5, 14),
      new THREE.MeshBasicMaterial({
        color: kind === "health" ? 0xff5a4a : 0xffd27a,
        transparent: true,
        opacity: 0.7,
        fog: false,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.55;
    group.add(ring);
    group.position.set(at.x, 0.8, at.z);
    this.scene.add(group);
    this.pickups.push({ group, ring, kind, t: Math.random() * 10 });
  }

  /* ============================== waves ============================== */

  private beginWave(n: number): void {
    this.wave = n;
    this.intermission = false;
    this.spawnQueue = Math.min(52, 7 + n * 4);
    this.hooks.onBanner(`WAVE ${n}`, WAVE_SUBS[(n - 1) % WAVE_SUBS.length]);
    this.sfx.horn();
    for (let i = 0; i < WEAPONS.length; i++) {
      if (WEAPONS[i].unlockWave === n && !this.unlocked[i]) {
        this.unlocked[i] = true;
        this.hooks.onToast(`ARSENAL EXPANDED — ${WEAPONS[i].name} [${i + 1}]`);
        this.sfx.unlock();
      }
    }
    this.pushHud();
  }

  private waveCleared(): void {
    const bonus = this.wave * 50;
    this.score += bonus;
    this.hp = Math.min(100, this.hp + 15);
    this.intermission = true;
    this.interT = 3.2;
    this.hooks.onBanner("WAVE CLEARED", `+${bonus} SUPPLY BONUS — VITALS PATCHED`);
    this.sfx.unlock();
    this.pushHud();
  }

  /** Called by the drop saucer when it beams an alien down. */
  private deployAlien(kind: EnemyKind, x: number, z: number): void {
    const e = makeEnemy(kind, new THREE.Vector3(x, 0, z), Math.max(1, this.wave));
    this.enemies.push(e);
    this.scene.add(e.group);
    if (this.state === "playing" && this.spawnQueue > 0) this.spawnQueue--;
  }

  /* ============================== frame ============================== */

  private tick(t: number): void {
    const dt = Math.min(0.05, (t - this.lastT) / 1000);
    this.lastT = t;
    this.time += dt;

    this.animateWorld(dt);
    this.updateSaucer(dt);

    if (this.state === "playing") this.updatePlaying(dt);
    else if (this.state === "title") this.updateAttract(dt);

    this.particles.update(dt);
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.t += dt / 0.07;
      (tr.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - tr.t);
      if (tr.t >= 1) {
        this.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }
    this.explosionLight.intensity = Math.max(0, this.explosionLight.intensity - 320 * dt);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - 600 * dt);
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) this.flashGroup.visible = false;
    }

    this.renderer.render(this.scene, this.camera);
  }

  private animateWorld(dt: number): void {
    this.world.windmillBlades.rotation.z += dt * 0.9;
    this.world.ship.rotation.y += dt * 0.06;
    this.world.ship.position.y = 62 + Math.sin(this.time * 0.4) * 2.5;
    const gp = 1 + Math.sin(this.time * 5.2) * 0.12;
    this.world.shipGlow.scale.set(gp, 1, gp);
    for (let i = 0; i < this.world.shipMats.length; i++) {
      const on = Math.floor(this.time * 2 + i) % 2 === 0;
      this.world.shipMats[i].color.setHex(on ? 0xff4a2a : 0x3a120a);
    }
    for (let i = 0; i < this.world.lanternMats.length; i++) {
      this.world.lanternMats[i].emissiveIntensity =
        1.05 + Math.sin(this.time * 12.7 + i * 9.3) * 0.22 + (Math.random() - 0.5) * 0.12;
    }

    /* wheat breeze */
    for (let i = 0; i < this.world.wheat.length; i++)
      this.world.wheat[i].rotation.z =
        Math.sin(this.time * 1.4 + i * 2.2) * 0.035 +
        Math.sin(this.time * 3.7 + i) * 0.008;

    /* aurora drift */
    this.world.auroraMat.opacity = 0.38 + 0.18 * Math.sin(this.time * 0.37);
    if (this.world.auroraMat.map) this.world.auroraMat.map.offset.x += dt * 0.006;

    /* fog banks */
    for (const fb of this.world.fogBanks) {
      fb.sprite.position.x += fb.speed * dt;
      if (fb.sprite.position.x > 138) fb.sprite.position.x = -138;
    }

    /* graveyard wisps */
    for (let i = 0; i < this.world.wisps.length; i++) {
      const w = this.world.wisps[i];
      w.position.y = (w.userData.baseY as number) + Math.sin(this.time * 1.6 + i * 2.4) * 0.45;
      w.position.x = (w.userData.baseX as number) + Math.sin(this.time * 0.7 + i * 3.1) * 0.7;
      (w.material as THREE.SpriteMaterial).opacity =
        0.32 + 0.25 * Math.sin(this.time * 2.2 + i * 1.7);
    }

    /* torches */
    for (let i = 0; i < this.world.torchMats.length; i++)
      this.world.torchMats[i].emissiveIntensity =
        1.4 + Math.sin(this.time * 14 + i * 7) * 0.5 + (Math.random() - 0.5) * 0.4;
    for (let i = 0; i < this.world.torchLights.length; i++)
      this.world.torchLights[i].intensity =
        13 + Math.sin(this.time * 11 + i * 5) * 4 + Math.random() * 3;

    /* pond shimmer */
    this.world.pondMat.opacity = 0.86 + 0.08 * Math.sin(this.time * 1.8);

    /* smoke from the burning farmhouse */
    this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = 0.4;
      for (const s of this.world.smokeSpots)
        this.particles.burst(s, {
          count: 2,
          colors: [0x3a3a38, 0x55524c, 0x2a2824],
          speed: 1.1,
          size: 0.55,
          life: 2.8,
          grav: -1.4,
          up: 1.2,
          drag: 0.35,
        });
    }

    /* shooting stars */
    this.starT -= dt;
    if (this.starT <= 0) {
      this.starT = 7 + Math.random() * 9;
      const a = Math.random() * Math.PI * 2;
      tmpV1.set(Math.cos(a) * 150, 85 + Math.random() * 45, Math.sin(a) * 150);
      this.particles.burst(tmpV1, {
        count: 6,
        colors: [0xd8ffe8, 0x9fd8b0],
        speed: 26,
        size: 0.5,
        life: 0.7,
        grav: 0,
        up: 0,
        drag: 0,
      });
    }

    /* twinkle layer */
    this.world.starsTwinkle.opacity = 0.55 + Math.sin(this.time * 2.7) * 0.4;

    /* drifting cloud banks */
    for (const cl of this.world.clouds) {
      cl.ang += cl.speed * dt;
      cl.sprite.position.set(
        Math.cos(cl.ang) * cl.radius,
        cl.baseY + Math.sin(this.time * 0.2 + cl.ang * 3) * 2,
        Math.sin(cl.ang) * cl.radius
      );
    }

    /* scout drones patrolling the far sky */
    for (let i = 0; i < this.world.scouts.length; i++) {
      const sc = this.world.scouts[i];
      sc.ang += sc.speed * dt;
      const x = Math.cos(sc.ang) * sc.radius;
      const z = Math.sin(sc.ang) * sc.radius;
      sc.mesh.position.set(x, sc.h + Math.sin(this.time * 0.8 + i * 2) * 3, z);
      sc.mesh.rotation.y = -sc.ang - Math.PI / 2;
      sc.mesh.rotation.z = Math.sin(sc.ang) * 0.12;
      sc.tip.color.setHex(Math.floor(this.time * 3 + i) % 2 === 0 ? 0xff4a2a : 0x3a120a);
    }

    /* bats circling the moon */
    for (let i = 0; i < this.world.bats.length; i++) {
      const b = this.world.bats[i];
      b.ang += b.speed * dt;
      const x = this.world.moonPos.x + Math.cos(b.ang) * b.radius;
      const z = this.world.moonPos.z + Math.sin(b.ang) * b.radius;
      b.group.position.set(x, b.h + Math.sin(this.time * 1.3 + i * 2) * 4, z);
      b.group.rotation.y = -b.ang - Math.PI / 2;
      const flap = Math.sin(this.time * 16 + b.flap) * 0.85;
      b.wingL.rotation.y = flap;
      b.wingR.rotation.y = -flap;
    }

    /* fireflies */
    for (let i = 0; i < this.world.fireflies.length; i++) {
      const f = this.world.fireflies[i];
      f.position.y =
        (f.userData.baseY as number) + Math.sin(this.time * 1.1 + i * 1.9) * 0.4;
      f.position.x =
        (f.userData.baseX as number) + Math.sin(this.time * 0.5 + i * 2.7) * 0.8;
      (f.material as THREE.SpriteMaterial).opacity =
        0.18 + 0.4 * Math.max(0, Math.sin(this.time * 2.4 + i * 3.3));
    }
  }

  private updateSaucer(dt: number): void {
    if (this.state === "paused") {
      this.sfx.humLevel(0);
      return;
    }
    this.titleDropT = Math.max(0, this.titleDropT - dt);
    const sapi: SaucerApi = {
      time: this.time,
      playerPos: this.yaw.position,
      obstacles: this.world.obstacles,
      wave: this.wave,
      wantKind: (): EnemyKind | null => {
        if (this.state === "title") {
          if (this.titleDropT > 0 || this.enemies.length >= 6) return null;
          this.titleDropT = 3.4;
          return "spitter";
        }
        if (this.state !== "playing") return null;
        if (this.intermission || this.spawnQueue <= 0) return null;
        if (this.enemies.length >= 22) return null;
        const w = this.wave;
        const r = Math.random();
        if (w >= 3 && r < Math.min(0.3, 0.1 + w * 0.015)) return "goliath";
        if (w >= 2 && r < 0.45) return "spitter";
        return "ravager";
      },
      deploy: (kind, x, z) => this.deployAlien(kind, x, z),
    };
    this.saucer.update(dt, sapi);
    this.sfx.humLevel(this.saucer.beamOn ? 1 : this.saucer.moving ? 0.35 : 0.16);
    if (this.saucer.beamOn && !this.prevBeam) this.sfx.beam();
    this.prevBeam = this.saucer.beamOn;
  }

  private updateAttract(dt: number): void {
    this.attractT += dt;
    const a = this.attractT * 0.11;
    this.yaw.position.set(Math.cos(a) * 26, 7.5 + Math.sin(this.attractT * 0.05) * 2, Math.sin(a) * 26);
    this.yaw.rotation.y = -a + Math.PI;
    this.pitch.rotation.x = -0.22;
    this.updateEnemies(dt);
  }

  private updatePlaying(dt: number): void {
    this.playT += dt;

    /* ---- movement ---- */
    const sprint = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const speed = sprint ? 11.5 : 7.5;
    let fwd = 0;
    let str = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) fwd += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) fwd -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) str += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) str -= 1;
    const sy = Math.sin(this.yaw.rotation.y);
    const cy = Math.cos(this.yaw.rotation.y);
    const wishX = (-sy * fwd + cy * str) * speed;
    const wishZ = (-cy * fwd - sy * str) * speed;
    const blend = 1 - Math.exp(-13 * dt);
    this.vel.x += (wishX - this.vel.x) * blend;
    this.vel.z += (wishZ - this.vel.z) * blend;

    this.yaw.position.x += this.vel.x * dt;
    this.yaw.position.z += this.vel.z * dt;

    if ((this.keys.has("Space")) && this.onGround) {
      this.vy = 8.4;
      this.onGround = false;
    }
    this.vy -= 24 * dt;
    this.yaw.position.y += this.vy * dt;
    if (this.yaw.position.y <= 1.7) {
      const impact = this.vy;
      this.yaw.position.y = 1.7;
      this.vy = 0;
      this.onGround = true;
      if (impact < -9) {
        tmpV1.copy(this.yaw.position);
        tmpV1.y = 0.15;
        this.particles.burst(tmpV1, {
          count: 8,
          colors: [0x4a4436, 0x3a3320, 0x57503f],
          speed: 2.4,
          size: 0.1,
          life: 0.45,
          grav: 3,
          up: 0.3,
          drag: 2,
        });
        this.sfx.step();
      }
    }

    const resolved = collideCircle(
      this.yaw.position.x,
      this.yaw.position.z,
      0.7,
      this.world.obstacles
    );
    this.yaw.position.x = THREE.MathUtils.clamp(resolved.x, -93, 93);
    this.yaw.position.z = THREE.MathUtils.clamp(resolved.z, -93, 93);

    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    const moving = hSpeed > 1.2 && this.onGround;
    this.walkT += dt * (sprint ? 13 : 9.5) * Math.min(1, hSpeed / 7.5);
    const bobAmp = moving ? 1 : 0;
    this.camera.position.y = Math.sin(this.walkT) * 0.055 * bobAmp;
    this.camera.position.x = Math.cos(this.walkT * 0.5) * 0.038 * bobAmp;

    if (moving) {
      this.stepAcc += hSpeed * dt;
      if (this.stepAcc > 2.4) {
        this.stepAcc = 0;
        this.sfx.step();
        tmpV1.copy(this.yaw.position);
        tmpV1.y = 0.12;
        this.particles.burst(tmpV1, {
          count: 2,
          colors: [0x4a4436, 0x3a3320],
          speed: 0.7,
          size: 0.07,
          life: 0.35,
          grav: 1,
          up: 0.25,
          drag: 2,
        });
      }
    }

    /* ---- weapon timers ---- */
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.recoil = Math.max(0, this.recoil - dt * 9);
    this.kick *= Math.exp(-10 * dt);
    this.camera.rotation.x = this.kick;

    if (this.reloading) {
      const def = WEAPONS[this.slot];
      this.reloadT -= dt;
      if (!this.reloadSnd && this.reloadT < def.reloadTime * 0.45) {
        this.reloadSnd = true;
        this.sfx.reload(1);
      }
      if (this.reloadT <= 0) {
        const a = this.ammoArr[this.slot];
        const take = Math.min(def.mag - a.ammo, a.reserve);
        a.ammo += take;
        a.reserve -= take;
        this.reloading = false;
        this.sfx.reload(2);
        this.pushHud();
      }
    }

    if (this.mouseDown && WEAPONS[this.slot].auto) this.tryFire();

    /* ---- feel timers ---- */
    this.bloom *= Math.exp(-6.5 * dt);
    this.swapT = Math.min(1, this.swapT + dt * 4.2);
    this.meleeCd = Math.max(0, this.meleeCd - dt);
    this.meleeT = Math.max(0, this.meleeT - dt * 4);
    if (this.streakT > 0) {
      this.streakT -= dt;
      if (this.streakT <= 0) this.streak = 0;
    }
    const sb = 1 - Math.exp(-14 * dt);
    this.swayX += (this.swayTX - this.swayX) * sb;
    this.swayY += (this.swayTY - this.swayY) * sb;
    this.swayTX *= Math.exp(-9 * dt);
    this.swayTY *= Math.exp(-9 * dt);

    /* ---- viewmodel anim ---- */
    const vm = this.viewmodels[this.slot];
    const def = WEAPONS[this.slot];
    let dip = 0;
    if (this.reloading)
      dip = Math.sin((1 - this.reloadT / def.reloadTime) * Math.PI);
    const swap = 1 - this.swapT;
    const thrust = Math.sin(this.meleeT * Math.PI);
    const idleX = Math.sin(this.time * 1.1) * 0.005 * (1 - bobAmp);
    const idleY = Math.cos(this.time * 0.87) * 0.005 * (1 - bobAmp);
    const sprintDip = sprint && moving ? 0.055 : 0;
    vm.group.position.set(
      0.34 +
        Math.cos(this.walkT * 0.5) * 0.012 * bobAmp +
        this.swayX * 0.6 + idleX,
      -0.32 +
        Math.sin(this.walkT) * 0.016 * bobAmp -
        dip * 0.2 -
        swap * 0.22 -
        sprintDip +
        this.swayY * 0.5 + idleY,
      -0.55 + this.recoil * 0.1 + swap * 0.16 - thrust * 0.28
    );
    vm.group.rotation.x =
      this.kick * 1.5 + this.recoil * 0.1 + dip * 0.95 - thrust * 0.45 + swap * 0.7;
    vm.group.rotation.y = -0.04 + this.swayX * 2.2 - thrust * 0.12;
    vm.group.rotation.z =
      this.swayY * 1.6 + dip * 0.55 + Math.sin(this.walkT) * 0.008 * bobAmp;

    /* ---- enemies, projectiles, pickups ---- */
    this.updateEnemies(dt);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.kind === "rocket") {
        /* slight corkscrew drift + spin + exhaust trail */
        p.vel.applyAxisAngle(p.swirlAxis, p.swirlRate * dt);
        p.mesh.rotateY(dt * 22);
        p.trailT -= dt;
        if (p.trailT <= 0) {
          p.trailT = 0.028;
          tmpV3.copy(p.pos).addScaledVector(tmpV2.copy(p.vel).normalize(), -0.35);
          this.particles.burst(tmpV3, {
            count: 1,
            colors: [0x9aa5a0, 0x58e83c, 0xffa050],
            speed: 0.9,
            size: 0.09,
            life: 0.38,
            grav: -1.2,
            up: 0.1,
            drag: 2.2,
          });
        }
      }
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.kind === "rocket") {
        p.mesh.quaternion.setFromUnitVectors(
          UP_AXIS,
          tmpV1.copy(p.vel).normalize()
        );
      } else {
        p.mesh.rotation.x += dt * 9;
      }
      let boom = p.life <= 0;
      if (!boom && p.pos.y <= 0.25) boom = true;
      if (!boom && hitsObstacle(p.pos.x, p.pos.z, this.world.obstacles)) boom = true;
      if (!boom && p.kind === "plasma") {
        if (p.pos.distanceTo(this.yaw.position) < 1.0) {
          this.damagePlayer(p.dmg);
          boom = true;
        }
      }
      if (!boom && p.kind === "rocket") {
        for (const e of this.enemies) {
          if (!e.spawned || e.dead) continue;
          tmpV1.copy(e.group.position);
          tmpV1.y += this.kind_height(e.kind) * 0.5;
          if (p.pos.distanceTo(tmpV1) < e.radius + 0.45) {
            boom = true;
            break;
          }
        }
      }
      if (boom) {
        this.projectiles.splice(i, 1);
        this.explode(p);
      }
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.t += dt;
      pk.group.rotation.y += dt * 2.2;
      pk.group.position.y = 0.8 + Math.sin(pk.t * 2.4) * 0.15;
      const s = 1 + Math.sin(pk.t * 4) * 0.15;
      pk.ring.scale.setScalar(s);
      if (pk.group.position.distanceTo(this.yaw.position) < 1.6) {
        this.pickups.splice(i, 1);
        this.scene.remove(pk.group);
        if (pk.kind === "health") {
          this.hp = Math.min(100, this.hp + 35);
          this.hooks.onToast("+35 VITALS — CIDER AND BANDAGES");
          this.sfx.pickupHealth();
        } else {
          for (let wI = 0; wI < WEAPONS.length; wI++)
            this.ammoArr[wI].reserve += WEAPONS[wI].reservePerKeg;
          this.hooks.onToast("POWDER RESTOCKED — ALL ARMS");
          this.sfx.pickupPowder();
        }
        this.pushHud();
      }
    }

    /* ---- waves (the saucer drains the spawn queue on its own schedule) ---- */
    if (this.intermission) {
      this.interT -= dt;
      if (this.interT <= 0) this.beginWave(this.wave + 1);
    } else if (this.spawnQueue <= 0 && this.enemies.length === 0) {
      this.waveCleared();
    }

    /* ---- shake & hud ---- */
    if (this.shake > 0.003) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.16;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.12;
      this.shake *= Math.exp(-5.5 * dt);
    }
    this.hudT += dt;
    if (this.hudT >= 0.1) {
      this.hudT = 0;
      this.pushHud();
    }
  }

  private updateEnemies(dt: number): void {
    const api: EnemyApi = {
      playerPos: this.yaw.position,
      time: this.time,
      obstacles: this.world.obstacles,
      damagePlayer: (d) => this.damagePlayer(d),
      spit: (from, dir) => this.spawnPlasma(from, dir),
      screenShake: (a) => {
        this.shake = Math.min(1.3, this.shake + a);
      },
      landed: (pos, heavy) => {
        this.particles.burst(pos.clone().setY(0.3), {
          count: heavy ? 20 : 11,
          colors: [0x6b6152, 0x4a4436, 0x58e83c],
          speed: heavy ? 6 : 3.4,
          size: 0.14,
          life: 0.5,
          up: 0.55,
        });
        this.sfx.thud();
        if (heavy) this.shake = Math.min(1.3, this.shake + 0.4);
      },
      sfxCue: (cue) => {
        if (cue === "warn") this.sfx.spitWarn();
        else this.sfx.roar();
      },
    };
    for (const e of [...this.enemies]) e.update(dt, api);
    /* sweep finished death animations */
    for (const e of [...this.enemies]) {
      if (e.gone) {
        this.scene.remove(e.group);
        this.enemies.splice(this.enemies.indexOf(e), 1);
      }
    }
    /* separation */
    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i].group.position;
        const b = this.enemies[j].group.position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const min = this.enemies[i].radius + this.enemies[j].radius;
        if (d < min && d > 0.001) {
          const push = (min - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }
  }

  private resize(): void {
    const aspect = Math.max(0.5, window.innerWidth / Math.max(1, window.innerHeight));
    const ih = 360;
    const iw = Math.min(780, Math.round(ih * aspect));
    this.renderer.setSize(iw, ih, false);
    this.camera.aspect = iw / ih;
    this.camera.updateProjectionMatrix();
    snapUniform.value.set(iw * 0.55, ih * 0.55);
  }

  private pushHud(): void {
    const def = WEAPONS[this.slot];
    const a = this.ammoArr[this.slot];
    this.hooks.onHud({
      hp: Math.ceil(this.hp),
      maxHp: 100,
      slot: this.slot,
      weaponName: def.name,
      ammo: a.ammo,
      magSize: def.mag,
      reserve: a.reserve,
      reloading: this.reloading,
      unlocked: [...this.unlocked],
      wave: this.wave,
      remaining: this.spawnQueue + this.enemies.length,
      score: this.score,
      kills: this.kills,
      intermission: this.intermission,
      bloom: this.bloom,
      streak: this.streak,
      streakMult: Math.min(3, 1 + (this.streak - 1) * 0.25),
    });
  }
}
