"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Pause,
  Play,
  Plus,
  UserCheck,
  X,
} from "lucide-react";
import type { AuthUser, RequestRecord } from "@/lib/types";
import type { NavSection } from "./Sidebar";

interface ProductTourOverlayProps {
  open: boolean;
  activePersona: AuthUser;
  requests: RequestRecord[];
  onClose: () => void;
  onOpenRequestById: (id: string) => boolean;
  onCloseRequest: () => void;
  onSelectNav: (nav: NavSection) => void;
  onSetDigestOpen: (open: boolean) => void;
  onOpenSubmit: () => void;
  onSwitchDemoRole: (target: "product" | "ops") => Promise<void>;
}

interface TourStepDef {
  id: string;
  selector: string;
  targetTag: string;
  eyebrow: string;
  title: string;
  caption: string;
}

const TOUR_STEPS: readonly TourStepDef[] = [
  {
    id: "displacement",
    selector: '[data-tour="timing-journey-group"]',
    targetTag: "1 · Timing shift & priority link",
    eyebrow: "Step 1 of 4",
    title: "Why a date moved — zero follow-ups",
    caption:
      "Urgent P1 work (O6) jumped the queue. Clearline logged the Q4 → Q1 shift and linked the priority that bumped it.",
  },
  {
    id: "honest-timing",
    selector: '[data-tour="timing-summary-card"]',
    targetTag: "2 · Honest review cycle",
    eyebrow: "Step 2 of 4",
    title: "Honest timing, never fake ETAs",
    caption:
      "Unscheduled items show a real Next review cycle instead of a guess. Committed dates stay locked to Planned & In Progress work.",
  },
  {
    id: "insights",
    selector: '[data-tour="insights-scorecard"]',
    targetTag: "3 · Live overview",
    eyebrow: "Step 3 of 4",
    title: "Live proof nothing goes dark",
    caption:
      "See up-to-date requests, explained changes, and overdue items at a glance.",
  },
  {
    id: "digest",
    selector: '[data-tour="digest-modal"]',
    targetTag: "4 · Weekly update digest",
    eyebrow: "Step 4 of 4",
    title: "One-click Slack & Email updates",
    caption:
      "Package releases, priority shifts, and upcoming reviews into a ready-to-share weekly digest.",
  },
];

const AUTO_PLAY_MS = 7000;
const SPOTLIGHT_PAD = 8;

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

type ArrowSide = "top" | "bottom" | "left" | "right" | "none";

function clampArrow(offset: number, span: number): number {
  return Math.max(24, Math.min(Math.max(24, span - 24), offset));
}

