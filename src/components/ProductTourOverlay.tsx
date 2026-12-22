"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Pause, Play, Plus, RotateCcw, X } from "lucide-react";
import type { AuthUser, RequestRecord } from "@/lib/types";
import type { NavSection } from "./Sidebar";
import type { SubmitRequestDemoDraft } from "./SubmitRequestModal";

declare global {
  interface Window {
    __CLEARLINE_TOUR_STARTED__?: boolean;
    __CLEARLINE_TOUR_DONE__?: boolean;
  }
}

export interface TourCameraState {
  x: number;
  y: number;
  scale: number;
  durationMs: number;
}

export interface TourCursorState {
  x: number;
  y: number;
  visible: boolean;
  pressing: boolean;
  clickSeq: number;
  clickX: number;
  clickY: number;
}

interface TourChapterDef {
  id: string;
  label: string;
  caption: string;
  startMs: number;
  endMs: number;
}

export const TOTAL_TOUR_MS = 28000;

export const TOUR_CHAPTERS: readonly TourChapterDef[] = [
  {
    id: "overview",
    label: "Overview",
    caption: "Every request, status, and honest date in one calm view",
    startMs: 0,
    endMs: 3000,
  },
  {
    id: "displacement",
    label: "Timing shift",
    caption: "Why a date moved — linked directly to the urgent request that went first",
    startMs: 3000,
    endMs: 9500,
  },
  {
    id: "honest-timing",
    label: "Clear timing",
    caption: "Clear timing — real review dates instead of guesses",
    startMs: 9500,
    endMs: 15000,
  },
  {
    id: "intake",
    label: "Fast intake",
    caption: "Fast intake — requests enter Submitted for the next weekly review",
    startMs: 15000,
    endMs: 21500,
  },
  {
    id: "insights",
    label: "Live insights",
    caption: "Live insights — proof that nothing goes dark",
    startMs: 21500,
    endMs: 28000,
  },
];

const DEMO_TITLE = "Send alerts when warehouse temperatures get too high";
const DEMO_PROBLEM =
  "Operations needs an instant alert when storage rooms go above 8°C for more than 10 minutes.";

const INITIAL_CAMERA: TourCameraState = {
  x: 0,
  y: 0,
  scale: 1,
  durationMs: 750,
};

interface StageBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

function measureInStage(
  stageEl: HTMLElement | null,
  selector: string
): StageBox | null {
  if (!stageEl) return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const sRect = stageEl.getBoundingClientRect();
  const baseW = stageEl.offsetWidth || window.innerWidth || 1;
  const currentScale = sRect.width / baseW || 1;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  return {
    left: (r.left - sRect.left) / currentScale,
    top: (r.top - sRect.top) / currentScale,
    width: r.width / currentScale,
    height: r.height / currentScale,
  };
}

function boxCenter(
  box: StageBox,
  fracX = 0.5,
  fracY = 0.5
): { x: number; y: number } {
  return {
    x: box.left + box.width * fracX,
    y: box.top + box.height * fracY,
  };
}

function computeCameraForBox(
  stageW: number,
  stageH: number,
  box: StageBox,
  targetScale: number,
  anchorX = 0.5,
  anchorY = 0.44
): { x: number; y: number; scale: number } {
  const s = Math.max(1, targetScale);
  if (s <= 1.001) return { x: 0, y: 0, scale: 1 };
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const rawX = stageW * anchorX - cx * s;
  const rawY = stageH * anchorY - cy * s;
  const x = Math.min(0, Math.max(stageW * (1 - s), rawX));
  const y = Math.min(0, Math.max(stageH * (1 - s), rawY));
  return { x: Math.round(x), y: Math.round(y), scale: s };
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.min(Math.round(TOTAL_TOUR_MS / 1000), Math.floor(ms / 1000)));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getChapterIndex(ms: number): number {
  for (let i = TOUR_CHAPTERS.length - 1; i >= 0; i--) {
    if (ms >= TOUR_CHAPTERS[i].startMs) return i;
  }
  return 0;
}

