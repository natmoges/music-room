"use client";

/*
  NatFromThisPlanet. The planet from the portfolio, Accretion and the Pro Page hero: a dark
  core, a glowing rim, scanline bands, one satellite on its orbit. Tune a beat and the planet
  turns out to be a record: grooves come up, the beat's artwork becomes the label, and it
  turns at 23 RPM while the preview plays, the same as my vinyl, and stops when it stops. The
  small planets from the vinyl art ride the orbit: a violet one, a ringed blue one, a red one and
  a green comet with its tail. Touch the planet and you jump to a random beat.
*/
import { type MutableRefObject, useEffect, useRef, useState } from "react";
import styles from "./Planet.module.css";

/*
  The planet listens. While a preview plays it reads the low end (where the 808 and the kick
  live), the middle and the top, every frame. The low end pushes the record and throws a ring
  off the rim on the hardest hits; the middle lights the orbit; the top makes the moons
  shimmer. Each band is measured against its own recent loudest, so a quiet beat still moves
  and a loud one doesn't just sit at full. Hits come up fast and fall away slow, like a meter.
  The light takes its colour from the beat's artwork when the browser lets the art be read.
  Paused: everything settles. Reduced motion: none of it moves.
*/
function useListening(wrap: MutableRefObject<HTMLDivElement | null>, analyser: MutableRefObject<AnalyserNode | null> | undefined, on: boolean) {
  useEffect(() => {
    const el = wrap.current;
    if (!el || !analyser) return;
    if (!on || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--kick", "0"); el.style.setProperty("--mid", "0"); el.style.setProperty("--high", "0");
      return;
    }
    let raf = 0;
    const peak = { low: 0.2, mid: 0.2, high: 0.2 };
    const env = { low: 0, mid: 0, high: 0 };
    let data: Uint8Array<ArrayBuffer> | null = null;
    const band = (a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += data![i]; return s / ((b - a) * 255); };
    const frame = () => {
      const node = analyser.current;
      if (node) {
        if (!data || data.length !== node.frequencyBinCount) data = new Uint8Array(node.frequencyBinCount);
        node.getByteFrequencyData(data);
        const now = { low: band(1, 4), mid: band(5, 40), high: band(40, 160) }; // ~40–170 Hz · 200 Hz–1.7 kHz · 1.7–7 kHz
        for (const k of ["low", "mid", "high"] as const) {
          peak[k] = Math.max(now[k], peak[k] * 0.995, 0.08);
          const n = Math.max(0, (now[k] / peak[k] - 0.55) / 0.45); // only the top of each band's range counts
          env[k] = n > env[k] ? n : env[k] * (k === "low" ? 0.86 : 0.92);
        }
        el.style.setProperty("--kick", env.low.toFixed(3));
        el.style.setProperty("--mid", env.mid.toFixed(3));
        el.style.setProperty("--high", env.high.toFixed(3));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); el.style.setProperty("--kick", "0"); el.style.setProperty("--mid", "0"); el.style.setProperty("--high", "0"); };
  }, [wrap, analyser, on]);
}

// The average colour of the artwork's brighter, more saturated pixels becomes the glow.
function useArtTint(wrap: MutableRefObject<HTMLDivElement | null>, art: string | null) {
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    el.style.removeProperty("--tint");
    if (!art || art === "none") return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = c.height = 24;
        const g = c.getContext("2d", { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, 24, 24);
        const px = g.getImageData(0, 0, 24, 24).data;
        let r = 0, gg = 0, b = 0, w = 0;
        for (let i = 0; i < px.length; i += 4) {
          const mx = Math.max(px[i], px[i + 1], px[i + 2]), mn = Math.min(px[i], px[i + 1], px[i + 2]);
          const weight = (mx - mn) * (mx / 255); // saturated and bright counts most
          r += px[i] * weight; gg += px[i + 1] * weight; b += px[i + 2] * weight; w += weight;
        }
        if (w > 200) el.style.setProperty("--tint", `rgb(${Math.round(r / w)} ${Math.round(gg / w)} ${Math.round(b / w)})`);
      } catch { /* the art host didn't allow reading it: keep the house teal */ }
    };
    img.src = art;
  }, [wrap, art]);
}


