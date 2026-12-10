"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useSay } from "@/components/lang";
import { buttonClass, cx } from "@/components/ui";
import type { TourStep } from "@/lib/tour";

type Rect = { top: number; left: number; width: number; height: number };

/** The first element with this data-tour value that is on screen (the sidebar on a computer, the tabs on a phone). */
function findTarget(target: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(target)}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

const PAD = 6;
const CARD_W = 340;
const GAP = 14;

/**
 * The spotlight tour: dims the page, lights up one real button at a time and
 * explains it on a card beside it. Steps whose button isn't on screen (a phone
 * without the sidebar, a role without that button) are left out. Finishing or
 * skipping calls `onDone`, which records it so the tour doesn't come back.
 */
export function Tour({ steps: all, onDone, sessionKey }: { steps: TourStep[]; onDone: () => Promise<void> | void; sessionKey: string }) {
  const say = useSay();
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [vw, setVw] = useState(0);
  const [vh, setVh] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(200);

  // Start after the page has settled, with only the steps that can be shown here.
  useEffect(() => {
    try {
      if (sessionStorage.getItem(sessionKey) === "1") return;
    } catch {
      /* storage blocked: show it */
    }
    const t = setTimeout(() => setSteps(all.filter((s) => !s.target || findTarget(s.target))), 500);
    return () => clearTimeout(t);
  }, [all, sessionKey]);

  const step = steps?.[i];

  const measure = useCallback(() => {
    setVw(window.innerWidth);
    setVh(window.innerHeight);
    const el = step?.target ? findTarget(step.target) : null;
    if (!el) return setRect(null);
    const r = el.getBoundingClientRect();
    setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
  }, [step]);

  // Bring the button into view, then follow it while the page scrolls or resizes.
  useLayoutEffect(() => {
    if (!step) return;
    const el = step.target ? findTarget(step.target) : null;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el?.scrollIntoView({ block: "center", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
    let frame = requestAnimationFrame(measure);
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    const settle = setTimeout(measure, 350);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, [step, measure]);

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight);
    card.current?.focus();
  }, [i, steps]);

  const finish = useCallback(() => {
    try {
      sessionStorage.setItem(sessionKey, "1");
    } catch {
      /* storage blocked */
    }
    setSteps([]);
    void Promise.resolve(onDone()).catch(() => {});
  }, [onDone, sessionKey]);

  const next = useCallback(() => {
    if (!steps) return;
    if (i >= steps.length - 1) finish();
    else setI(i + 1);
  }, [steps, i, finish]);
  const back = useCallback(() => setI((x) => Math.max(0, x - 1)), []);

  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, next, back, finish]);

  if (!steps || !step) return null;

  // Place the card below the button, or above it if there's no room, kept on screen.
  const width = Math.min(CARD_W, vw - 24);
  let cardStyle: React.CSSProperties;
  if (rect) {
    const below = rect.top + rect.height + GAP;
    const top = below + cardH <= vh - 12 ? below : Math.max(12, rect.top - GAP - cardH);
    const left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), vw - width - 12);
    cardStyle = { top, left, width };
  } else {
    cardStyle = { top: Math.max(12, vh / 2 - cardH / 2), left: Math.max(12, vw / 2 - width / 2), width };
  }
  const last = i === steps.length - 1;

  // Drawn on <body>: inside the page, a moving container would shift what "fixed" means.
  return createPortal(
    <div className="fixed inset-0 z-[90] print:hidden" aria-live="polite">
      {/* The dimmed page. Clicks on it do nothing, so the tour isn't lost by accident. */}
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-2xl ring-2 ring-[#ffd166] transition-all duration-300 ease-out motion-reduce:transition-none"
          style={{ ...rect, boxShadow: "0 0 0 9999px rgb(6 18 48 / 0.62)" }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-[rgb(6_18_48/0.62)]" />
      )}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
        className="absolute rounded-[1.25rem] bg-white p-5 shadow-[var(--shadow-lift)] outline-none transition-[top,left] duration-300 ease-out motion-reduce:transition-none"
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase tabular-nums">
            {i + 1} / {steps.length}
          </p>
          <button type="button" onClick={finish} className="-mt-1 -mr-1 rounded-full p-1 text-muted hover:bg-grape-50 hover:text-ink" aria-label={say("Skip the tour", "I-skip ang tour")}>
            <X className="size-4" aria-hidden />
          </button>
        </div>
        <h2 id="tour-title" className="mt-1 text-lg font-extrabold tracking-tight text-ink">
          {step.title}
        </h2>
        <p id="tour-body" className="mt-1.5 text-sm text-ink/80">
          {step.body}
        </p>
        {step.link ? (
          <Link href={step.link.href} onClick={finish} className="mt-2 inline-block text-sm font-semibold text-[#1565e6] underline underline-offset-2">
            {step.link.label}
          </Link>
        ) : null}
        <div className="mt-4 flex items-center justify-between gap-2">
          {i > 0 ? (
            <button type="button" onClick={back} className={cx(buttonClass("ghost"), "px-3")}>
              <ArrowLeft className="size-4" aria-hidden /> {say("Back", "Bumalik")}
            </button>
          ) : (
            <button type="button" onClick={finish} className={cx(buttonClass("ghost"), "px-3")}>
              {say("Skip", "Skip")}
            </button>
          )}
          <button type="button" onClick={next} className={buttonClass("primary")}>
            {last ? say("Done", "Tapos na") : say("Next", "Next")}
            {last ? null : <ArrowRight className="size-4" aria-hidden />}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
