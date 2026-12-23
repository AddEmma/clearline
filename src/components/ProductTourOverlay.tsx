"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { AuthUser } from "@/lib/types";
import { DepartmentScene } from "./tour/DepartmentScenes";
import { ProductManagerScene } from "./tour/ProductManagerScenes";
import {
  DEPT_CHAPTERS,
  DEPT_KEYFRAMES,
  PM_CHAPTERS,
  PM_KEYFRAMES,
} from "./tour/tourData";
import {
  CHAPTER_MS,
  activeRipple,
  formatTime,
  interpolateKeyframes,
  type PlaybackSpeed,
  type TourTrack,
} from "./tour/tourTypes";

const SPEED_OPTIONS: readonly PlaybackSpeed[] = [1, 1.25, 1.5];

interface ProductTourOverlayProps {
  open: boolean;
  activePersona: AuthUser;
  onClose: () => void;
  onOpenRealSubmit?: () => void;
}

export function ProductTourOverlay({
  open,
  activePersona,
  onClose,
  onOpenRealSubmit,
}: ProductTourOverlayProps) {
  const defaultTrack: TourTrack =
    activePersona.role === "product" ? "product" : "department";
  const [track, setTrack] = useState<TourTrack>(defaultTrack);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [muted, setMuted] = useState(false);
  const [seekSeq, setSeekSeq] = useState(0);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const elapsedRef = useRef(0);
  const playingRef = useRef(false);
  const finishedRef = useRef(false);
  const speedRef = useRef<PlaybackSpeed>(1);
  const mutedRef = useRef(false);
  const lastFrameRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const loadedAudioUrlRef = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageScale, setStageScale] = useState(920 / 1280);
  const chapterBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const chapters = track === "product" ? PM_CHAPTERS : DEPT_CHAPTERS;
  const keyframes = track === "product" ? PM_KEYFRAMES : DEPT_KEYFRAMES;
  const chapterCount = chapters.length;
  const totalTourMs = chapterCount * CHAPTER_MS;
  const totalTourMsRef = useRef(totalTourMs);
  totalTourMsRef.current = totalTourMs;
  const chapterCountRef = useRef(chapterCount);
  chapterCountRef.current = chapterCount;

  const seekTo = useCallback((targetMs: number, keepPlaying = true) => {
    const maxMs = totalTourMsRef.current;
    const clamped = Math.max(0, Math.min(maxMs, targetMs));
    elapsedRef.current = clamped;
    finishedRef.current = clamped >= maxMs;
    playingRef.current = keepPlaying && !finishedRef.current;
    lastFrameRef.current = null;
    setElapsedMs(clamped);
    setFinished(finishedRef.current);
    setPlaying(playingRef.current);
    setSeekSeq((n) => n + 1);
  }, []);

  const handleTrackSwitch = useCallback(
    (next: TourTrack) => {
      setTrack(next);
      const nextMax =
        (next === "product" ? PM_CHAPTERS.length : DEPT_CHAPTERS.length) *
        CHAPTER_MS;
      totalTourMsRef.current = nextMax;
      chapterCountRef.current =
        next === "product" ? PM_CHAPTERS.length : DEPT_CHAPTERS.length;
      seekTo(0, true);
    },
    [seekTo]
  );

  const handleCycleSpeed = useCallback(() => {
    setSpeed((prev) => {
      const idx = SPEED_OPTIONS.indexOf(prev);
      const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
      speedRef.current = next;
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = next;
    if (
      !next &&
      playingRef.current &&
      !finishedRef.current &&
      audio.paused &&
      (!Number.isFinite(audio.duration) ||
        audio.currentTime < audio.duration - 0.05)
    ) {
      void audio.play().catch(() => {});
    }
  }, []);

  // Start playback whenever modal opens
  useEffect(() => {
    if (!open) {
      playingRef.current = false;
      lastFrameRef.current = null;
      setPlaying(false);
      audioRef.current?.pause();
      loadedAudioUrlRef.current = null;
      return;
    }

    setReducedMotion(
      typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );
    const nextTrack: TourTrack =
      activePersona.role === "product" ? "product" : "department";
    setTrack(nextTrack);
    setMuted(false);
    mutedRef.current = false;
    const nextCount =
      nextTrack === "product" ? PM_CHAPTERS.length : DEPT_CHAPTERS.length;
    totalTourMsRef.current = nextCount * CHAPTER_MS;
    chapterCountRef.current = nextCount;
    elapsedRef.current = 0;
    finishedRef.current = false;
    playingRef.current = true;
    lastFrameRef.current = null;
    setElapsedMs(0);
    setFinished(false);
    setPlaying(true);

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
      const maxMs = totalTourMsRef.current;
      const nextMs = Math.min(
        maxMs,
        elapsedRef.current + delta * speedRef.current
      );
      elapsedRef.current = nextMs;
      setElapsedMs(nextMs);

      if (nextMs >= maxMs) {
        playingRef.current = false;
        finishedRef.current = true;
        setPlaying(false);
        setFinished(true);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, activePersona.role]);

  // Keyboard shortcuts: Escape closes, Space toggles play/pause, Left/Right jumps chapters
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      const lastIdx = Math.max(0, chapterCountRef.current - 1);
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === " ") {
        e.preventDefault();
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
        const cur = Math.min(lastIdx, Math.floor(elapsedRef.current / CHAPTER_MS));
        seekTo(Math.min(lastIdx, cur + 1) * CHAPTER_MS, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const cur = Math.min(lastIdx, Math.floor(elapsedRef.current / CHAPTER_MS));
        seekTo(Math.max(0, cur - 1) * CHAPTER_MS, true);
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        handleToggleMute();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, seekTo, handleToggleMute]);

  const chapterIdx = Math.min(
    chapterCount - 1,
    Math.floor(elapsedMs / CHAPTER_MS)
  );

  // Sync voiceover narration clip on chapter change / manual seek
  useEffect(() => {
    if (!open) return;
    const audio = audioRef.current;
    if (!audio) return;
    const activeChapters = track === "product" ? PM_CHAPTERS : DEPT_CHAPTERS;
    const activeChapter = activeChapters[chapterIdx];
    if (!activeChapter) return;
    const localSec =
      Math.max(0, Math.min(CHAPTER_MS, elapsedRef.current - chapterIdx * CHAPTER_MS)) /
      1000;

    if (loadedAudioUrlRef.current !== activeChapter.audioUrl) {
      loadedAudioUrlRef.current = activeChapter.audioUrl;
      audio.pause();
      audio.src = activeChapter.audioUrl;
      audio.playbackRate = speedRef.current;
      audio.muted = mutedRef.current;

      if (localSec > 0.08) {
        const onLoaded = () => {
          if (loadedAudioUrlRef.current !== activeChapter.audioUrl) return;
          if (Number.isFinite(audio.duration) && localSec >= audio.duration) {
            audio.pause();
            return;
          }
          audio.currentTime = localSec;
          if (playingRef.current && !finishedRef.current) {
            void audio.play().catch(() => {});
          }
        };
        audio.addEventListener("loadedmetadata", onLoaded, { once: true });
        audio.load();
      } else {
        audio.currentTime = 0;
        if (playingRef.current && !finishedRef.current) {
          void audio.play().catch(() => {});
        }
      }

      const nextChapter = activeChapters[chapterIdx + 1];
      if (nextChapter && typeof Audio !== "undefined") {
        const pre = new Audio(nextChapter.audioUrl);
        pre.preload = "auto";
        preloadAudioRef.current = pre;
      }
    } else {
      audio.playbackRate = speedRef.current;
      audio.muted = mutedRef.current;
      if (Number.isFinite(audio.duration) && localSec >= audio.duration - 0.05) {
        audio.pause();
      } else {
        try {
          audio.currentTime = localSec;
        } catch {
          // ignore if metadata is not yet ready
        }
        if (playingRef.current && !finishedRef.current) {
          void audio.play().catch(() => {});
        }
      }
    }
  }, [open, track, chapterIdx, seekSeq]);

  // Sync play / pause / finish state with voiceover audio
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!open || !playing || finished) {
      audio.pause();
      return;
    }
    audio.playbackRate = speedRef.current;
    audio.muted = mutedRef.current;
    if (
      audio.paused &&
      (!Number.isFinite(audio.duration) ||
        audio.currentTime < audio.duration - 0.05)
    ) {
      void audio.play().catch(() => {});
    }
  }, [open, playing, finished]);

  // Live speed & mute sync
  useEffect(() => {
    const audio = audioRef.current;
    if (!open || !audio) return;
    audio.playbackRate = speed;
    audio.muted = muted;
  }, [open, speed, muted]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      preloadAudioRef.current?.pause();
    };
  }, []);

  // Keep the 1280×720 real-UI virtual viewport cleanly fitted to the 16:9 stage
  useEffect(() => {
    if (!open) return;
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setStageScale(w / 1280);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [open]);

  // Auto-scroll active chapter pill into view
  useEffect(() => {
    if (!open) return;
    const btn = chapterBtnRefs.current[chapterIdx];
    btn?.scrollIntoView({
      inline: "nearest",
      block: "nearest",
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [open, chapterIdx, track, reducedMotion]);

  if (!open) return null;

  const localMs =
    elapsedMs >= totalTourMs
      ? CHAPTER_MS
      : elapsedMs - chapterIdx * CHAPTER_MS;
  const chapter = chapters[chapterIdx];
  const frames = keyframes[chapterIdx];
  const pose = interpolateKeyframes(frames, localMs);
  const ripple = activeRipple(frames, localMs);
  const progressPct = Math.min(
    100,
    Math.max(0, (elapsedMs / totalTourMs) * 100)
  );
  const stepText = `${String(chapterIdx + 1).padStart(2, "0")} / ${String(
    chapterCount
  ).padStart(2, "0")}`;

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

  function handleScrub(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekTo(frac * totalTourMs, playingRef.current || finishedRef.current);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-tour-title"
      className="animate-fade-in fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: "var(--backdrop)" }}
      onClick={onClose}
    >
      <div
        className="animate-scale-in w-full max-w-[920px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)]"
        style={{ boxShadow: "var(--shadow-popover)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-surface)] px-4 py-2.5">
          <div className="flex items-center gap-3">
            <h2
              id="quick-tour-title"
              className="font-display text-sm font-semibold text-[var(--text-primary)]"
            >
              Quick Tour
            </h2>
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => handleTrackSwitch("department")}
                className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                  track === "department"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Department
              </button>
              <button
                type="button"
                onClick={() => handleTrackSwitch("product")}
                className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                  track === "product"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Product Manager
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--accent-text)] sm:inline-flex">
              {stepText} · {chapter.label}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick tour"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 16:9 Scaled Real-UI Stage (1280×720 virtual desktop) */}
        <div
          ref={stageRef}
          className="relative aspect-[16/9] w-full select-none overflow-hidden border-y border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
        >
          <div
            className="pointer-events-none select-none overflow-hidden"
            style={{
              width: 1280,
              height: 720,
              transform: `scale(${stageScale})`,
              transformOrigin: "top left",
            }}
          >
            {track === "department" ? (
              <DepartmentScene chapterIdx={chapterIdx} localMs={localMs} />
            ) : (
              <ProductManagerScene chapterIdx={chapterIdx} localMs={localMs} />
            )}
          </div>

          {/* Click Ripple */}
          {ripple && (
            <span
              key={`${track}-${chapterIdx}-${ripple.key}`}
              className="animate-tour-ripple pointer-events-none absolute z-30 rounded-full border-2"
              style={{
                left: `${ripple.x}%`,
                top: `${ripple.y}%`,
                width: 26,
                height: 26,
                borderColor: "#1ab373",
                backgroundColor: "rgba(26, 179, 115, 0.25)",
              }}
            />
          )}

          {/* Animated Vector Pointer Cursor */}
          {!reducedMotion && (
            <div
              className="pointer-events-none absolute z-40"
              style={{
                left: `${pose.x}%`,
                top: `${pose.y}%`,
                transform: `translate(-4px, -2px) scale(${ripple ? 0.86 : 1})`,
                filter: "drop-shadow(0 4px 10px rgba(2, 6, 23, 0.4))",
              }}
              aria-hidden="true"
            >
              <svg
                width="20"
                height="20"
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
          )}
        </div>

        {/* Dedicated Caption Bar (below stage so it never overlaps any UI) */}
        <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2">
          <span className="shrink-0 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-text)]">
            {stepText}
          </span>
          <p
            key={`${track}-${chapter.id}`}
            className="animate-fade-in min-w-0 truncate text-xs font-medium text-[var(--text-primary)]"
          >
            {chapter.caption}
          </p>
        </div>

        {/* Clickable Chapter Navigation Strip */}
        <div
          role="tablist"
          aria-label="Tour chapters"
          className="board-scroll flex items-center gap-1.5 overflow-x-auto border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-3 py-2"
        >
          {chapters.map((ch, idx) => {
            const active = idx === chapterIdx;
            const passed = elapsedMs >= ch.endMs;
            return (
              <button
                key={ch.id}
                ref={(el) => {
                  chapterBtnRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => seekTo(ch.startMs, true)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]"
                    : passed
                      ? "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-border)]"
                      : "border-transparent bg-transparent text-[var(--text-muted)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span
                  className={`font-mono text-[9.5px] font-bold ${
                    active
                      ? "text-[var(--accent)]"
                      : passed
                        ? "text-[var(--committed-text)]"
                        : "opacity-70"
                  }`}
                >
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span>{ch.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Video Player Controls Bar */}
        <div className="flex items-center gap-2.5 bg-[var(--bg-surface)] px-4 py-2.5">
          <button
            type="button"
            onClick={handlePlayPause}
            aria-label={
              finished ? "Replay tour" : playing ? "Pause tour" : "Play tour"
            }
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-sm transition-transform hover:scale-105 active:scale-95"
          >
            {finished ? (
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            ) : playing ? (
              <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="h-3.5 w-3.5 translate-x-[1px] fill-current"
                aria-hidden="true"
              />
            )}
          </button>

          <div className="hidden items-center gap-0.5 sm:flex">
            <button
              type="button"
              onClick={() =>
                seekTo(Math.max(0, chapterIdx - 1) * CHAPTER_MS, true)
              }
              disabled={chapterIdx === 0}
              aria-label="Previous chapter"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                seekTo(
                  Math.min(chapterCount - 1, chapterIdx + 1) * CHAPTER_MS,
                  true
                )
              }
              disabled={chapterIdx === chapterCount - 1}
              aria-label="Next chapter"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Interactive Scrubber + Chapter Dots */}
          <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Tour playback progress"
              aria-valuemin={0}
              aria-valuemax={Math.round(totalTourMs / 1000)}
              aria-valuenow={Math.round(elapsedMs / 1000)}
              onClick={handleScrub}
              className="relative h-6 flex-1 cursor-pointer select-none"
            >
              <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-[var(--border-hairline)]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${progressPct}%`,
                    background:
                      "linear-gradient(90deg, #107c4f 0%, #1ab373 100%)",
                  }}
                />
              </div>

              {chapters.map((ch, idx) => {
                const leftPct = (ch.startMs / totalTourMs) * 100;
                const active = idx === chapterIdx;
                const passed = elapsedMs >= ch.startMs;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    aria-label={`Jump to step ${idx + 1}: ${ch.label}`}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onMouseLeave={() => setHoverIdx(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      seekTo(ch.startMs, true);
                    }}
                    className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full transition-transform hover:scale-125"
                    style={{
                      left: `${leftPct}%`,
                      width: active ? 11 : 7,
                      height: active ? 11 : 7,
                      backgroundColor: active
                        ? "#ffffff"
                        : passed
                          ? "var(--accent)"
                          : "var(--border-strong)",
                      border: active ? "2px solid var(--accent)" : "none",
                      boxShadow: active
                        ? "0 0 0 3px var(--accent-soft)"
                        : "none",
                    }}
                  />
                );
              })}

              {hoverIdx !== null && (
                <div
                  className="pointer-events-none absolute -top-7 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] shadow-sm"
                  style={{
                    left: `${Math.max(
                      10,
                      Math.min(90, (chapters[hoverIdx].startMs / totalTourMs) * 100)
                    )}%`,
                  }}
                >
                  {hoverIdx + 1}. {chapters[hoverIdx].label}
                </div>
              )}
            </div>

            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {formatTime(elapsedMs, totalTourMs)} /{" "}
              {formatTime(totalTourMs, totalTourMs)}
            </span>
          </div>

          {/* Hidden Narration Audio Element */}
          <audio
            ref={audioRef}
            preload="auto"
            aria-hidden="true"
            className="hidden"
          />

          {/* Mute / Unmute Narration Toggle */}
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? "Unmute narration" : "Mute narration"}
            aria-pressed={muted}
            title={muted ? "Unmute narration (M)" : "Mute narration (M)"}
            className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
              muted
                ? "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                : "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:border-[var(--accent)]"
            }`}
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {/* Playback Speed Toggle */}
          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label={`Playback speed ${speed}x. Click to change.`}
            title="Change playback speed"
            className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
          >
            {speed}×
          </button>

          {activePersona.role === "requester" && onOpenRealSubmit ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRealSubmit();
              }}
              className="hidden h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-fg)] transition-colors hover:bg-[var(--accent-hover)] sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Request</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="hidden h-8 shrink-0 cursor-pointer items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] sm:inline-flex"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
