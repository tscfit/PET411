import React, { useEffect, useState } from 'react';
import {
  getCloudMediaDataUrl,
  getMediaObjectUrl,
  subscribeMediaVaultChanges,
} from '../lib/mediaVault';
import { getSpeciesTheme } from '../lib/speciesThemes';
import type { Pet, PetSpecies } from '../types/pet411';

export function SpeciesEmblem({
  species,
  className = 'w-6 h-6',
}: {
  species: PetSpecies;
  className?: string;
}) {
  switch (species) {
    case 'dog':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M5 10c-1.5-2-2-4.5-1-6 1.5-1 3.5.5 4.5 2h7c1-1.5 3-3 4.5-2 1 1.5.5 4-1 6" />
          <path d="M6 10v5a6 6 0 0 0 12 0v-5" />
          <circle cx="9.5" cy="12" r="0.8" fill="currentColor" />
          <circle cx="14.5" cy="12" r="0.8" fill="currentColor" />
          <path d="M10.8 15.2c.6.5 1.8.5 2.4 0" />
          <path d="M12 14v1.5" />
        </svg>
      );
    case 'cat':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M5 11V5l4 3h6l4-3v6a7 7 0 0 1-14 0Z" />
          <circle cx="9.5" cy="12" r="0.8" fill="currentColor" />
          <circle cx="14.5" cy="12" r="0.8" fill="currentColor" />
          <path d="M11 14.8l1 .8 1-.8" />
          <path d="M3 13h2.5M18.5 13H21" />
        </svg>
      );
    case 'bird':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M16 7h.01" />
          <path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20" />
          <path d="m20 7 2 .5-2 .5" />
          <path d="M10 18v3M14 17.75V21" />
          <path d="M7 18a6 6 0 0 0 3.84-10.61" />
        </svg>
      );
    case 'reptile':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M4 16c2-5 6-8 11-8 2.5 0 4.5 1 5 2.5-.5 1.5-2.5 2.5-5 2.5-3 0-5 1.5-6.5 4" />
          <path d="M7 12l-2-2.5M12 9.5l1-3M14 13l1.5 3.5M9.5 15l1 3.5" />
          <circle cx="17" cy="10" r="0.7" fill="currentColor" />
        </svg>
      );
    case 'fish':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M6.5 12c2.5-4 6.5-6 11-5-1 2.2-1 7.8 0 10-4.5 1-8.5-1-11-5Z" />
          <path d="M6.5 12 3 8.5v7L6.5 12Z" />
          <circle cx="14.5" cy="11" r="0.8" fill="currentColor" />
          <path d="M11 8.5c.8 2 .8 5 0 7" />
        </svg>
      );
    case 'rabbit':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M9 10c-1-3.5-1-6.5.5-7 1.5-.5 2.2 2.5 2.3 5.5" />
          <path d="M15 10c1-3.5 1-6.5-.5-7-1.5-.5-2.2 2.5-2.3 5.5" />
          <path d="M6.5 14.5a5.5 5.5 0 1 0 11 0 5.5 5.5 0 1 0-11 0Z" />
          <circle cx="10" cy="14" r="0.7" fill="currentColor" />
          <circle cx="14" cy="14" r="0.7" fill="currentColor" />
          <path d="M11.3 16.5h1.4" />
        </svg>
      );
    case 'horse':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M7 20v-7l3-5 1-4 3 2 5 4-1.5 3.5-3.5-.5-1.5 2V20" />
          <circle cx="14" cy="9.5" r="0.7" fill="currentColor" />
          <path d="M7 13c-1.5 1-2.5 3-2.5 5" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <circle cx="7" cy="9" r="1.8" />
          <circle cx="12" cy="6.5" r="1.8" />
          <circle cx="17" cy="9" r="1.8" />
          <path d="M7.5 15.5c0-2.2 2-4 4.5-4s4.5 1.8 4.5 4c0 1.8-1.3 3-3 3h-3c-1.7 0-3-1.2-3-3Z" />
        </svg>
      );
  }
}

export function PetAvatar({
  pet,
  size = 'md',
  className = '',
}: {
  pet: Pick<Pet, 'name' | 'species' | 'photoUrl' | 'photoLocalId'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const [vaultTick, setVaultTick] = useState(0);
  const [localSrc, setLocalSrc] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    return subscribeMediaVaultChanges(() => setVaultTick((t) => t + 1));
  }, []);

  const cloudDataUrl = pet.photoLocalId ? getCloudMediaDataUrl(pet.photoLocalId) : null;

  useEffect(() => {
    let active = true;
    let revokeUrl: string | null = null;
    setImgFailed(false);

    if (cloudDataUrl) {
      setLocalSrc(null);
      return;
    }

    if (pet.photoLocalId) {
      getMediaObjectUrl(pet.photoLocalId)
        .then((url) => {
          if (!active) {
            if (url) URL.revokeObjectURL(url);
            return;
          }
          revokeUrl = url;
          setLocalSrc(url);
        })
        .catch(() => {
          if (active) setLocalSrc(null);
        });
    } else {
      setLocalSrc(null);
    }

    return () => {
      active = false;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [pet.photoLocalId, pet.photoUrl, cloudDataUrl, vaultTick]);

  const theme = getSpeciesTheme(pet.species);
  const resolvedSrc = cloudDataUrl || localSrc || pet.photoUrl || theme.presetPhotoUrl;

  const sizeMap = {
    xs: 'w-8 h-8 rounded-full',
    sm: 'w-10 h-10 rounded-full',
    md: 'w-12 h-12 rounded-2xl',
    lg: 'w-16 h-16 rounded-2xl',
    xl: 'w-20 h-20 rounded-3xl',
  };

  const iconSizeMap = {
    xs: 'w-4 h-4',
    sm: 'w-5 h-5',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
    xl: 'w-10 h-10',
  };

  if (resolvedSrc && !imgFailed) {
    return (
      <div
        className={`${sizeMap[size]} overflow-hidden shrink-0 border border-black/10 bg-[#FEF9C3] ${className}`}
      >
        <img
          src={resolvedSrc}
          alt={`${pet.name} portrait`}
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeMap[size]} shrink-0 flex items-center justify-center border border-black/10 ${className}`}
      style={{ backgroundColor: theme.accentSoft, color: theme.accentInk }}
      aria-label={`${pet.name} (${theme.label})`}
    >
      <SpeciesEmblem species={pet.species} className={iconSizeMap[size]} />
    </div>
  );
}
