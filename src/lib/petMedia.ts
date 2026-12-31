import type { PetSpecies } from '../types/pet411';

export interface ResponsivePetPhotoAsset {
  src400: string;
  src800: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
}

const SPECIES_PHOTO_MAP: Partial<Record<PetSpecies, ResponsivePetPhotoAsset>> = {
  dog: {
    src400: '/pets/dog-400.webp',
    src800: '/pets/dog-800.webp',
    srcSet: '/pets/dog-400.webp 400w, /pets/dog-800.webp 800w',
    width: 400,
    height: 400,
    alt: 'Golden Retriever dog portrait',
  },
  cat: {
    src400: '/pets/cat-400.webp',
    src800: '/pets/cat-800.webp',
    srcSet: '/pets/cat-400.webp 400w, /pets/cat-800.webp 800w',
    width: 400,
    height: 400,
    alt: 'British Shorthair cat portrait',
  },
  bird: {
    src400: '/pets/bird-400.webp',
    src800: '/pets/bird-800.webp',
    srcSet: '/pets/bird-400.webp 400w, /pets/bird-800.webp 800w',
    width: 400,
    height: 400,
    alt: 'Green-cheek conure parrot portrait',
  },
  rabbit: {
    src400: '/pets/rabbit-400.webp',
    src800: '/pets/rabbit-800.webp',
    srcSet: '/pets/rabbit-400.webp 400w, /pets/rabbit-800.webp 800w',
    width: 400,
    height: 400,
    alt: 'Holland Lop rabbit portrait',
  },
  reptile: {
    src400: '/pets/reptile-400.webp',
    src800: '/pets/reptile-800.webp',
    srcSet: '/pets/reptile-400.webp 400w, /pets/reptile-800.webp 800w',
    width: 400,
    height: 400,
    alt: 'Leopard gecko portrait',
  },
};

export function getResponsivePetPhoto(species: PetSpecies): ResponsivePetPhotoAsset | null {
  return SPECIES_PHOTO_MAP[species] ?? null;
}
