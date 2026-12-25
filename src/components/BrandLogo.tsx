"use client";

import { useId } from "react";

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 38, className = "" }: BrandLogoProps) {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, "");
  const bgId = `vt-bg-${safeId}`;
  const rimId = `vt-rim-${safeId}`;
  const clipId = `vt-clip-${safeId}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 rounded-[22%] ${className}`.trim()}
      style={{ width: size, height: size }}
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1AB373" />
          <stop offset="100%" stopColor="#0E7A4D" />
        </linearGradient>
        <linearGradient
          id={rimId}
          x1="0"
          y1="0"
          x2="0"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.03" />
        </linearGradient>
        {/* Clean flat baseline clip at y=52.8 so R leg and T foot align perfectly */}
        <clipPath id={clipId}>
          <rect x="0" y="0" width="64" height="52.8" />
        </clipPath>
      </defs>

      {/* Full-bleed emerald tile */}
      <rect width="64" height="64" rx="14" fill={`url(#${bgId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="13.25"
        fill="none"
        stroke={`url(#${rimId})`}
        strokeWidth="1.2"
      />

      <g clipPath={`url(#${clipId})`} transform="translate(0.5, 0)">
        {/* Upper R stem stub (separated cleanly above T crossbar) */}
        <path
          d="M 19.6 11.2 H 26.6 V 18.6 H 22.2 V 14.0 C 22.2 12.6 21.1 11.6 19.6 11.2 Z"
          fill="#FFFFFF"
        />

        {/* T horizontal crossbar with subtle bracketed diamond tips */}
        <path
          d="M 12.4 21.6 H 36.4 L 38.8 25.2 H 35.6 L 34.0 24.8 H 14.8 L 13.2 25.2 H 10.0 Z"
          fill="#FFFFFF"
        />

        {/* T vertical stem with grounded subtle foot flare */}
        <path
          d="M 22.2 24.4 H 26.6 V 49.4 C 26.6 51.4 27.6 52.3 29.2 52.8 H 19.6 C 21.2 52.3 22.2 51.4 22.2 49.4 Z"
          fill="#FFFFFF"
        />

        {/* Sweeping R bowl -> inner hairpin U-turn -> graceful curved R leg */}
        <path
          d="M 24.4 13.4 H 34.4 C 44.4 13.4 49.6 17.8 49.6 23.6 C 49.6 29.2 44.2 33.4 36.0 33.4 H 35.2 C 31.6 33.4 31.6 39.2 35.2 39.2 C 41.0 39.2 45.6 42.6 49.8 54.0"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.4"
          strokeLinecap="butt"
          strokeLinejoin="round"
        />
        {/* Smooth right-foot flare matching T's curved base */}
        <path
          d="M 47.0 47.8 C 48.6 50.8 50.4 52.2 52.6 52.8 H 46.8 Z"
          fill="#FFFFFF"
        />
      </g>
    </svg>
  );
}