export function ProductTourOverlay({
  open,
  activePersona,
  requests,
  onClose,
  onOpenRequestById,
  onCloseRequest,
  onSelectNav,
  onSetDigestOpen,
  onOpenSubmit,
  onSwitchDemoRole,
}: ProductTourOverlayProps) {
  const maskId = useId().replace(/:/g, "");
  const [stepIndex, setStepIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [progressKey, setProgressKey] = useState(0);
  const [rect, setRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const [switchingRole, setSwitchingRole] = useState<"product" | "ops" | null>(
    null
  );
  const scrolledStepRef = useRef<number | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(210);

  const requestsRef = useRef(requests);
  requestsRef.current = requests;

  const isProduct = activePersona.role === "product";
  const step = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const handleExit = useCallback(() => {
    setAutoPlay(false);
    if (stepIndex === TOUR_STEPS.length - 1) {
      onSetDigestOpen(false);
    }
    onClose();
  }, [onClose, onSetDigestOpen, stepIndex]);

  const enterStep = useCallback(
    (idx: number) => {
      const list = requestsRef.current;
      scrolledStepRef.current = null;
      setRect(null);

      if (idx === 0) {
        onSetDigestOpen(false);
        onSelectNav("all");
        if (!onOpenRequestById("L14")) {
          const fallback =
            list.find((r) => Boolean(r.displacedById)) ?? list[0];
          if (fallback) onOpenRequestById(fallback.id);
        }
      } else if (idx === 1) {
        onSetDigestOpen(false);
        onSelectNav("all");
        if (!onOpenRequestById("L10") && !onOpenRequestById("O8")) {
          const fallback =
            list.find((r) => r.timingType === "not_estimated") ?? list[0];
          if (fallback) onOpenRequestById(fallback.id);
        }
      } else if (idx === 2) {
        onSetDigestOpen(false);
        onCloseRequest();
        onSelectNav("insights");
      } else if (idx === 3) {
        onCloseRequest();
        onSetDigestOpen(true);
      }
    },
    [onCloseRequest, onOpenRequestById, onSelectNav, onSetDigestOpen]
  );

  // Reset to step 0 when opened
  useEffect(() => {
    if (!open) {
      setAutoPlay(false);
      setRect(null);
      return;
    }
    setStepIndex(0);
    setProgressKey((k) => k + 1);
    enterStep(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Measure target element & keep spotlight locked on resize / scroll / animation settle
  useEffect(() => {
    if (!open) return;

    const currentStep = TOUR_STEPS[stepIndex];
    let resizeObserver: ResizeObserver | null = null;
    let observedEl: Element | null = null;

    const measure = (shouldScroll = false) => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector(currentStep.selector);
      if (!el) {
        setRect(null);
        return;
      }

      if (el !== observedEl) {
        resizeObserver?.disconnect();
        observedEl = el;
        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(() => measure(false));
          resizeObserver.observe(el);
        }
      }

      if (shouldScroll && scrolledStepRef.current !== stepIndex) {
        scrolledStepRef.current = stepIndex;
        try {
          el.scrollIntoView({ behavior: "smooth", block: "nearest" });
        } catch {
          // ignore
        }
      }

      const raw = el.getBoundingClientRect();
      if (raw.width === 0 || raw.height === 0) {
        setRect(null);
        return;
      }

      const top = Math.max(4, raw.top - SPOTLIGHT_PAD);
      const left = Math.max(4, raw.left - SPOTLIGHT_PAD);
      const right = Math.min(window.innerWidth - 4, raw.right + SPOTLIGHT_PAD);
      const bottom = Math.min(window.innerHeight - 4, raw.bottom + SPOTLIGHT_PAD);

      setRect({
        top,
        left,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
      });
    };

    const rafId = requestAnimationFrame(() => measure(true));
    const t1 = window.setTimeout(() => measure(true), 80);
    const t2 = window.setTimeout(() => measure(false), 240);
    const t3 = window.setTimeout(() => measure(false), 480);
    const t4 = window.setTimeout(() => measure(false), 700);

    const onViewportChange = () => measure(false);
    const onAnimEnd = () => measure(false);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("animationend", onAnimEnd, true);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("animationend", onAnimEnd, true);
      resizeObserver?.disconnect();
    };
  }, [open, stepIndex]);

  // Dynamically measure caption card height for exact arrow alignment
  useEffect(() => {
    if (!open || !cardRef.current) return;
    const node = cardRef.current;
    const updateHeight = () => {
      const h = node.getBoundingClientRect().height;
      if (h > 0) setCardHeight(h);
    };
    updateHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateHeight);
    observer.observe(node);
    return () => observer.disconnect();
  }, [open, stepIndex, rect]);

  const goToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, nextIdx));
      setStepIndex(clamped);
      setProgressKey((k) => k + 1);
      enterStep(clamped);
    },
    [enterStep]
  );

  // Auto-play progression for muted / screen-recorded demos
  useEffect(() => {
    if (!open || !autoPlay) return;
    if (stepIndex >= TOUR_STEPS.length - 1) {
      setAutoPlay(false);
      return;
    }
    const timer = window.setTimeout(() => {
      goToStep(stepIndex + 1);
    }, AUTO_PLAY_MS);
    return () => window.clearTimeout(timer);
  }, [open, autoPlay, stepIndex, goToStep]);

  // Keyboard navigation (capture phase so Esc exits the tour before closing drawer/modal)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleExit();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (stepIndex < TOUR_STEPS.length - 1) {
          setAutoPlay(false);
          goToStep(stepIndex + 1);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (stepIndex > 0) {
          setAutoPlay(false);
          goToStep(stepIndex - 1);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, stepIndex, goToStep, handleExit]);

  if (!open) return null;

  // Deterministic placement engine with exact physical pointer arrow coordinates
  const defaultCardWidth = Math.min(348, viewport.w - 32);
  const margin = 16;
  const gap = 18;
  let cardStyle: React.CSSProperties;
  let resolvedCardWidth = defaultCardWidth;
  let arrowSide: ArrowSide = "none";
  let arrowOffset = 0;

  if (!rect) {
    cardStyle = {
      top: Math.max(margin, viewport.h / 2 - cardHeight / 2),
      left: Math.max(margin, viewport.w / 2 - defaultCardWidth / 2),
      width: defaultCardWidth,
    };
  } else {
    const spaceBelow = viewport.h - (rect.top + rect.height);
    const spaceAbove = rect.top;
    const spaceLeft = rect.left;
    const spaceRight = viewport.w - (rect.left + rect.width);

    const clampX = (x: number, w: number) =>
      Math.max(margin, Math.min(viewport.w - w - margin, x));
    const clampY = (y: number) =>
      Math.max(margin, Math.min(viewport.h - cardHeight - margin, y));

    if (rect.height > viewport.h * 0.68) {
      // Case A: Tall modal (e.g., Weekly Update Digest) -> side gutter with crisp pointer arrow
      const sideGap = 14;
      const sideMargin = 12;
      const minSideWidth = 252;
      if (viewport.w >= 1024 && spaceRight >= minSideWidth + sideGap + sideMargin) {
        resolvedCardWidth = Math.min(300, spaceRight - sideGap - sideMargin);
        const cardLeft = rect.left + rect.width + sideGap;
        const cardTop = clampY(rect.top + rect.height / 2 - cardHeight / 2);
        cardStyle = { top: cardTop, left: cardLeft, width: resolvedCardWidth };
        arrowSide = "left";
        arrowOffset = clampArrow(
          rect.top + rect.height / 2 - cardTop,
          cardHeight
        );
      } else if (
        viewport.w >= 1024 &&
        spaceLeft >= minSideWidth + sideGap + sideMargin
      ) {
        resolvedCardWidth = Math.min(300, spaceLeft - sideGap - sideMargin);
        const cardLeft = rect.left - resolvedCardWidth - sideGap;
        const cardTop = clampY(rect.top + rect.height / 2 - cardHeight / 2);
        cardStyle = { top: cardTop, left: cardLeft, width: resolvedCardWidth };
        arrowSide = "right";
        arrowOffset = clampArrow(
          rect.top + rect.height / 2 - cardTop,
          cardHeight
        );
      } else {
        cardStyle = {
          top: Math.max(margin, viewport.h - cardHeight - margin),
          left: Math.max(margin, viewport.w / 2 - defaultCardWidth / 2),
          width: defaultCardWidth,
        };
      }
    } else if (
      viewport.w >= 960 &&
      rect.left > viewport.w * 0.36 &&
      spaceLeft >= defaultCardWidth + gap + margin
    ) {
      // Case B: Right-side drawer target -> ALWAYS sit to the LEFT pointing right (never blocks drawer text)
      resolvedCardWidth = defaultCardWidth;
      const cardLeft = rect.left - resolvedCardWidth - gap;
      const cardTop = clampY(rect.top + rect.height / 2 - cardHeight / 2);
      cardStyle = { top: cardTop, left: cardLeft, width: resolvedCardWidth };
      arrowSide = "right";
      arrowOffset = clampArrow(
        rect.top + rect.height / 2 - cardTop,
        cardHeight
      );
    } else if (viewport.w >= 640 && spaceBelow >= cardHeight + gap + margin) {
      // Case C1: Wide/top target -> BELOW with arrow pointing UP
      resolvedCardWidth = defaultCardWidth;
      const cardLeft = clampX(
        rect.left + rect.width / 2 - resolvedCardWidth / 2,
        resolvedCardWidth
      );
      const cardTop = rect.top + rect.height + gap;
      cardStyle = { top: cardTop, left: cardLeft, width: resolvedCardWidth };
      arrowSide = "top";
      arrowOffset = clampArrow(
        rect.left + rect.width / 2 - cardLeft,
        resolvedCardWidth
      );
    } else if (viewport.w >= 640 && spaceAbove >= cardHeight + gap + margin) {
      // Case C2: ABOVE with arrow pointing DOWN
      resolvedCardWidth = defaultCardWidth;
      const cardLeft = clampX(
        rect.left + rect.width / 2 - resolvedCardWidth / 2,
        resolvedCardWidth
      );
      const cardTop = clampY(rect.top - cardHeight - gap);
      cardStyle = { top: cardTop, left: cardLeft, width: resolvedCardWidth };
      arrowSide = "bottom";
      arrowOffset = clampArrow(
        rect.left + rect.width / 2 - cardLeft,
        resolvedCardWidth
      );
    } else {
      cardStyle = {
        top: Math.max(margin, viewport.h - cardHeight - margin),
        left: Math.max(margin, viewport.w / 2 - defaultCardWidth / 2),
        width: defaultCardWidth,
      };
    }
  }

  const stackFinalCtas = resolvedCardWidth < 310;

  async function handleRoleSwitch() {
    const target: "product" | "ops" = isProduct ? "ops" : "product";
    setSwitchingRole(target);
    setAutoPlay(false);
    await onSwitchDemoRole(target);
  }

  function handleTrySubmit() {
    setAutoPlay(false);
    onSetDigestOpen(false);
    onCloseRequest();
    onClose();
    onOpenSubmit();
  }

  // Protruding 14x14 rotated caret arrow style (rendered outside inner overflow-hidden box)
  const arrowStyle: React.CSSProperties | null =
    arrowSide === "none"
      ? null
      : arrowSide === "right"
        ? {
            top: arrowOffset - 7,
            right: -7,
            borderTop: "1px solid rgba(129, 140, 248, 0.55)",
            borderRight: "1px solid rgba(129, 140, 248, 0.55)",
          }
        : arrowSide === "left"
          ? {
              top: arrowOffset - 7,
              left: -7,
              borderBottom: "1px solid rgba(129, 140, 248, 0.55)",
              borderLeft: "1px solid rgba(129, 140, 248, 0.55)",
            }
          : arrowSide === "top"
            ? {
                left: arrowOffset - 7,
                top: -7,
                borderTop: "1px solid rgba(129, 140, 248, 0.55)",
                borderLeft: "1px solid rgba(129, 140, 248, 0.55)",
              }
            : {
                left: arrowOffset - 7,
                bottom: -7,
                borderBottom: "1px solid rgba(129, 140, 248, 0.55)",
                borderRight: "1px solid rgba(129, 140, 248, 0.55)",
              };

  // Beacon target pill clamps inside top edge when element starts near y=0
  const targetPillTop = rect
    ? rect.top >= 34
      ? rect.top - 14
      : rect.top + 10
    : 0;
  const targetPillLeft = rect
    ? Math.max(8, Math.min(viewport.w - 230, rect.left + 14))
    : 0;

  return (
    <>
      {/* Click shield so stray backdrop clicks don't dismiss the underlying drawer/modal */}
      <div
        className="fixed inset-0 z-[79]"
        aria-hidden="true"
        onClick={(e) => e.stopPropagation()}
      />

      {/* Lighter, cleaner vignette SVG Spotlight Cutout */}
      <svg
        className="pointer-events-none fixed inset-0 z-[80] h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {rect && (
              <rect
                x={rect.left}
                y={rect.top}
                width={rect.width}
                height={rect.height}
                rx="14"
                ry="14"
                fill="black"
                style={{
                  transition: "all 260ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(9, 13, 24, 0.44)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Lifted Spotlight Focus Frame */}
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[81] rounded-[14px]"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            border: "2px solid #6366f1",
            boxShadow:
              "0 0 0 5px rgba(99, 102, 241, 0.18), 0 14px 38px rgba(15, 23, 42, 0.24)",
            transition: "all 260ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      )}

      {/* Floating Pulsing Target Label Pill attached directly to Spotlight Frame */}
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[82] inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold tracking-tight text-white"
          style={{
            top: targetPillTop,
            left: targetPillLeft,
            backgroundColor: "#4f46e5",
            boxShadow: "0 6px 18px rgba(79, 70, 229, 0.42)",
            transition: "all 260ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
          </span>
          <span>{step.targetTag}</span>
        </div>
      )}

      {/* Editorial High-Contrast Dark-Slate Tooltip Card (Outer wrapper keeps arrow unclipped) */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={step.title}
        className="fixed z-[85] rounded-2xl"
        style={{
          ...cardStyle,
          boxShadow: "0 24px 56px -12px rgba(2, 6, 23, 0.62)",
          transition:
            "top 260ms cubic-bezier(0.22, 1, 0.36, 1), left 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {/* Physical directional pointer arrow */}
        {arrowStyle && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-20 h-3.5 w-3.5 rotate-45"
            style={{
              ...arrowStyle,
              backgroundColor: "#0f172a",
            }}
          />
        )}

        {/* Inner rounded overflow-hidden container */}
        <div
          className="relative z-10 overflow-hidden rounded-2xl border"
          style={{
            backgroundColor: "#0f172a",
            borderColor: "rgba(129, 140, 248, 0.55)",
          }}
        >
          {/* Auto-Play / Step Progress Bar */}
          <div
            className="relative h-1 w-full"
            style={{ backgroundColor: "#1e293b" }}
          >
            <div
              key={`${stepIndex}-${progressKey}-${autoPlay ? "play" : "pause"}`}
              className="h-full"
              style={
                autoPlay && !isLast
                  ? {
                      width: "100%",
                      backgroundColor: "#6366f1",
                      transformOrigin: "left center",
                      animation: `clearlineTourProgress ${AUTO_PLAY_MS}ms linear forwards`,
                    }
                  : {
                      width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%`,
                      backgroundColor: "#6366f1",
                      transition: "width 240ms ease-out",
                    }
              }
            />
          </div>

          <style>{`
            @keyframes clearlineTourProgress {
              from { transform: scaleX(0); }
              to { transform: scaleX(1); }
            }
          `}</style>

          <div className="p-4">
            {/* Eyebrow + Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: "rgba(99, 102, 241, 0.2)",
                    color: "#c7d2fe",
                  }}
                >
                  {step.eyebrow}
                </span>
                <div className="flex items-center gap-1" aria-hidden="true">
                  {TOUR_STEPS.map((s, idx) => (
                    <span
                      key={s.id}
                      className="h-1.5 rounded-full transition-all"
                      style={{
                        width: idx === stepIndex ? 14 : 6,
                        backgroundColor:
                          idx === stepIndex
                            ? "#818cf8"
                            : idx < stepIndex
                              ? "rgba(129, 140, 248, 0.5)"
                              : "#334155",
                      }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={handleExit}
                aria-label="Exit product tour"
                className="-mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Title & Crisp Scannable Caption */}
            <h3
              className="mt-2.5 font-display text-[15px] font-semibold leading-[21px] tracking-tight"
              style={{ color: "#f8fafc" }}
            >
              {step.title}
            </h3>
            <p
              className="mt-1.5 text-[12.5px] leading-[18.5px]"
              style={{ color: "#cbd5e1" }}
            >
              {step.caption}
            </p>

            {/* Controls */}
            {!isLast ? (
              <div
                className="mt-4 flex items-center justify-between gap-2 border-t pt-3"
                style={{ borderColor: "#1e293b" }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAutoPlay((prev) => !prev);
                    setProgressKey((k) => k + 1);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors hover:bg-slate-800"
                  style={
                    autoPlay
                      ? {
                          backgroundColor: "rgba(99, 102, 241, 0.2)",
                          borderColor: "rgba(129, 140, 248, 0.6)",
                          color: "#c7d2fe",
                        }
                      : {
                          backgroundColor: "#1e293b",
                          borderColor: "#334155",
                          color: "#e2e8f0",
                        }
                  }
                  title={
                    autoPlay
                      ? "Pause auto-advance"
                      : "Auto-advance every 7 seconds"
                  }
                >
                  {autoPlay ? (
                    <>
                      <Pause className="h-3 w-3" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Auto-Play</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  {!isFirst && (
                    <button
                      type="button"
                      onClick={() => {
                        setAutoPlay(false);
                        goToStep(stepIndex - 1);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
                      style={{
                        backgroundColor: "#1e293b",
                        borderColor: "#334155",
                      }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Back</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      goToStep(stepIndex + 1);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:brightness-110"
                    style={{ backgroundColor: "#6366f1" }}
                  >
                    <span>Next</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="mt-4 space-y-2.5 border-t pt-3"
                style={{ borderColor: "#1e293b" }}
              >
                <div
                  className={
                    stackFinalCtas
                      ? "flex flex-col gap-2"
                      : "flex items-center gap-2"
                  }
                >
                  <button
                    type="button"
                    onClick={handleTrySubmit}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold text-white shadow-sm transition-colors hover:brightness-110 ${
                      stackFinalCtas ? "w-full" : "flex-1"
                    }`}
                    style={{ backgroundColor: "#6366f1" }}
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Submit a Request</span>
                  </button>
                  <button
                    type="button"
                    disabled={switchingRole !== null}
                    onClick={() => void handleRoleSwitch()}
                    className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 hover:text-white disabled:opacity-60"
                    style={{
                      backgroundColor: "#1e293b",
                      borderColor: "#334155",
                    }}
                  >
                    {switchingRole ? (
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    ) : (
                      <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{isProduct ? "Try Ops View" : "Try Product View"}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => goToStep(stepIndex - 1)}
                    className="inline-flex items-center gap-1 font-medium text-slate-400 transition-colors hover:text-white"
                  >
                    <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExit}
                    className="font-semibold text-slate-300 transition-colors hover:text-white"
                  >
                    Finish tour
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
