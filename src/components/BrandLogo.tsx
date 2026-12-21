"use client";

import { useId } from "react";

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 32, className = "" }: BrandLogoProps) {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, "");
  const bgId = `cl-bg-${safeId}`;
  const rimId = `cl-rim-${safeId}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 rounded-[9px] ${className}`.trim()}
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="0"
          y1="0"
          x2="36"
          y2="36"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="55%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#3730a3" />
        </linearGradient>
        <linearGradient
          id={rimId}
          x1="0"
          y1="0"
          x2="0"
          y2="36"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="9" fill={`url(#${bgId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="8.25"
        fill="none"
        stroke={`url(#${rimId})`}
        strokeWidth="1"
      />
      <line
        x1="8.5"
        y1="13.5"
        x2="27.5"
        y2="13.5"
        stroke="#ffffff"
        strokeOpacity="0.76"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="3.2 4.2"
      />
      <line
        x1="8.5"
        y1="22.5"
        x2="21.5"
        y2="22.5"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="26.2" cy="22.5" r="3.4" fill="#34d399" />
      <circle
        cx="26.2"
        cy="22.5"
        r="3.4"
        fill="none"
        stroke="#3730a3"
        strokeWidth="0.9"
        strokeOpacity="0.35"
      />
    </svg>
  );
}
