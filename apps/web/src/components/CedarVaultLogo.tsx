'use client';

import React from 'react';

interface CedarVaultLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  title?: string;
  subtitle?: string;
  animated?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 36,
  md: 40,
  lg: 48,
};

/**
 * Refined cloud + negative-space document mark inspired by the CloudVault concept,
 * adapted to CedarVault's warm-neutral + forest emerald + terracotta palette (zero blue).
 */
export function CedarVaultMark({
  size = 40,
  animated = false,
  className = '',
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${animated ? 'animate-pulse' : ''} shrink-0 ${className}`}
      aria-label="CedarVault Logo"
    >
      <defs>
        <linearGradient id="cedarCloudGrad" x1="10" y1="14" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#278259" />
          <stop offset="100%" stopColor="#195a3d" />
        </linearGradient>
        <mask id="cedarDocCutout">
          <rect width="64" height="64" fill="white" />
          {/* Crisp folded-corner document cutout in negative space */}
          <path
            d="M24 25.5C24 24.1193 25.1193 23 26.5 23H34.5L41 29.5V43.5C41 44.8807 39.8807 46 38.5 46H26.5C25.1193 46 24 44.8807 24 43.5V25.5Z"
            fill="black"
          />
        </mask>
      </defs>

      {/* Clean cloud silhouette with negative-space document cutout */}
      <path
        d="M19.5 50H46C52.6274 50 58 44.6274 58 38C58 32.0235 53.6305 27.0685 47.912 26.1506C46.0772 18.6135 39.2869 13 31.2 13C21.7007 13 14 20.7007 14 30.2C14 30.7279 14.0238 31.2503 14.0703 31.7662C9.48324 33.0402 6 37.2469 6 42.25C6 46.5302 9.46979 50 13.75 50H19.5Z"
        fill="url(#cedarCloudGrad)"
        mask="url(#cedarDocCutout)"
      />

      {/* Subtle warm terracotta folded-corner accent inside the cutout */}
      <path d="M34.5 23V27.5C34.5 28.6046 35.3954 29.5 36.5 29.5H41L34.5 23Z" fill="#d96b27" />
    </svg>
  );
}

export function CedarVaultLogo({
  size = 'md',
  showText = true,
  title,
  subtitle,
  animated = false,
  className = '',
}: CedarVaultLogoProps) {
  const px = SIZE_MAP[size];
  const textSize = size === 'lg' ? 'text-xl' : size === 'md' ? 'text-lg' : 'text-base';

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <CedarVaultMark size={px} animated={animated} />
      {showText && (
        <div>
          {title ? (
            <div className={`font-bold tracking-tight leading-none ${textSize}`}>{title}</div>
          ) : (
            <div className={`font-bold tracking-tight leading-none ${textSize}`}>
              <span style={{ color: 'var(--text-primary)' }}>Cedar</span>
              <span style={{ color: 'var(--accent-primary)' }}>Vault</span>
            </div>
          )}
          {subtitle && (
            <div className="text-[11px] mt-1 leading-none" style={{ color: 'var(--text-muted)' }}>
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
