import React from 'react';

/**
 * Exact capsule-H monogram mark inspired by the HEAL Aesthetic Clinic logo.
 */
export const HealMonogramIcon: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-9 h-9',
  color = '#8B5A2B',
}) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    {/* Left pill pillar */}
    <rect x="10" y="6" width="13" height="52" rx="6.5" fill={color} />
    {/* Right pill pillar */}
    <rect x="41" y="6" width="13" height="52" rx="6.5" fill={color} />
    {/* Center interlocking hourglass/loop bridge */}
    <path
      d="M23 20C28 20 30 26 32 32C34 26 36 20 41 20V44C36 44 34 38 32 32C30 38 28 44 23 44V20Z"
      fill={color}
    />
  </svg>
);

export const HealBrandLockup: React.FC<{ dark?: boolean }> = ({ dark = false }) => (
  <div className="flex items-center gap-2.5">
    <HealMonogramIcon className="w-9 h-9 shrink-0" color={dark ? '#F5B461' : '#8B5A2B'} />
    <div className="leading-none">
      <div
        className={`font-heal-display text-2xl font-bold tracking-tight ${
          dark ? 'text-[#FAF5EE]' : 'text-[#24160C]'
        }`}
      >
        HEAL
      </div>
      <div
        className={`text-[9px] font-semibold tracking-[0.26em] uppercase mt-0.5 ${
          dark ? 'text-[#E5C69A]' : 'text-[#6E4926]'
        }`}
      >
        Aesthetic Clinic
      </div>
    </div>
  </div>
);

/**
 * Subtle repeating hairline capsule-H background pattern matching the hero backdrop.
 */
export const HealWatermarkPattern: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg className={className} width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <pattern id="heal-capsule-pattern" width="44" height="56" patternUnits="userSpaceOnUse">
        <rect x="6" y="4" width="10" height="48" rx="5" fill="none" stroke="#DFC8A6" strokeWidth="1.2" />
        <rect x="28" y="4" width="10" height="48" rx="5" fill="none" stroke="#DFC8A6" strokeWidth="1.2" />
        <path
          d="M16 16C20 16 21 22 22 28C23 22 24 16 28 16M16 40C20 40 21 34 22 28C23 34 24 40 28 40"
          fill="none"
          stroke="#DFC8A6"
          strokeWidth="1.2"
        />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill="url(#heal-capsule-pattern)" />
  </svg>
);