/*
  SAT_1's Lissajous excursion. Most of the time SAT_1 rides the orbit with the moons. Every few
  laps, at the far end of the orbit, it eases out to an empty point beyond the planet (its L2,
  the way Gaia and other observatories park beyond Earth) and traces one slow Lissajous figure
  around that point, then eases back onto the orbit at the same place, in step with the moons.
  Position and speed blend smoothly in and out, so it never jumps or turns sharply. The figure's
  path shows as a faint dotted line only while SAT_1 is out there. Time comes from the SVG's own
  clock, so hovering (which pauses the orbit) freezes the excursion too. Reduced motion: SAT_1
  stays still on the orbit.
*/
const LAP = 16;                   // seconds per orbit lap (unchanged)
const LAPS_HOME = 3;              // laps on the orbit between excursions
const LAPS_OUT = 2;               // the excursion lasts two laps, so SAT_1 rejoins where it left
const RAMP = 6;                   // seconds to ease out and to ease back in
const L2_REACH = 1.12;            // the empty point sits this far out along the long axis
const LISS = { a: 3, b: 2, ax: 26, ay: 17 }; // the figure: x = ax·sin(3τ + π/2), y = ay·sin(2τ)
const TILT = (-16 * Math.PI) / 180;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

function useSatOrbit(svg: MutableRefObject<SVGSVGElement | null>, sat: MutableRefObject<SVGGElement | null>,
  track: MutableRefObject<SVGPathElement | null>, figure: MutableRefObject<SVGGElement | null>) {
  useEffect(() => {
    const root = svg.current, craft = sat.current, path = track.current, fig = figure.current;
    if (!root || !craft || !path || !fig) return;
    const len = path.getTotalLength();
    const on = (u: number) => path.getPointAtLength((((u % 1) + 1) % 1) * len);
    // Where the orbit reaches furthest out on the right: the excursion starts and ends there.
    let uFar = 0, far = -Infinity;
    for (let i = 0; i < 400; i++) { const q = on(i / 400); if (q.x > far) { far = q.x; uFar = i / 400; } }
    const P = on(uFar), C = { x: 200, y: 200 };
    const L2 = { x: C.x + (P.x - C.x) * L2_REACH, y: C.y + (P.y - C.y) * L2_REACH };
    const liss = (tau: number) => {
      const x = LISS.ax * Math.sin(LISS.a * tau + Math.PI / 2), y = LISS.ay * Math.sin(LISS.b * tau);
      return { x: L2.x + x * Math.cos(TILT) - y * Math.sin(TILT), y: L2.y + x * Math.sin(TILT) + y * Math.cos(TILT) };
    };
    // Start the figure at its point nearest the orbit, so the hand-off is short and gentle.
    let tau0 = 0, best = Infinity;
    for (let i = 0; i < 360; i++) { const q = liss((i / 360) * 2 * Math.PI); const d = Math.hypot(q.x - P.x, q.y - P.y); if (d < best) { best = d; tau0 = (i / 360) * 2 * Math.PI; } }
    // Draw the faint figure once.
    const pts: string[] = [];
    for (let i = 0; i <= 240; i++) { const q = liss((i / 240) * 2 * Math.PI); pts.push(`${q.x.toFixed(1)},${q.y.toFixed(1)}`); }
    fig.querySelector("path")?.setAttribute("d", `M${pts.join("L")}Z`);
    fig.querySelector("[data-l2]")?.setAttribute("transform", `translate(${L2.x.toFixed(1)} ${L2.y.toFixed(1)})`);

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const place = (x: number, y: number) => craft.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    if (still) { const q = on(0.3); place(q.x, q.y); fig.style.opacity = "0"; return; }

    const home = LAPS_HOME * LAP, out = LAPS_OUT * LAP, cycle = home + out;
    // Offset the clock so an excursion begins exactly as SAT_1 reaches the far end of the orbit.
    const shift = uFar * LAP;
    let raf = 0;
    const frame = () => {
      const t = root.getCurrentTime();           // the SVG clock: stops while the orbit is paused
      const u = t / LAP;                          // same phase as the old 16 s animateMotion
      const base = on(u);
      const k = (((t - shift - home) % cycle) + cycle) % cycle; // seconds into the current excursion window
      let w = 0, tau = tau0;
      if (t - shift >= home && k < out) {
        w = smooth(k / RAMP) * smooth((out - k) / RAMP);
        tau = tau0 + (k / out) * 2 * Math.PI;   // one full figure per excursion
      }
      const q = w > 0 ? liss(tau) : base;
      place(base.x + (q.x - base.x) * w, base.y + (q.y - base.y) * w);
      fig.style.opacity = (w * 0.9).toFixed(3);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [svg, sat, track, figure]);
}

type Scratch = { grab: () => void; scrub: (s: number) => void; release: () => void; onNeedle?: (cb: ((s: number, r: number) => void) | null) => void };
type Props = {
  onJump: () => void; art: string | null; spinning?: boolean; analyser?: MutableRefObject<AnalyserNode | null>;
  rate?: number; scratch?: Scratch | null; onTune?: () => void; onToggle?: () => void;
};

// One turn of the record at 23 RPM is about 2.6 seconds of the beat.
const TURN = 60 / 23;

const PATH = "M4,200 a196,58 -16 1,0 392,0 a196,58 -16 1,0 -392,0";
const MOONS = [
  { id: "violet", hi: "#d9c2f5", lo: "#4b2a78", r: 5, dur: 24 },
  { id: "blue", hi: "#9cc9ff", lo: "#123c7a", r: 7, dur: 31, ring: true },
  { id: "red", hi: "#ff9a8f", lo: "#6e1310", r: 4, dur: 38 },
];

export default function Planet({ onJump, art, spinning = false, analyser, rate = 1, scratch = null, onTune, onToggle }: Props) {
  const orbit = useRef<SVGSVGElement>(null);
  const [satHover, setSatHover] = useState(false);
  const sat = useRef<SVGGElement>(null);
  const track = useRef<SVGPathElement>(null);
  const figure = useRef<SVGGElement>(null);
  useSatOrbit(orbit, sat, track, figure);
  const tuned = !!art;
  const wrap = useRef<HTMLDivElement>(null);
  useListening(wrap, analyser, spinning);
  useArtTint(wrap, art);

  // The hand on the record: press to brake it, drag to scratch, let go to spin back up. A quick
  // tap without a drag still jumps to a random beat. While the hand is on, the record is drawn
  // from where the needle really is, so it visibly slows, stops and turns with the hand.
  const disc = useRef<HTMLButtonElement>(null);
  const drag = useRef({ down: false, moved: false, angle: 0, turned: 0, x: 0, y: 0, t: 0, base: 0, needle0: -1 });
  const [scratching, setScratching] = useState(false);
  const angleAt = (e: React.PointerEvent) => {
    const r = disc.current!.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  };
  const currentTurn = () => {
    const g = disc.current?.querySelector(`.${styles.grooves}`);
    const m = g ? getComputedStyle(g).transform : "none";
    if (!m || m === "none") return 0;
    const v = m.match(/matrix\(([^)]+)\)/)?.[1].split(",").map(Number);
    return v ? (Math.atan2(v[1], v[0]) * 180) / Math.PI : 0;
  };
  const hold = useRef<ReturnType<typeof setTimeout> | 0>(0);
  const engaged = useRef(false);
  // The hand only takes the record after a short hold or a drag; a quick tap stays a tap.
  const engage = () => {
    if (engaged.current || !scratch) return;
    engaged.current = true;
    disc.current?.style.setProperty("--hand", `${drag.current.base}deg`);
    setScratching(true);
    scratch.onNeedle?.((sec) => {
      const d = drag.current;
      if (d.needle0 < 0) d.needle0 = sec;
      disc.current?.style.setProperty("--hand", `${d.base + ((sec - d.needle0) / TURN) * 360}deg`);
    });
    scratch.grab();
  };
  const onDown = (e: React.PointerEvent) => {
    if (!scratch || !tuned) return;
    drag.current = { down: true, moved: false, angle: angleAt(e), turned: 0, x: e.clientX, y: e.clientY, t: performance.now(), base: currentTurn(), needle0: -1 };
    engaged.current = false;
    disc.current?.setPointerCapture(e.pointerId);
    hold.current = setTimeout(engage, 180);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d.down || !scratch) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) { d.angle = angleAt(e); return; }
    d.moved = true;
    engage();
    const a = angleAt(e);
    let delta = a - d.angle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    d.angle = a;
    scratch.scrub((delta / (2 * Math.PI)) * TURN);
  };
  const onUp = () => {
    const d = drag.current;
    if (!d.down) return;
    d.down = false;
    if (hold.current) { clearTimeout(hold.current); hold.current = 0; }
    if (!engaged.current) { justScratched.current = false; return; } // a tap: the click plays or pauses
    engaged.current = false;
    scratch?.release();
    // Hand the turning back to the motor from the angle the hand left it at.
    const turn = parseFloat(disc.current?.style.getPropertyValue("--hand") || "0");
    const period = 2.6 / rate;
    disc.current?.style.setProperty("--delay", `${-(((turn % 360) + 360) % 360 / 360) * period}s`);
    setTimeout(() => scratch?.onNeedle?.(null), 600);
    setScratching(false);
    justScratched.current = true;
  };
  const justScratched = useRef(false);
  return (
    <div ref={wrap} className={`${styles.wrap} ${tuned ? styles.tuned : ""} ${spinning ? styles.spinning : ""} ${scratching ? styles.scratching : ""}`} style={{ ["--turn" as string]: `${(2.6 / rate).toFixed(3)}s` }}>
      <svg ref={orbit} className={styles.orbit} viewBox="0 0 400 400">
        <ellipse cx="200" cy="200" rx="196" ry="58" transform="rotate(-16 200 200)" />
        {/* The path SAT_1 follows (same as the moons'), and the faint Lissajous figure around the
            empty point beyond the planet, which only shows while SAT_1 is out there. */}
        <path ref={track} d={PATH} fill="none" stroke="none" />
        <g ref={figure} className={styles.figure} aria-hidden="true" style={{ opacity: 0 }}>
          <path />
          <g data-l2=""><path d="M-3,0H3M0,-3V3" /></g>
        </g>
        {/* SAT_1, the easter egg. Catch it and it takes you to a random beat. Hover it and the
            whole orbit holds still so it can be caught; it can be reached with the keyboard too. */}
        <g ref={sat} className={styles.satBtn} role="button" tabIndex={0} aria-label="SAT_1: jump to a random beat"
          onClick={onJump} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onJump(); } }}
          onPointerEnter={() => { orbit.current?.pauseAnimations(); setSatHover(true); }}
          onPointerLeave={() => { orbit.current?.unpauseAnimations(); setSatHover(false); }}
          onFocus={() => { orbit.current?.pauseAnimations(); setSatHover(true); }}
          onBlur={() => { orbit.current?.unpauseAnimations(); setSatHover(false); }}>
          <circle r="22" fill="transparent" />
          <g className={styles.satCraft} transform={`scale(${satHover ? 1.35 : 1})`}>
            {/* solar panels */}
            <rect x="-17" y="-3.5" width="10" height="7" rx="0.8" className={styles.panel} />
            <rect x="7" y="-3.5" width="10" height="7" rx="0.8" className={styles.panel} />
            <path d="M-13.7,-3.5V3.5M-10.3,-3.5V3.5M10.3,-3.5V3.5M13.7,-3.5V3.5" className={styles.panelGrid} />
            <path d="M-7,0H-4M4,0H7" className={styles.strut} />
            {/* body, dish, beacon */}
            <rect x="-4" y="-4.5" width="8" height="9" rx="1.5" className={styles.body} />
            <path d="M0,-4.5V-8M-2.6,-9.4Q0,-7 2.6,-9.4" className={styles.strut} />
            <circle cy="2" r="1.1" className={styles.beacon} />
          </g>
          <text className={styles.satTag} y="17" textAnchor="middle">{satHover ? "SAT_1 · RANDOM BEAT" : "SAT_1"}</text>
        </g>
        <defs>
          {MOONS.map((m) => (
            <radialGradient key={m.id} id={`moon-${m.id}`} cx="35%" cy="30%" r="75%">
              <stop offset="0" stopColor={m.hi} /><stop offset="1" stopColor={m.lo} />
            </radialGradient>
          ))}
          <linearGradient id="tail" x1="0" x2="1"><stop offset="0" stopColor="#7cc242" stopOpacity="0" /><stop offset="1" stopColor="#b6f07a" stopOpacity="0.85" /></linearGradient>
        </defs>
        {MOONS.map((m, i) => (
          <g key={m.id} className={styles.moon}>
            <g className={styles.shimmer}>
            {m.ring && <ellipse rx={m.r * 2} ry={m.r * 0.55} className={styles.ring} />}
            <circle r={m.r} fill={`url(#moon-${m.id})`} />
            {m.ring && <path d={`M${-m.r * 2},0 a${m.r * 2},${m.r * 0.55} 0 0,0 ${m.r * 4},0`} className={styles.ring} />}
            </g>
            <animateMotion dur={`${m.dur}s`} begin={`-${i * 7}s`} repeatCount="indefinite" path={PATH} />
          </g>
        ))}
        <g className={styles.moon}>
          <path d="M-26,0 Q-10,-3 0,0 Q-10,3 -26,0Z" fill="url(#tail)" />
          <circle r="3" fill="#d6ffb0" />
          <animateMotion dur="19s" begin="-11s" repeatCount="indefinite" rotate="auto" path={PATH} />
        </g>
      </svg>
      <button ref={disc} className={styles.planet} onClick={() => { if (justScratched.current) { justScratched.current = false; return; } if (tuned && onToggle) onToggle(); else onJump(); }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        aria-label={tuned && onToggle ? "Play or pause. Hold to brake the record, drag to scratch." : "Tune a random beat"} title={tuned && onToggle ? "Tap: play / pause · Hold: brake · Drag: scratch" : "Tune a random beat"}>
        <span className={styles.bands} />
        <span className={styles.grooves} />
        <span className={styles.label} style={art ? { backgroundImage: `url("${art}")` } : undefined}>
          <span className={styles.hole} />
        </span>
        <span className={styles.rim} />
      </button>
      <span className={styles.wave} aria-hidden="true" />
      <p className={styles.caption}>
        {tuned && onTune ? (
          <button className={styles.tuneBtn} onClick={onTune} aria-label="Open tempo and key">
            {spinning ? `NOW TURNING · ${(23 * rate).toFixed(rate === 1 ? 0 : 1)} RPM` : "TUNED"} · TEMPO / KEY
          </button>
        ) : <span>{spinning ? "NOW TURNING · 23 RPM" : tuned ? "TUNED · PRESS PLAY" : "NATFROMTHISPLANET"}</span>}
        <span>{tuned && onToggle ? "TAP: PLAY · HOLD: BRAKE · DRAG: SCRATCH" : "TOUCH THE PLANET · TUNE IN"}</span>
      </p>
    </div>
  );
}
