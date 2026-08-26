import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Game,
  type FinalStats,
  type GameState,
  type HudState,
} from "./game/engine";

const DEFAULT_HUD: HudState = {
  hp: 100,
  maxHp: 100,
  slot: 0,
  weaponName: "OLD IRONSIDE MUSKET",
  ammo: 8,
  magSize: 8,
  reserve: 48,
  reloading: false,
  unlocked: [true, false, false],
  wave: 0,
  remaining: 0,
  score: 0,
  kills: 0,
  intermission: true,
  bloom: 0,
  streak: 0,
  streakMult: 1,
};

/* ---------- inline iconography ---------- */
const AlienIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M12 2C6.5 2 3 6.6 3 11.5c0 4.2 3 8 5.4 9.7.6.4 1.2.8 1.8.8h3.6c.6 0 1.2-.4 1.8-.8C18 19.5 21 15.7 21 11.5 21 6.6 17.5 2 12 2Zm-4.4 12c-1.4 0-2.6-1.5-2.6-3.3S6.2 7.5 7.6 7.5s2.6 1.4 2.6 3.2S9 14 7.6 14Zm8.8 0c-1.4 0-2.6-1.6-2.6-3.3s1.2-3.2 2.6-3.2 2.6 1.5 2.6 3.2S17.8 14 16.4 14Z" />
  </svg>
);
const KegIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M6 3h12l1 3v12l-1 3H6l-1-3V6l1-3Zm2 4v10h8V7H8Zm3-6h2v3h-2V1Z" />
  </svg>
);
const CrossIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7V2Z" />
  </svg>
);
const LockIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M6 10V8a6 6 0 1 1 12 0v2h1v12H5V10h1Zm2 0h8V8a4 4 0 0 0-8 0v2Z" />
  </svg>
);

