"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** The art, made in Flow and cut out for the page. A new set gets a new folder: the files are cached for a year. */
const ART = "/hero-pop/v1";
/** The robot's clip as a grid of poses: jump, wave, thumbs up. */
const ROBOT = { cols: 6, rows: 4, count: 24 };

/**
 * Where on the scroll (0 to 1) the robot's clip plays. It pops up just before
 * `from` and lands on its thumbs up at `to`.
 */
const ROBOT_PLAYS = { from: 0.18, to: 0.58 };

const LIVE =
  "(function(s){s.dataset.live=matchMedia('(prefers-reduced-motion: reduce)').matches?'still':'on'})(document.currentScript.parentElement)";

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/**
 * Something that pops up when the scroll reaches `at` (0 to 1), and tucks away
 * again on the way back up. `narrow` is where it pops on phones and tablets,
 * which play a shorter sequence.
 */
export function Pop({ at, narrow, as: Tag = "div", className = "", style, children }: { at: number; narrow?: number; as?: "div" | "li" | "p" | "span"; className?: string; style?: CSSProperties; children?: ReactNode }) {
  return (
    <Tag data-pop={at} data-pop-n={narrow ?? at} className={`ph-pop ${className}`} style={style}>
      {children}
    </Tag>
  );
}

/**
 * The home page's opening: a lawn where the house, the For Sale sign, the
 * robot, its speech bubble, the phone and the feature badges pop up one after
 * another as the visitor scrolls. The stage stays put while they do.
 *
 * Every word is real markup passed in from the server; this only decides when
 * each piece shows. Without JavaScript, or for visitors who asked for less
 * motion, nothing is pinned and everything is simply there.
 */
export function PopHero({ header, lead, bubble, phone, badges, cta }: { header: ReactNode; lead: ReactNode; bubble: ReactNode; phone: ReactNode; badges: ReactNode; cta: ReactNode }) {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = root.current;
    if (!section || section.dataset.live !== "on") return;
    const stage = section.querySelector<HTMLElement>(".ph-stage");
    const sprite = section.querySelector<HTMLElement>(".ph-robot-sprite");
    const pops = Array.from(section.querySelectorAll<HTMLElement>("[data-pop]"));
    if (!stage) return;

    let raf = 0;
    let alive = true;
    let shownFrame = -1;
    let lastP = -1;
    const narrow = window.matchMedia("(max-width: 1023px)");

    // The robot's poses load after the first paint: it isn't on screen until the visitor scrolls.
    const small = window.matchMedia("(max-width: 767px)").matches;
    const sheet = new Image();
    sheet.onload = () => {
      if (!alive || !sprite) return;
      sprite.style.backgroundImage = `url(${sheet.src})`;
      section.dataset.sheet = "1";
      shownFrame = -1;
      lastP = -1;
      schedule();
    };
    sheet.src = `${ART}/${small ? "robot-sheet-s" : "robot-sheet"}.webp`;

    const progress = () => {
      const travel = section.offsetHeight - window.innerHeight;
      return travel > 0 ? clamp(-section.getBoundingClientRect().top / travel) : 0;
    };

    const update = () => {
      raf = 0;
      const p = progress();
      if (Math.abs(p - lastP) < 0.0005) return;
      lastP = p;
      stage.style.setProperty("--p", p.toFixed(4));
      const key = narrow.matches ? "popN" : "pop";
      for (const el of pops) {
        const on = p >= Number(el.dataset[key]) ? "1" : "0";
        if (el.dataset.on !== on) el.dataset.on = on;
      }
      if (sprite) {
        const t = clamp((p - ROBOT_PLAYS.from) / (ROBOT_PLAYS.to - ROBOT_PLAYS.from));
        const frame = Math.round(t * (ROBOT.count - 1));
        if (frame !== shownFrame) {
          shownFrame = frame;
          const col = frame % ROBOT.cols;
          const row = Math.floor(frame / ROBOT.cols);
          sprite.style.backgroundPosition = `${(col / (ROBOT.cols - 1)) * 100}% ${(row / (ROBOT.rows - 1)) * 100}%`;
          // The sparkles come out once the thumb is up.
          section.dataset.thumb = t >= 1 ? "1" : "0";
        }
      }
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    narrow.addEventListener("change", schedule);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      narrow.removeEventListener("change", schedule);
    };
  }, []);

  return (
    <section ref={root} className="ph" aria-label="MyHomeSeller">
      <script dangerouslySetInnerHTML={{ __html: LIVE }} />
      <div className="ph-stage">
        <picture>
          <source media="(max-width: 767px)" srcSet={`${ART}/lawn-tall-900.webp`} width={900} height={1600} />
          <source media="(max-width: 1366px)" srcSet={`${ART}/lawn-1280.webp`} width={1280} height={720} />
          <img className="ph-bg" src={`${ART}/lawn-1920.webp`} alt="" width={1920} height={1080} fetchPriority="high" decoding="async" />
        </picture>
        <div className="ph-wash" aria-hidden />
        {header}
        <div className="ph-lead">{lead}</div>

        <div className="ph-scene">
          <div className="ph-house">
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static art */}
            <img src={`${ART}/house-1400.webp`} srcSet={`${ART}/house-800.webp 800w, ${ART}/house-1400.webp 1400w`} sizes="(max-width: 1023px) 96vw, 50vw" alt="A modern two-storey house with its lights on" width={1400} height={569} decoding="async" />
          </div>
          <Pop at={0.06} narrow={0.08} className="ph-sign">
            <span className="ph-sign-board">
              <span>FOR</span>
              <span>SALE</span>
            </span>
          </Pop>
          <Pop at={0.16} narrow={0.2} className="ph-robot">
            <span className="ph-robot-bob">
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static art */}
              <img className="ph-robot-still" src={`${ART}/robot-still.webp`} alt="The MyHomeSeller robot giving a thumbs up" width={360} height={467} loading="lazy" decoding="async" />
              <span className="ph-robot-sprite" aria-hidden />
              <span className="ph-sparks" aria-hidden>
                <i />
                <i />
                <i />
              </span>
            </span>
          </Pop>
          <Pop at={0.3} narrow={0.36} className="ph-bubble">
            {bubble}
          </Pop>
          <Pop at={0.42} className="ph-phone">
            {phone}
          </Pop>
          <ul className="ph-badges">{badges}</ul>
          <Pop at={0.94} className="ph-cta">
            {cta}
          </Pop>
        </div>

        <p className="ph-hint" aria-hidden>
          Scroll
        </p>
      </div>
    </section>
  );
}
