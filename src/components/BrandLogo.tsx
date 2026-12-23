"use client";

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 32, className = "" }: BrandLogoProps) {
  return (
    <img
      src="/treesyt-logo.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className={`shrink-0 rounded-[9px] object-cover ${className}`.trim()}
      style={{ width: size, height: size }}
    />
  );
}
