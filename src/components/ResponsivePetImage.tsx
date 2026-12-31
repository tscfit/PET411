import React, { useEffect, useState } from 'react';
import { getResponsivePetPhoto } from '../lib/petMedia';
import type { PetSpecies } from '../types/pet411';
import { SpeciesEmblem } from './SpeciesEmblem';

interface ResponsivePetImageProps {
  species: PetSpecies;
  alt?: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  imgClassName?: string;
}

/**
 * Displays an optimized responsive WebP pet photo with:
 * - Reserved dimensions (zero layout shift)
 * - Friendly warm cream loading placeholder (never a blank dark box)
 * - Graceful SpeciesEmblem fallback if the image fails to load or has no bundled photo
 */
export function ResponsivePetImage({
  species,
  alt,
  sizes = '(max-width: 640px) 45vw, 220px',
  priority = false,
  className = '',
  imgClassName = '',
}: ResponsivePetImageProps) {
  const asset = getResponsivePetPhoto(species);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [species]);

  if (!asset || failed) {
    return (
      <div
        className={`relative overflow-hidden bg-[#FEF9C3] flex items-center justify-center ${className}`}
        role="img"
        aria-label={alt || `${species} illustration`}
      >
        <SpeciesEmblem species={species} className="w-16 h-16" />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#FEF9C3] ${className}`}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#FEF9C3] via-[#FEF3C7] to-[#FDE68A] animate-pulse"
        >
          <SpeciesEmblem species={species} className="w-12 h-12 opacity-65" />
        </div>
      )}
      <img
        src={asset.src400}
        srcSet={asset.srcSet}
        sizes={sizes}
        width={asset.width}
        height={asset.height}
        alt={alt || asset.alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover object-center transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${imgClassName}`}
      />
    </div>
  );
}
