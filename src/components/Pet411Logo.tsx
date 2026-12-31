import React from 'react';
import logoEmblemUrl from '../assets/images/pet411_logo_emblem_1798698659661.jpg';

interface Pet411LogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function Pet411Logo({
  variant = 'dark',
  size = 'md',
  showWordmark = true,
  className = '',
}: Pet411LogoProps) {
  const iconSizes = {
    sm: 'w-9 h-9 rounded-xl',
    md: 'w-10 h-10 rounded-xl',
    lg: 'w-16 h-16 rounded-2xl',
  };

  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  const badgeSizes = {
    sm: 'text-xs px-1.5 py-0.5',
    md: 'text-sm px-2 py-0.5',
    lg: 'text-base px-2.5 py-0.5',
  };

  return (
    <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
      {/* Custom Golden Paw-Heart Shield Emblem */}
      <span
        className={`${iconSizes[size]} shrink-0 overflow-hidden bg-[#111111] border-2 inline-flex items-center justify-center shadow-sm ${
          variant === 'dark' ? 'border-[#FACC15]/85' : 'border-[#111111]'
        }`}
      >
        <img
          src={logoEmblemUrl}
          alt="PET411 logo emblem"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-[1.35]"
        />
      </span>

      {/* Bold Geometric PET411 Wordmark */}
      {showWordmark && (
        <span className={`font-display font-extrabold tracking-tight inline-flex items-center gap-1 leading-none ${textSizes[size]}`}>
          <span className={variant === 'dark' ? 'text-white' : 'text-[#111111]'}>PET</span>
          <span
            className={`font-mono-num font-extrabold rounded-md tracking-tighter ${badgeSizes[size]}`}
            style={{
              backgroundColor: '#FACC15',
              color: '#111111',
            }}
          >
            411
          </span>
        </span>
      )}
    </span>
  );
}
