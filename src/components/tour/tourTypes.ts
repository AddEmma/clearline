export type TourTrack = "department" | "product";
export type PlaybackSpeed = 1 | 1.25 | 1.5;

export const CHAPTER_MS = 7000;

export interface TourChapter {
  id: string;
  shortLabel: string;
  label: string;
  caption: string;
  audioUrl: string;
  startMs: number;
  endMs: number;
}

export interface Keyframe {
  t: number; // local chapter ms (0..CHAPTER_MS)
  x: number; // % of stage width
  y: number; // % of stage height
  scale?: number;
  originX?: number;
  originY?: number;
  click?: boolean;
}

export function interpolateKeyframes(
  frames: readonly Keyframe[],
  localMs: number
): {
  x: number;
  y: number;
  scale: number;
  originX: number;
  originY: number;
} {
  if (localMs <= frames[0].t) {
    return {
      x: frames[0].x,
      y: frames[0].y,
      scale: frames[0].scale ?? 1,
      originX: frames[0].originX ?? 50,
      originY: frames[0].originY ?? 50,
    };
  }
  const last = frames[frames.length - 1];
  if (localMs >= last.t) {
    return {
      x: last.x,
      y: last.y,
      scale: last.scale ?? 1,
      originX: last.originX ?? 50,
      originY: last.originY ?? 50,
    };
  }
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (localMs >= a.t && localMs <= b.t) {
      const span = Math.max(1, b.t - a.t);
      const raw = (localMs - a.t) / span;
      // smoothstep easing
      const ease = raw * raw * (3 - 2 * raw);
      const lerp = (v1: number, v2: number) => v1 + (v2 - v1) * ease;
      return {
        x: lerp(a.x, b.x),
        y: lerp(a.y, b.y),
        scale: lerp(a.scale ?? 1, b.scale ?? 1),
        originX: lerp(a.originX ?? 50, b.originX ?? 50),
        originY: lerp(a.originY ?? 50, b.originY ?? 50),
      };
    }
  }
  return { x: 50, y: 50, scale: 1, originX: 50, originY: 50 };
}

export function activeRipple(
  frames: readonly Keyframe[],
  localMs: number
): {
  x: number;
  y: number;
  key: number;
} | null {
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (!f.click) continue;
    const diff = localMs - f.t;
    if (diff >= 0 && diff < 650) {
      return { x: f.x, y: f.y, key: f.t };
    }
  }
  return null;
}

export function formatTime(ms: number, maxMs: number): string {
  const maxSec = Math.max(0, Math.round(maxMs / 1000));
  const sec = Math.max(0, Math.min(maxSec, Math.floor(ms / 1000)));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function typingSlice(
  full: string,
  localMs: number,
  start: number,
  end: number
): string {
  if (localMs < start) return "";
  if (localMs >= end) return full;
  const frac = (localMs - start) / Math.max(1, end - start);
  return full.slice(0, Math.ceil(frac * full.length));
}