export function TourStageCursor({ cursor }: { cursor: TourCursorState }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-[92] overflow-hidden"
      aria-hidden="true"
    >
      {/* Click Ripple */}
      {cursor.clickSeq > 0 && (
        <span
          key={cursor.clickSeq}
          className="animate-tour-ripple absolute rounded-full border-2"
          style={{
            left: cursor.clickX,
            top: cursor.clickY,
            width: 30,
            height: 30,
            borderColor: "#6366f1",
            backgroundColor: "rgba(99, 102, 241, 0.22)",
          }}
        />
      )}

      {/* Crisp Vector Pointer */}
      <div
        className="absolute left-0 top-0"
        style={{
          transform: `translate3d(${cursor.x}px, ${cursor.y}px, 0) scale(${cursor.pressing ? 0.86 : 1})`,
          transformOrigin: "4px 2px",
          transition:
            "transform 620ms cubic-bezier(0.22, 1, 0.36, 1)",
          filter: "drop-shadow(0 5px 12px rgba(2, 6, 23, 0.42))",
          willChange: "transform",
        }}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5 3L22.5 14.2L14.2 15.8L10.4 23.6L5 3Z"
            fill="#0f172a"
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

interface ProductTourOverlayProps {
  open: boolean;
  recordMode?: boolean;
  stageRef: RefObject<HTMLDivElement | null>;
  activePersona: AuthUser;
  requests: RequestRecord[];
  onClose: () => void;
  onCameraChange: (cam: TourCameraState) => void;
  onCursorChange: React.Dispatch<React.SetStateAction<TourCursorState>>;
  onDemoDraftChange: (draft: SubmitRequestDemoDraft | null) => void;
  onResetWorkspaceForTour: () => void;
  onOpenRequestById: (id: string) => boolean;
  onCloseRequest: () => void;
  onSelectNav: (nav: NavSection) => void;
  onSetSubmitOpen: (open: boolean) => void;
  onOpenRealSubmit: () => void;
  onSwitchDemoRole: (target: "product" | "ops") => Promise<void>;
}

export function ProductTourOverlay({
  open,
  recordMode = false,
  stageRef,
  activePersona,
  requests,
  onClose,
  onCameraChange,
  onCursorChange,
  onDemoDraftChange,
  onResetWorkspaceForTour,
  onOpenRequestById,
  onCloseRequest,
  onSelectNav,
  onSetSubmitOpen,
  onOpenRealSubmit,
}: ProductTourOverlayProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [hoverChapterIdx, setHoverChapterIdx] = useState<number | null>(null);

  const elapsedRef = useRef(0);
  const playingRef = useRef(false);
  const finishedRef = useRef(false);
  const lastFrameRef = useRef<number | null>(null);
  const firedMilestonesRef = useRef<Set<string>>(new Set());
  const lastDraftKeyRef = useRef<string>("");
  const reducedMotionRef = useRef(false);
  const requestsRef = useRef(requests);
  requestsRef.current = requests;

  const displacedId = useMemo(() => {
    const l14 = requests.find((r) => r.id === "L14");
    if (l14) return l14.id;
    const anyDisplaced = requests.find((r) => Boolean(r.displacedById));
    return anyDisplaced?.id ?? requests[0]?.id ?? "L14";
  }, [requests]);

  const unscheduledId = useMemo(() => {
    for (const candidate of ["L10", "O8", "O5"]) {
      if (requests.some((r) => r.id === candidate)) return candidate;
    }
    const anyNotEst = requests.find((r) => r.timingType === "not_estimated");
    return anyNotEst?.id ?? requests[0]?.id ?? "L10";
  }, [requests]);

  const displacedIdRef = useRef(displacedId);
  displacedIdRef.current = displacedId;
  const unscheduledIdRef = useRef(unscheduledId);
  unscheduledIdRef.current = unscheduledId;

  const getStageSize = useCallback(() => {
    const el = stageRef.current;
    return {
      w: el?.offsetWidth || window.innerWidth || 1280,
      h: el?.offsetHeight || window.innerHeight || 720,
    };
  }, [stageRef]);

  const setCamera = useCallback(
    (cam: TourCameraState) => {
      if (reducedMotionRef.current) {
        onCameraChange({ x: 0, y: 0, scale: 1, durationMs: 0 });
        return;
      }
      onCameraChange(cam);
    },
    [onCameraChange]
  );

  const zoomToSelector = useCallback(
    (
      selector: string,
      targetScale: number,
      durationMs: number,
      anchorX = 0.5,
      anchorY = 0.44,
      scrollIntoView = false
    ): StageBox | null => {
      if (scrollIntoView) {
        const el = document.querySelector(selector);
        if (el) {
          try {
            el.scrollIntoView({ behavior: "auto", block: "nearest" });
          } catch {
            // ignore
          }
        }
      }
      const box = measureInStage(stageRef.current, selector);
      if (!box) return null;
      const { w, h } = getStageSize();
      const cam = computeCameraForBox(w, h, box, targetScale, anchorX, anchorY);
      setCamera({ ...cam, durationMs });
      return box;
    },
    [getStageSize, setCamera, stageRef]
  );

  const moveCursorToPoint = useCallback(
    (x: number, y: number) => {
      onCursorChange((prev) => ({
        ...prev,
        x: Math.round(x),
        y: Math.round(y),
        visible: true,
      }));
    },
    [onCursorChange]
  );

  const moveCursorToSelector = useCallback(
    (
      selector: string,
      fallbackSelector?: string,
      fracX = 0.5,
      fracY = 0.5
    ): { x: number; y: number } | null => {
      const box =
        measureInStage(stageRef.current, selector) ??
        (fallbackSelector
          ? measureInStage(stageRef.current, fallbackSelector)
          : null);
      if (!box) return null;
      const pt = boxCenter(box, fracX, fracY);
      moveCursorToPoint(pt.x, pt.y);
      return pt;
    },
    [moveCursorToPoint, stageRef]
  );

  const pulseClick = useCallback(
    (selector?: string, fallbackSelector?: string, fracX = 0.5, fracY = 0.5) => {
      let targetPt: { x: number; y: number } | null = null;
      if (selector) {
        const box =
          measureInStage(stageRef.current, selector) ??
          (fallbackSelector
            ? measureInStage(stageRef.current, fallbackSelector)
            : null);
        if (box) targetPt = boxCenter(box, fracX, fracY);
      }
      onCursorChange((prev) => {
        const cx = targetPt ? Math.round(targetPt.x) : prev.x;
        const cy = targetPt ? Math.round(targetPt.y) : prev.y;
        return {
          ...prev,
          x: cx,
          y: cy,
          visible: true,
          pressing: true,
          clickSeq: prev.clickSeq + 1,
          clickX: cx,
          clickY: cy,
        };
      });
      window.setTimeout(() => {
        onCursorChange((prev) => ({ ...prev, pressing: false }));
      }, 170);
    },
    [onCursorChange, stageRef]
  );

  const runDraftForElapsed = useCallback(
    (ms: number) => {
      if (ms < 15600 || ms >= 21250) {
        if (lastDraftKeyRef.current !== "none") {
          lastDraftKeyRef.current = "none";
          onDemoDraftChange(null);
        }
        return;
      }

      let titleStr = "";
      if (ms >= 16300) {
        const frac = Math.min(1, (ms - 16300) / (17750 - 16300));
        const count = Math.ceil(frac * DEMO_TITLE.length);
        titleStr = DEMO_TITLE.slice(0, count);
      }

      let problemStr = "";
      if (ms >= 18050) {
        const frac = Math.min(1, (ms - 18050) / (19850 - 18050));
        const count = Math.ceil(frac * DEMO_PROBLEM.length);
        problemStr = DEMO_PROBLEM.slice(0, count);
      }

      const activeField: SubmitRequestDemoDraft["activeField"] =
        ms >= 19850 ? "submit" : ms >= 17900 ? "problem" : "title";
      const submittedPreview = ms >= 20400;
      const key = `${titleStr.length}|${problemStr.length}|${activeField}|${submittedPreview ? 1 : 0}`;
      if (key !== lastDraftKeyRef.current) {
        lastDraftKeyRef.current = key;
        onDemoDraftChange({
          title: titleStr,
          problem: problemStr,
          activeField,
          submittedPreview,
        });
      }
    },
    [onDemoDraftChange]
  );

  const processMilestones = useCallback(
    (ms: number) => {
      const fired = firedMilestonesRef.current;
      const once = (key: string, triggerMs: number, fn: () => void) => {
        if (ms >= triggerMs && !fired.has(key)) {
          fired.add(key);
          fn();
        }
      };

      const { w, h } = getStageSize();
      const dispSel = `#request-row-${displacedIdRef.current}`;
      const unschedSel = `#request-row-${unscheduledIdRef.current}`;

      // Chapter 0 (0 - 3000ms): Wide establishing shot
      once("0-start", 0, () => {
        onResetWorkspaceForTour();
        setCamera({ ...INITIAL_CAMERA, durationMs: 0 });
        moveCursorToPoint(w * 0.58, h * 0.34);
        window.__CLEARLINE_TOUR_STARTED__ = true;
        window.__CLEARLINE_TOUR_DONE__ = false;
      });
      once("0-aim-l14", 1400, () => {
        moveCursorToSelector(dispSel, '[data-tour="request-list"]', 0.34, 0.5);
      });

      // Chapter 1 (3000 - 9500ms): Why a date moved (L14)
      once("1-open-l14", 3000, () => {
        pulseClick(dispSel, '[data-tour="request-list"]', 0.34, 0.5);
        onOpenRequestById(displacedIdRef.current);
      });
      once("1-zoom-journey", 3700, () => {
        const box = zoomToSelector(
          '[data-tour="timing-journey-group"]',
          1.62,
          950,
          0.5,
          0.43,
          true
        );
        if (box) {
          const pt = boxCenter(box, 0.28, 0.42);
          moveCursorToPoint(pt.x, pt.y);
        }
      });
      once("1-pan-displacement", 6400, () => {
        const box = measureInStage(
          stageRef.current,
          '[data-tour="timing-journey-group"]'
        );
        if (box) {
          const pt = boxCenter(box, 0.72, 0.74);
          moveCursorToPoint(pt.x, pt.y);
        }
      });
      once("1-zoom-out", 8600, () => {
        setCamera({ x: 0, y: 0, scale: 1, durationMs: 750 });
        onCloseRequest();
      });

      // Chapter 2 (9500 - 15000ms): Honest timing (L10 / O8)
      once("2-aim-l10", 9500, () => {
        moveCursorToSelector(unschedSel, '[data-tour="request-list"]', 0.36, 0.5);
      });
      once("2-open-l10", 10100, () => {
        pulseClick(unschedSel, '[data-tour="request-list"]', 0.36, 0.5);
        onOpenRequestById(unscheduledIdRef.current);
      });
      once("2-zoom-summary", 10800, () => {
        const box = zoomToSelector(
          '[data-tour="timing-summary-card"]',
          1.68,
          950,
          0.52,
          0.42,
          true
        );
        if (box) {
          const pt = boxCenter(box, 0.58, 0.62);
          moveCursorToPoint(pt.x, pt.y);
        }
      });
      once("2-zoom-out", 14100, () => {
        setCamera({ x: 0, y: 0, scale: 1, durationMs: 750 });
        onCloseRequest();
      });

      // Chapter 3 (15000 - 21500ms): Live intake (SubmitRequestModal)
      once("3-aim-new", 15000, () => {
        moveCursorToSelector('[data-tour="new-request-btn"]', undefined, 0.5, 0.5);
      });
      once("3-open-submit", 15600, () => {
        pulseClick('[data-tour="new-request-btn"]', undefined, 0.5, 0.5);
        onSetSubmitOpen(true);
      });
      once("3-zoom-modal", 16100, () => {
        zoomToSelector(
          '[data-tour="submit-modal-fields"]',
          1.34,
          850,
          0.5,
          0.42,
          false
        );
        moveCursorToSelector("#req-title", undefined, 0.42, 0.5);
      });
      once("3-aim-problem", 17900, () => {
        moveCursorToSelector("#req-problem", undefined, 0.45, 0.45);
      });
      once("3-aim-submit", 19850, () => {
        const btnBox = zoomToSelector(
          '[data-tour="submit-request-btn"]',
          1.36,
          650,
          0.58,
          0.62,
          false
        );
        if (btnBox) {
          const pt = boxCenter(btnBox, 0.5, 0.5);
          moveCursorToPoint(pt.x, pt.y);
        } else {
          moveCursorToSelector('[data-tour="submit-request-btn"]', undefined, 0.5, 0.5);
        }
      });
      once("3-click-submit", 20400, () => {
        pulseClick('[data-tour="submit-request-btn"]', undefined, 0.5, 0.5);
      });
      once("3-close-modal", 21250, () => {
        setCamera({ x: 0, y: 0, scale: 1, durationMs: 650 });
        onSetSubmitOpen(false);
        onDemoDraftChange(null);
      });

      // Chapter 4 (21500 - 28000ms): Live insights & wide outro
      once("4-aim-insights", 21500, () => {
        moveCursorToSelector('[data-tour="nav-insights"]', undefined, 0.5, 0.5);
      });
      once("4-open-insights", 22050, () => {
        pulseClick('[data-tour="nav-insights"]', undefined, 0.5, 0.5);
        onSelectNav("insights");
      });
      once("4-zoom-scorecard", 22650, () => {
        const box = zoomToSelector(
          '[data-tour="insights-scorecard"]',
          1.38,
          950,
          0.5,
          0.4,
          true
        );
        if (box) {
          const pt = boxCenter(box, 0.35, 0.55);
          moveCursorToPoint(pt.x, pt.y);
        }
      });
      once("4-pan-charts", 24700, () => {
        const box = zoomToSelector(
          '[data-tour="insights-charts"]',
          1.28,
          950,
          0.5,
          0.46,
          true
        );
        if (box) {
          const pt = boxCenter(box, 0.62, 0.45);
          moveCursorToPoint(pt.x, pt.y);
        }
      });
      once("4-outro-zoom-out", 26500, () => {
        setCamera({ x: 0, y: 0, scale: 1, durationMs: 1000 });
        moveCursorToPoint(w * 0.64, h * 0.44);
      });

      runDraftForElapsed(ms);
    },
    [
      getStageSize,
      moveCursorToPoint,
      moveCursorToSelector,
      onCloseRequest,
      onDemoDraftChange,
      onOpenRequestById,
      onResetWorkspaceForTour,
      onSelectNav,
      onSetSubmitOpen,
      pulseClick,
      runDraftForElapsed,
      setCamera,
      stageRef,
      zoomToSelector,
    ]
  );

  // Seek directly to any chapter/timestamp cleanly
  const seekTo = useCallback(
    (targetMs: number, keepPlaying = true) => {
      const clamped = Math.max(0, Math.min(TOTAL_TOUR_MS, targetMs));
      const chIdx = getChapterIndex(clamped);

      const newFired = new Set<string>();
      const thresholdKeys: Array<[string, number]> = [
        ["0-start", 0],
        ["0-aim-l14", 1400],
        ["1-open-l14", 3000],
        ["1-zoom-journey", 3700],
        ["1-pan-displacement", 6400],
        ["1-zoom-out", 8600],
        ["2-aim-l10", 9500],
        ["2-open-l10", 10100],
        ["2-zoom-summary", 10800],
        ["2-zoom-out", 14100],
        ["3-aim-new", 15000],
        ["3-open-submit", 15600],
        ["3-zoom-modal", 16100],
        ["3-aim-problem", 17900],
        ["3-aim-submit", 19850],
        ["3-click-submit", 20400],
        ["3-close-modal", 21250],
        ["4-aim-insights", 21500],
        ["4-open-insights", 22050],
        ["4-zoom-scorecard", 22650],
        ["4-pan-charts", 24700],
        ["4-outro-zoom-out", 26500],
      ];

      // Mark strictly earlier milestones done, let current chapter's entry milestones fire
      for (const [key, t] of thresholdKeys) {
        if (t < clamped) {
          newFired.add(key);
        }
      }

      // Reset workspace baseline for the target chapter
      setCamera({ x: 0, y: 0, scale: 1, durationMs: 320 });
      onSetSubmitOpen(false);
      onDemoDraftChange(null);
      onCloseRequest();
      lastDraftKeyRef.current = "none";

      if (chIdx === 0) {
        onResetWorkspaceForTour();
        newFired.delete("0-start");
      } else if (chIdx === 1) {
        onSelectNav("all");
        if (clamped < 8600) {
          onOpenRequestById(displacedIdRef.current);
          window.setTimeout(() => {
            if (elapsedRef.current >= 3000 && elapsedRef.current < 8600) {
              zoomToSelector(
                '[data-tour="timing-journey-group"]',
                1.62,
                650,
                0.5,
                0.43,
                true
              );
              moveCursorToSelector(
                '[data-tour="timing-journey-group"]',
                undefined,
                0.45,
                0.45
              );
            }
          }, 120);
        }
      } else if (chIdx === 2) {
        onSelectNav("all");
        if (clamped < 14100) {
          onOpenRequestById(unscheduledIdRef.current);
          window.setTimeout(() => {
            if (elapsedRef.current >= 10100 && elapsedRef.current < 14100) {
              zoomToSelector(
                '[data-tour="timing-summary-card"]',
                1.68,
                650,
                0.52,
                0.42,
                true
              );
              moveCursorToSelector(
                '[data-tour="timing-summary-card"]',
                undefined,
                0.55,
                0.55
              );
            }
          }, 120);
        }
      } else if (chIdx === 3) {
        onSelectNav("all");
        if (clamped >= 15600 && clamped < 21150) {
          onSetSubmitOpen(true);
          window.setTimeout(() => {
            if (elapsedRef.current >= 15600 && elapsedRef.current < 21150) {
              zoomToSelector(
                '[data-tour="submit-modal-fields"]',
                1.5,
                600,
                0.5,
                0.43,
                false
              );
            }
          }, 100);
        }
      } else if (chIdx === 4) {
        if (clamped >= 22050) {
          onSelectNav("insights");
          if (clamped < 24700) {
            window.setTimeout(() => {
              zoomToSelector(
                '[data-tour="insights-scorecard"]',
                1.38,
                650,
                0.5,
                0.4,
                true
              );
            }, 120);
          } else if (clamped < 26500) {
            window.setTimeout(() => {
              zoomToSelector(
                '[data-tour="insights-charts"]',
                1.28,
                650,
                0.5,
                0.46,
                true
              );
            }, 120);
          }
        } else {
          onSelectNav("all");
        }
      }

      firedMilestonesRef.current = newFired;
      elapsedRef.current = clamped;
      finishedRef.current = clamped >= TOTAL_TOUR_MS;
      playingRef.current = keepPlaying && !finishedRef.current;
      lastFrameRef.current = null;
      setElapsedMs(clamped);
      setFinished(finishedRef.current);
      setPlaying(playingRef.current);
      runDraftForElapsed(clamped);
      processMilestones(clamped);
    },
    [
      moveCursorToSelector,
      onCloseRequest,
      onDemoDraftChange,
      onOpenRequestById,
      onResetWorkspaceForTour,
      onSelectNav,
      onSetSubmitOpen,
      processMilestones,
      runDraftForElapsed,
      setCamera,
      zoomToSelector,
    ]
  );

  // Initialize & clean up when open changes
  useEffect(() => {
    if (!open) {
      playingRef.current = false;
      finishedRef.current = false;
      lastFrameRef.current = null;
      firedMilestonesRef.current.clear();
      lastDraftKeyRef.current = "none";
      setPlaying(false);
      setFinished(false);
      setElapsedMs(0);
      return;
    }

    reducedMotionRef.current =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    firedMilestonesRef.current = new Set();
    lastDraftKeyRef.current = "none";
    elapsedRef.current = 0;
    finishedRef.current = false;
    playingRef.current = true;
    lastFrameRef.current = null;
    setElapsedMs(0);
    setFinished(false);
    setPlaying(true);

    // Kick off frame 0 immediately
    processMilestones(0);

    // Wait a tick for layout settle before rAF loop begins advancing cleanly
    let rafId = 0;
    const tick = (now: number) => {
      if (!playingRef.current || finishedRef.current) {
        lastFrameRef.current = now;
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = Math.min(100, Math.max(0, now - lastFrameRef.current));
      lastFrameRef.current = now;

      const nextMs = Math.min(TOTAL_TOUR_MS, elapsedRef.current + delta);
      elapsedRef.current = nextMs;
      processMilestones(nextMs);
      setElapsedMs(nextMs);

      if (nextMs >= TOTAL_TOUR_MS) {
        playingRef.current = false;
        finishedRef.current = true;
        setPlaying(false);
        setFinished(true);
        window.__CLEARLINE_TOUR_DONE__ = true;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keyboard shortcuts: Escape exits, Space toggles play/pause, Left/Right jumps chapters
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      } else if (e.key === " ") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (finishedRef.current) {
          seekTo(0, true);
        } else {
          const next = !playingRef.current;
          playingRef.current = next;
          lastFrameRef.current = null;
          setPlaying(next);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        e.stopImmediatePropagation();
        const cur = getChapterIndex(elapsedRef.current);
        const nextIdx = Math.min(TOUR_CHAPTERS.length - 1, cur + 1);
        seekTo(TOUR_CHAPTERS[nextIdx].startMs, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopImmediatePropagation();
        const cur = getChapterIndex(elapsedRef.current);
        const prevIdx = Math.max(0, cur - 1);
        seekTo(TOUR_CHAPTERS[prevIdx].startMs, true);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose, seekTo]);

  if (!open) return null;

  const chapterIdx = getChapterIndex(elapsedMs);
  const chapter = TOUR_CHAPTERS[chapterIdx];
  const progressPct = Math.min(100, Math.max(0, (elapsedMs / TOTAL_TOUR_MS) * 100));
  const canSubmit = activePersona.role !== "stakeholder";

  function handlePlayPause() {
    if (finishedRef.current) {
      seekTo(0, true);
      return;
    }
    const next = !playingRef.current;
    playingRef.current = next;
    lastFrameRef.current = null;
    setPlaying(next);
  }

  function handleProgressClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(frac * TOTAL_TOUR_MS, true);
  }

  function handleTryYourself() {
    onClose();
    if (canSubmit) {
      window.setTimeout(() => onOpenRealSubmit(), 80);
    }
  }

  return (
    <>
      {/* Subtle click shield during tour playback so stray clicks don't disrupt choreography */}
      <div
        className="pointer-events-auto fixed inset-0 z-[88]"
        aria-hidden="true"
        onClick={(e) => e.stopPropagation()}
      />

      {/* Top-right subtle exit hint (hidden during .mp4 recording) */}
      {!recordMode && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Exit product tour"
          className="animate-fade-in fixed right-4 top-4 z-[96] inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium backdrop-blur-md transition-colors hover:bg-slate-800/95"
          style={{
            backgroundColor: "rgba(15, 23, 42, 0.78)",
            borderColor: "rgba(148, 163, 184, 0.25)",
            color: "#e2e8f0",
            boxShadow: "0 8px 24px rgba(2, 6, 23, 0.28)",
          }}
        >
          <span className="font-mono text-[10px] opacity-75">ESC</span>
          <span className="opacity-40">·</span>
          <span>Exit tour</span>
          <X className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
        </button>
      )}

      {/* Dribbble-style Minimal Floating Video Player HUD (unscaled 1x) */}
      <div
        role="region"
        aria-label="Cinematic product tour controls"
        className="pointer-events-none fixed bottom-5 left-1/2 z-[96] flex w-[min(680px,calc(100vw-2rem))] -translate-x-1/2 flex-col items-center gap-2.5"
      >
        {/* Single Sleek One-Line Chapter Pill */}
        <div
          key={chapter.id}
          className="animate-scale-in pointer-events-auto inline-flex max-w-full items-center gap-2.5 rounded-full border px-4 py-1.5 backdrop-blur-md"
          style={{
            backgroundColor: "rgba(15, 23, 42, 0.88)",
            borderColor: "rgba(129, 140, 248, 0.34)",
            boxShadow: "0 10px 28px rgba(2, 6, 23, 0.34)",
          }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: "#818cf8" }}
            aria-hidden="true"
          />
          <span
            className="shrink-0 font-mono text-[10px] font-bold tracking-wider"
            style={{ color: "#a5b4fc" }}
          >
            {String(chapterIdx + 1).padStart(2, "0")} /{" "}
            {String(TOUR_CHAPTERS.length).padStart(2, "0")}
          </span>
          <span
            className="truncate text-xs font-medium tracking-tight sm:text-[12.5px]"
            style={{ color: "#f8fafc" }}
          >
            {chapter.caption}
          </span>
        </div>

        {/* Minimal Horizontal Video Player Bar */}
        <div
          className="pointer-events-auto flex w-full items-center gap-3 rounded-full border px-2.5 py-2 backdrop-blur-md"
          style={{
            backgroundColor: "rgba(15, 23, 42, 0.9)",
            borderColor: "rgba(148, 163, 184, 0.24)",
            boxShadow: "0 14px 36px rgba(2, 6, 23, 0.42)",
          }}
        >
          {/* Circular Play / Pause / Replay Button */}
          <button
            type="button"
            onClick={handlePlayPause}
            aria-label={
              finished ? "Replay tour" : playing ? "Pause tour" : "Play tour"
            }
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-slate-950 shadow-sm transition-transform hover:scale-105 active:scale-95"
          >
            {finished ? (
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.4} aria-hidden="true" />
            ) : playing ? (
              <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="h-3.5 w-3.5 translate-x-[1px] fill-current"
                aria-hidden="true"
              />
            )}
          </button>

          {/* Progress Scrubber + Chapter Marker Dots */}
          <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Tour playback progress"
              aria-valuemin={0}
              aria-valuemax={Math.round(TOTAL_TOUR_MS / 1000)}
              aria-valuenow={Math.round(elapsedMs / 1000)}
              onClick={handleProgressClick}
              className="group relative h-6 flex-1 cursor-pointer select-none"
            >
              {/* Track background */}
              <div
                className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full"
                style={{ backgroundColor: "rgba(148, 163, 184, 0.28)" }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${progressPct}%`,
                    background: "linear-gradient(90deg, #6366f1 0%, #818cf8 100%)",
                  }}
                />
              </div>

              {/* Clickable Chapter Ticks */}
              {TOUR_CHAPTERS.map((ch, idx) => {
                const leftPct = (ch.startMs / TOTAL_TOUR_MS) * 100;
                const active = idx === chapterIdx;
                const passed = elapsedMs >= ch.startMs;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-label={`Jump to ${ch.label}`}
                    onMouseEnter={() => setHoverChapterIdx(idx)}
                    onMouseLeave={() => setHoverChapterIdx(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      seekTo(ch.startMs, true);
                    }}
                    className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform hover:scale-125"
                    style={{
                      left: `${leftPct}%`,
                      width: active ? 10 : 7,
                      height: active ? 10 : 7,
                      backgroundColor: active
                        ? "#ffffff"
                        : passed
                          ? "#a5b4fc"
                          : "rgba(148, 163, 184, 0.65)",
                      boxShadow: active
                        ? "0 0 0 3px rgba(99, 102, 241, 0.45)"
                        : "none",
                    }}
                  />
                );
              })}

              {/* Subtle hover tooltip for chapter ticks */}
              {hoverChapterIdx !== null && (
                <div
                  className="pointer-events-none absolute -top-7 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    left: `${Math.max(8, Math.min(92, (TOUR_CHAPTERS[hoverChapterIdx].startMs / TOTAL_TOUR_MS) * 100))}%`,
                    backgroundColor: "#0f172a",
                    color: "#e2e8f0",
                    border: "1px solid rgba(148, 163, 184, 0.25)",
                  }}
                >
                  {TOUR_CHAPTERS[hoverChapterIdx].label}
                </div>
              )}
            </div>

            <span
              className="shrink-0 font-mono text-[11px] font-medium tabular-nums"
              style={{ color: "#cbd5e1" }}
            >
              {formatTime(elapsedMs)} / {formatTime(TOTAL_TOUR_MS)}
            </span>
          </div>

          {/* Right Action Buttons (hidden in recordMode for ultra-clean .mp4 export) */}
          {!recordMode && (
            <div className="flex shrink-0 items-center gap-1.5 border-l border-slate-700/80 pl-2.5">
              <button
                type="button"
                onClick={handleTryYourself}
                className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold text-white transition-all hover:brightness-110"
                style={{ backgroundColor: "#6366f1" }}
              >
                {canSubmit && <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{canSubmit ? "Try it yourself" : "Explore workspace"}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close tour"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