const Kbd = ({ children }: { children: ReactNode }) => (
  <span className="inline-block min-w-[1.9rem] border border-brass/50 bg-black/40 px-1.5 py-0.5 text-center text-[11px] font-semibold text-brass">
    {children}
  </span>
);

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/* ==================================================================== */

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [state, setState] = useState<GameState>("title");
  const [hud, setHud] = useState<HudState>(DEFAULT_HUD);
  const [banner, setBanner] = useState<{ t: string; s: string; key: number } | null>(null);
  const [hitmark, setHitmark] = useState<{
    kill: boolean;
    crit: boolean;
    key: number;
  } | null>(null);
  const [hurtKey, setHurtKey] = useState(0);
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const [stats, setStats] = useState<FinalStats | null>(null);
  const keyCounter = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new Game(canvas, {
      onHud: setHud,
      onState: (s) => {
        setState(s);
        if (s === "gameover" && gameRef.current)
          setStats(gameRef.current.getFinalStats());
      },
      onBanner: (t, s) =>
        setBanner({ t, s, key: ++keyCounter.current }),
      onHitmarker: (kill, crit) =>
        setHitmark({ kill, crit, key: ++keyCounter.current }),
      onHurt: () => setHurtKey(++keyCounter.current),
      onToast: (text) => setToast({ text, key: ++keyCounter.current }),
    });
    gameRef.current = game;
    return () => game.dispose();
  }, []);

  const inCombat = state === "playing" || state === "paused";
  const hpPct = hud.hp / hud.maxHp;

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-night font-hud">
      <canvas ref={canvasRef} className="game-canvas absolute inset-0" />

      {/* ============================ HUD ============================ */}
      {inCombat && (
        <div className="hud-flicker pointer-events-none absolute inset-0 z-20">
          {/* crosshair */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <svg
              width="34"
              height="34"
              viewBox="0 0 34 34"
              style={{
                transform: `scale(${1 + hud.bloom * 0.85})`,
                transition: "transform 60ms linear",
              }}
            >
              <g stroke="#d8a648" strokeWidth="2" opacity="0.9">
                <line x1="17" y1="4" x2="17" y2="12" />
                <line x1="17" y1="22" x2="17" y2="30" />
                <line x1="4" y1="17" x2="12" y2="17" />
                <line x1="22" y1="17" x2="30" y2="17" />
              </g>
              <circle cx="17" cy="17" r="1.6" fill="#d8a648" />
            </svg>
            {hitmark && (
              <div
                key={hitmark.key}
                className="hitmark-pop absolute left-1/2 top-1/2 -ml-[9px] -mt-[9px]"
              >
                <svg width="18" height="18" viewBox="0 0 18 18">
                  <g
                    stroke={
                      hitmark.crit
                        ? "#ffe98a"
                        : hitmark.kill
                          ? "#ff4a2a"
                          : "#ffffff"
                    }
                    strokeWidth={hitmark.crit ? 3.2 : 2.6}
                  >
                    <line x1="2" y1="2" x2="7" y2="7" />
                    <line x1="16" y1="2" x2="11" y2="7" />
                    <line x1="2" y1="16" x2="7" y2="11" />
                    <line x1="16" y1="16" x2="11" y2="11" />
                  </g>
                </svg>
              </div>
            )}
            {hud.streak >= 2 && (
              <div
                key={`streak-${hud.streak}`}
                className="toast-in absolute left-1/2 top-9 -translate-x-1/2 whitespace-nowrap text-center"
              >
                <span className="crt-text font-display text-[15px] tracking-[0.18em] text-ichor">
                  FUSILLADE ×{hud.streak}
                </span>
                <span className="ml-2 text-[11px] font-bold tracking-[0.2em] text-brass">
                  BOUNTY ×{hud.streakMult.toFixed(2)}
                </span>
              </div>
            )}
          </div>

          {/* top-left: wave */}
          <div className="absolute left-5 top-5">
            <div className="panel-cut border-l-4 border-brass bg-black/60 px-4 py-2.5">
              <div className="crt-text font-display text-[26px] leading-none text-brass">
                WAVE {hud.wave > 0 ? String(hud.wave).padStart(2, "0") : "—"}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold tracking-[0.2em] text-ichor">
                <AlienIcon className="h-4 w-4" />
                HOSTILES&nbsp;{String(hud.remaining).padStart(2, "0")}
              </div>
            </div>
            {hud.intermission && hud.wave > 0 && (
              <div className="blink mt-2 ml-1 text-[11px] font-semibold tracking-[0.25em] text-parch/70">
                NEXT WAVE INBOUND…
              </div>
            )}
          </div>

          {/* top-right: score */}
          <div className="absolute right-5 top-5 text-right">
            <div className="panel-cut border-r-4 border-blood bg-black/60 px-4 py-2.5">
              <div className="text-[10px] font-semibold tracking-[0.3em] text-parch/60">
                BOUNTY
              </div>
              <div className="crt-text font-display text-[26px] leading-none text-parch">
                {String(hud.score).padStart(6, "0")}
              </div>
              <div className="mt-1 text-[12px] font-semibold tracking-[0.2em] text-blood">
                KILLS {hud.kills}
              </div>
            </div>
          </div>

          {/* bottom-left: vitals */}
          <div className="absolute bottom-5 left-5">
            <div className="panel-cut border-l-4 border-blood bg-black/60 px-4 py-3">
              <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.3em] text-parch/70">
                <CrossIcon
                  className={`h-3.5 w-3.5 ${hpPct < 0.3 ? "text-blood" : "text-parch/70"}`}
                />
                VITALS
              </div>
              <div className="mt-1.5 flex items-end gap-3">
                <div className="flex gap-[3px]">
                  {Array.from({ length: 20 }).map((_, i) => {
                    const on = i / 20 < hpPct;
                    const crit = hpPct < 0.3;
                    return (
                      <div
                        key={i}
                        className={`h-4 w-[7px] skew-x-[-12deg] ${
                          on
                            ? crit
                              ? "bg-blood"
                              : i / 20 < 0.6
                                ? "bg-brass"
                                : "bg-ichor"
                            : "bg-white/10"
                        }`}
                      />
                    );
                  })}
                </div>
                <div
                  className={`crt-text pb-0.5 font-display text-xl leading-none ${
                    hpPct < 0.3 ? "text-blood" : "text-parch"
                  }`}
                >
                  {hud.hp}
                </div>
              </div>
            </div>
          </div>

          {/* bottom-right: armament */}
          <div className="absolute bottom-5 right-5 text-right">
            <div className="panel-cut border-r-4 border-brass bg-black/60 px-4 py-3">
              <div className="text-[11px] font-semibold tracking-[0.22em] text-brass">
                {hud.weaponName}
              </div>
              <div className="mt-0.5 flex items-baseline justify-end gap-2">
                <div
                  className={`crt-text font-display text-[34px] leading-none ${
                    hud.ammo === 0 ? "text-blood" : "text-parch"
                  }`}
                >
                  {String(hud.ammo).padStart(2, "0")}
                </div>
                <div className="flex items-center gap-1 text-[13px] font-semibold text-parch/60">
                  <KegIcon className="h-3.5 w-3.5 text-brassdim" />
                  {hud.reserve}
                </div>
              </div>
              {hud.reloading ? (
                <div className="blink mt-1 text-[11px] font-bold tracking-[0.3em] text-blood">
                  RAMMING POWDER…
                </div>
              ) : (
                <div className="mt-1 flex justify-end gap-1.5">
                  {hud.unlocked.map((u, i) => (
                    <div
                      key={i}
                      className={`flex h-6 w-6 items-center justify-center border text-[11px] font-bold ${
                        i === hud.slot
                          ? "border-brass bg-brass/20 text-brass"
                          : u
                            ? "border-parch/30 text-parch/50"
                            : "border-white/10 text-white/20"
                      }`}
                    >
                      {u ? i + 1 : <LockIcon className="h-3 w-3" />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* toast */}
          {toast && (
            <div
              key={toast.key}
              className="toast-in absolute bottom-28 left-1/2 -translate-x-1/2 border border-brass/50 bg-black/70 px-4 py-1.5 text-[13px] font-semibold tracking-[0.2em] text-brass"
            >
              {toast.text}
            </div>
          )}

          {/* hurt flash + crit pulse */}
          {hurtKey > 0 && (
            <div key={hurtKey} className="hurt-flash absolute inset-0" />
          )}
          {hpPct < 0.3 && <div className="pulse-crit absolute inset-0" />}
        </div>
      )}

      {/* banner */}
      {inCombat && banner && (
        <div
          key={banner.key}
          className="banner-slam pointer-events-none absolute inset-x-0 top-[26%] z-30 text-center"
        >
          <div className="crt-text font-display text-6xl text-brass md:text-7xl">
            {banner.t}
          </div>
          <div className="mt-2 text-sm font-semibold tracking-[0.45em] text-ichor">
            {banner.s}
          </div>
        </div>
      )}

      {/* ========================== TITLE ========================== */}
      {state === "title" && (
        <div className="absolute inset-0 z-30 flex">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-night via-night/70 to-transparent" />
          <div className="relative flex h-full w-full flex-col justify-between p-8 md:p-12">
            {/* terminal boot line */}
            <div className="text-[11px] font-semibold leading-relaxed tracking-[0.2em] text-ichor/80">
              <div>COLONIAL DEFENSE TERMINAL v1.76 — LINK ESTABLISHED</div>
              <div className="text-blood/90">
                THREAT ASSESSMENT: XENOCLASS HORDE // SEVERITY MAXIMUM
                <span className="blink ml-1 inline-block h-3 w-2 translate-y-0.5 bg-ichor" />
              </div>
            </div>

            <div className="flex items-end justify-between gap-8">
              {/* left: identity + deploy */}
              <div className="max-w-2xl">
                <div className="mb-3 flex items-center gap-3">
                  <div className="h-[3px] w-16 bg-blood" />
                  <div className="text-[13px] font-bold tracking-[0.4em] text-blood">
                    THE NIGHT THE SKIES FELL
                  </div>
                </div>
                <h1 className="crt-text font-display text-[17vw] leading-[0.85] text-brass md:text-[110px]">
                  MINUTE<span className="text-parch">MEN</span>
                </h1>
                <div className="mt-1 font-display text-xl tracking-[0.3em] text-ichor md:text-2xl">
                  XENO PURGE &rsquo;76
                </div>
                <p className="mt-5 max-w-md text-[14px] leading-relaxed text-parch/85">
                  The saucers crossed the moon over Lexington Colony at midnight,
                  and the things they drop don&rsquo;t parley. You are the last
                  minuteman on the green — musket blessed, powder enhanced,
                  bayonet hungry. Hold the homestead until there is nothing left
                  to shoot.
                </p>
                <div className="pointer-events-auto mt-7 flex items-center gap-5">
                  <button
                    onClick={() => gameRef.current?.startGame()}
                    className="btn-colonial bg-blood px-12 py-4 font-display text-2xl tracking-[0.15em] text-parch shadow-[0_0_34px_rgba(194,47,33,0.45)]"
                  >
                    DEPLOY
                  </button>
                  <div className="text-[11px] font-semibold leading-relaxed tracking-[0.2em] text-parch/50">
                    MOUSE-LOCK &amp; AUDIO
                    <br />
                    ENGAGE ON DEPLOY
                  </div>
                </div>
              </div>

              {/* right: field manual */}
              <div className="pointer-events-auto hidden w-[300px] shrink-0 border border-brass/30 bg-black/55 p-5 lg:block">
                <div className="font-display text-sm tracking-[0.25em] text-brass">
                  FIELD MANUAL
                </div>
                <div className="mt-3 space-y-2 text-[12px] text-parch/80">
                  <div className="flex items-center justify-between gap-2">
                    <span>MOVE</span>
                    <span className="space-x-1">
                      <Kbd>W</Kbd>
                      <Kbd>A</Kbd>
                      <Kbd>S</Kbd>
                      <Kbd>D</Kbd>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>AIM / FIRE</span>
                    <span className="space-x-1">
                      <Kbd>MOUSE</Kbd>
                      <Kbd>LMB</Kbd>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>RAM POWDER</span>
                    <Kbd>R</Kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>BAYONET LUNGE</span>
                    <Kbd>RMB</Kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>ARMS 1–3 / WHEEL</span>
                    <span className="space-x-1">
                      <Kbd>1</Kbd>
                      <Kbd>2</Kbd>
                      <Kbd>3</Kbd>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>SPRINT / VAULT</span>
                    <span className="space-x-1">
                      <Kbd>SHIFT</Kbd>
                      <Kbd>SPACE</Kbd>
                    </span>
                  </div>
                </div>
                <div className="mt-4 border-t border-brass/25 pt-3">
                  <div className="text-[10px] font-bold tracking-[0.3em] text-blood">
                    KNOWN HOSTILES
                  </div>
                  <div className="mt-2 space-y-1.5 text-[11px] text-parch/75">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 bg-ichor" /> RAVAGER — fast, claws
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 bg-[#2f9e74]" /> SPITTER — acid at
                      range
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 bg-[#3c7a33]" /> GOLIATH — do not
                      hug
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-end justify-between text-[10px] font-semibold tracking-[0.25em] text-parch/40">
              <div>480i INTERLACED BROADCAST — PS2-COMPATIBLE SIGNAL</div>
              <div className="hidden md:block">
                ENHANCED ORDNANCE: TUBE-FED MUSKETRY &amp; POCKET MORTARS
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================== PAUSE ========================== */}
      {state === "paused" && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-night/80">
          <div className="panel-cut w-[380px] border border-brass/35 bg-black/70 p-8 text-center">
            <div className="crt-text font-display text-5xl text-brass">
              STAND DOWN
            </div>
            <div className="mt-2 text-[12px] font-semibold tracking-[0.35em] text-parch/60">
              THE HORDE WAITS FOR NO ONE
            </div>
            <div className="mt-7 flex flex-col gap-3">
              <button
                onClick={() => gameRef.current?.resumeGame()}
                className="btn-colonial bg-brass px-6 py-3 font-display text-lg tracking-[0.12em] text-night"
              >
                RESUME POST
              </button>
              <button
                onClick={() => gameRef.current?.quitToTitle()}
                className="btn-colonial border border-blood/70 bg-blood/15 px-6 py-3 font-display text-lg tracking-[0.12em] text-blood"
              >
                ABANDON COLONY
              </button>
            </div>
            <div className="mt-6 text-[11px] leading-relaxed text-parch/50">
              <Kbd>W</Kbd> <Kbd>A</Kbd> <Kbd>S</Kbd> <Kbd>D</Kbd> move ·{" "}
              <Kbd>R</Kbd> reload · <Kbd>RMB</Kbd> bayonet · <Kbd>1-3</Kbd> arms ·{" "}
              <Kbd>ESC</Kbd> pause
            </div>
          </div>
        </div>
      )}

      {/* ========================= GAME OVER ========================= */}
      {state === "gameover" && stats && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-b from-[#1a0705]/90 via-night/85 to-night/95">
          <div className="w-[480px] max-w-[92vw] p-6">
            <div className="flex items-center gap-3">
              <div className="h-[3px] w-14 bg-blood" />
              <div className="text-[12px] font-bold tracking-[0.4em] text-blood">
                DISPATCH FROM LEXINGTON GREEN
              </div>
            </div>
            <div className="crt-text mt-2 font-display text-[92px] leading-none text-blood">
              K.I.A.
            </div>
            <div className="mt-1 font-display text-xl tracking-[0.22em] text-parch/90">
              THE GREEN HAS FALLEN
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-parch/70">
              Your powder is spent and the saucers keep circling. But every xeno
              carcass on the green bought the colony another minute — and
              minutes are what minutemen are made of.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-px border border-brass/25 bg-brass/25">
              {[
                ["FINAL BOUNTY", String(stats.score).padStart(6, "0")],
                ["XENOS SLAIN", String(stats.kills)],
                ["WAVE REACHED", String(stats.wave)],
                ["ACCURACY", `${stats.accuracy}%`],
              ].map(([label, value]) => (
                <div key={label} className="bg-black/75 px-5 py-4">
                  <div className="text-[10px] font-semibold tracking-[0.3em] text-parch/55">
                    {label}
                  </div>
                  <div className="crt-text mt-1 font-display text-3xl text-brass">
                    {value}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2 text-right text-[11px] font-semibold tracking-[0.25em] text-parch/50">
              TIME ON THE GREEN — {fmtTime(stats.time)}
            </div>

            <div className="mt-6 flex gap-4">
              <button
                onClick={() => gameRef.current?.startGame()}
                className="btn-colonial flex-1 bg-blood px-6 py-3.5 font-display text-xl tracking-[0.12em] text-parch"
              >
                RE-DEPLOY
              </button>
              <button
                onClick={() => gameRef.current?.quitToTitle()}
                className="btn-colonial border border-brass/50 bg-brass/10 px-6 py-3.5 font-display text-xl tracking-[0.12em] text-brass"
              >
                FALL BACK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================== CRT / PS2 POST ====================== */}
      <div className="scanlines pointer-events-none absolute inset-0 z-40" />
      <div className="scanroll z-40" />
      <div className="noise pointer-events-none absolute inset-0 z-40" />
      <div className="vignette pointer-events-none absolute inset-0 z-40" />
    </div>
  );
}
