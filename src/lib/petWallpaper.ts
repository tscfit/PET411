import type { Pet, PetSpecies } from '../types/pet411';

export interface PetWallpaperStyle {
  label: string;
  baseColor: string;
  tintHex: string;
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition: string;
  switcherBarBg: string;
}

interface WallpaperVariant {
  base: string;
  glowTop: string;
  glowBottom: string;
  motifColor: string;
  switcherBarBg: string;
  moodName: string;
}

// Kid-friendly Light Pink palettes for Girl pets (paired with their species SVG pattern)
const GIRL_WALLPAPER_VARIANTS: WallpaperVariant[] = [
  {
    base: '#FCE4F1',
    glowTop: 'rgba(244, 114, 182, 0.26)',
    glowBottom: 'rgba(251, 182, 206, 0.28)',
    motifColor: '#DB2777',
    switcherBarBg: 'rgba(252, 231, 243, 0.88)',
    moodName: 'Light Pink Blossom',
  },
  {
    base: '#FDE7F3',
    glowTop: 'rgba(236, 72, 153, 0.22)',
    glowBottom: 'rgba(249, 168, 212, 0.26)',
    motifColor: '#BE185D',
    switcherBarBg: 'rgba(253, 232, 243, 0.88)',
    moodName: 'Cotton Candy Pink',
  },
  {
    base: '#FADCEB',
    glowTop: 'rgba(244, 114, 182, 0.24)',
    glowBottom: 'rgba(232, 121, 249, 0.14)',
    motifColor: '#C0267D',
    switcherBarBg: 'rgba(252, 224, 239, 0.88)',
    moodName: 'Sweet Rose Pink',
  },
];

// Kid-friendly Light Blue palettes for Boy pets (paired with their species SVG pattern)
const BOY_WALLPAPER_VARIANTS: WallpaperVariant[] = [
  {
    base: '#DFF2FE',
    glowTop: 'rgba(56, 189, 248, 0.26)',
    glowBottom: 'rgba(147, 197, 253, 0.26)',
    motifColor: '#0284C7',
    switcherBarBg: 'rgba(224, 242, 254, 0.88)',
    moodName: 'Light Sky Blue',
  },
  {
    base: '#E2F1FF',
    glowTop: 'rgba(96, 165, 250, 0.24)',
    glowBottom: 'rgba(125, 211, 252, 0.25)',
    motifColor: '#1D4ED8',
    switcherBarBg: 'rgba(219, 234, 254, 0.88)',
    moodName: 'Powder Cloud Blue',
  },
  {
    base: '#D8EEFF',
    glowTop: 'rgba(14, 165, 233, 0.22)',
    glowBottom: 'rgba(56, 189, 248, 0.22)',
    motifColor: '#0369A1',
    switcherBarBg: 'rgba(219, 240, 255, 0.88)',
    moodName: 'Sunny Day Blue',
  },
];

// Tasteful, distinct species palettes — clearly different pet-to-pet without overpowering crisp white cards
const SPECIES_WALLPAPER_VARIANTS: Record<PetSpecies, WallpaperVariant[]> = {
  dog: [
    {
      base: '#FEF8E6',
      glowTop: 'rgba(250, 204, 21, 0.22)',
      glowBottom: 'rgba(217, 119, 6, 0.10)',
      motifColor: '#B45309',
      switcherBarBg: 'rgba(254, 249, 195, 0.78)',
      moodName: 'Sunlit Meadow',
    },
    {
      base: '#FAF1E4',
      glowTop: 'rgba(245, 158, 11, 0.18)',
      glowBottom: 'rgba(180, 83, 9, 0.10)',
      motifColor: '#92400E',
      switcherBarBg: 'rgba(254, 243, 199, 0.78)',
      moodName: 'Warm Biscuit Trail',
    },
    {
      base: '#F4F8E6',
      glowTop: 'rgba(163, 230, 53, 0.18)',
      glowBottom: 'rgba(234, 179, 8, 0.12)',
      motifColor: '#4D7C0F',
      switcherBarBg: 'rgba(236, 252, 203, 0.75)',
      moodName: 'Park Lawn',
    },
  ],
  cat: [
    {
      base: '#FDF1EE',
      glowTop: 'rgba(251, 146, 60, 0.18)',
      glowBottom: 'rgba(244, 114, 182, 0.12)',
      motifColor: '#BE185D',
      switcherBarBg: 'rgba(255, 237, 213, 0.78)',
      moodName: 'Cozy Peach Window',
    },
    {
      base: '#F7F1FA',
      glowTop: 'rgba(192, 132, 252, 0.18)',
      glowBottom: 'rgba(244, 114, 182, 0.11)',
      motifColor: '#7E22CE',
      switcherBarBg: 'rgba(243, 232, 255, 0.78)',
      moodName: 'Velvet Dusk',
    },
    {
      base: '#FEF4E8',
      glowTop: 'rgba(251, 191, 36, 0.19)',
      glowBottom: 'rgba(249, 115, 22, 0.10)',
      motifColor: '#C2410C',
      switcherBarBg: 'rgba(254, 243, 199, 0.78)',
      moodName: 'Sunbeam Nap',
    },
  ],
  bird: [
    {
      base: '#EEF8FF',
      glowTop: 'rgba(56, 189, 248, 0.22)',
      glowBottom: 'rgba(250, 204, 21, 0.13)',
      motifColor: '#0369A1',
      switcherBarBg: 'rgba(224, 242, 254, 0.80)',
      moodName: 'Morning Sky',
    },
    {
      base: '#EFFAF7',
      glowTop: 'rgba(45, 212, 191, 0.20)',
      glowBottom: 'rgba(56, 189, 248, 0.13)',
      motifColor: '#0F766E',
      switcherBarBg: 'rgba(204, 251, 241, 0.76)',
      moodName: 'Canopy Breeze',
    },
    {
      base: '#F2F6FF',
      glowTop: 'rgba(96, 165, 250, 0.20)',
      glowBottom: 'rgba(129, 140, 248, 0.12)',
      motifColor: '#1D4ED8',
      switcherBarBg: 'rgba(219, 234, 254, 0.78)',
      moodName: 'High Perch',
    },
  ],
  reptile: [
    {
      base: '#EFF8F0',
      glowTop: 'rgba(74, 222, 128, 0.20)',
      glowBottom: 'rgba(234, 179, 8, 0.14)',
      motifColor: '#15803D',
      switcherBarBg: 'rgba(220, 252, 231, 0.78)',
      moodName: 'Terrarium Leaf',
    },
    {
      base: '#F7F4E6',
      glowTop: 'rgba(234, 179, 8, 0.20)',
      glowBottom: 'rgba(132, 204, 22, 0.14)',
      motifColor: '#3F6212',
      switcherBarBg: 'rgba(236, 252, 203, 0.76)',
      moodName: 'Basking Stone',
    },
    {
      base: '#ECF7F3',
      glowTop: 'rgba(52, 211, 153, 0.20)',
      glowBottom: 'rgba(20, 184, 166, 0.12)',
      motifColor: '#047857',
      switcherBarBg: 'rgba(209, 250, 229, 0.78)',
      moodName: 'Rainforest Mist',
    },
  ],
  fish: [
    {
      base: '#EBFAFD',
      glowTop: 'rgba(34, 211, 238, 0.22)',
      glowBottom: 'rgba(59, 130, 246, 0.12)',
      motifColor: '#0E7490',
      switcherBarBg: 'rgba(207, 250, 254, 0.80)',
      moodName: 'Crystal Reef',
    },
    {
      base: '#EEF4FF',
      glowTop: 'rgba(96, 165, 250, 0.22)',
      glowBottom: 'rgba(34, 211, 238, 0.14)',
      motifColor: '#1D4ED8',
      switcherBarBg: 'rgba(219, 234, 254, 0.80)',
      moodName: 'Deep Lagoon',
    },
    {
      base: '#EDFBF8',
      glowTop: 'rgba(45, 212, 191, 0.22)',
      glowBottom: 'rgba(56, 189, 248, 0.12)',
      motifColor: '#0F766E',
      switcherBarBg: 'rgba(204, 251, 241, 0.78)',
      moodName: 'Seafoam Current',
    },
  ],
  rabbit: [
    {
      base: '#F5F1FF',
      glowTop: 'rgba(167, 139, 250, 0.20)',
      glowBottom: 'rgba(74, 222, 128, 0.12)',
      motifColor: '#6D28D9',
      switcherBarBg: 'rgba(237, 233, 254, 0.80)',
      moodName: 'Clover Meadow',
    },
    {
      base: '#FFF2F6',
      glowTop: 'rgba(244, 114, 182, 0.18)',
      glowBottom: 'rgba(250, 204, 21, 0.12)',
      motifColor: '#BE185D',
      switcherBarBg: 'rgba(252, 231, 243, 0.78)',
      moodName: 'Blossom Burrow',
    },
    {
      base: '#F2FAF3',
      glowTop: 'rgba(134, 239, 172, 0.20)',
      glowBottom: 'rgba(196, 181, 253, 0.14)',
      motifColor: '#15803D',
      switcherBarBg: 'rgba(220, 252, 231, 0.78)',
      moodName: 'Garden Hop',
    },
  ],
  horse: [
    {
      base: '#FAF2E6',
      glowTop: 'rgba(217, 119, 6, 0.18)',
      glowBottom: 'rgba(234, 179, 8, 0.14)',
      motifColor: '#92400E',
      switcherBarBg: 'rgba(254, 243, 199, 0.78)',
      moodName: 'Golden Pasture',
    },
    {
      base: '#F6F3EB',
      glowTop: 'rgba(180, 83, 9, 0.16)',
      glowBottom: 'rgba(101, 163, 13, 0.12)',
      motifColor: '#78350F',
      switcherBarBg: 'rgba(245, 240, 226, 0.82)',
      moodName: 'Cedar Barn',
    },
    {
      base: '#F5F7EC',
      glowTop: 'rgba(163, 230, 53, 0.16)',
      glowBottom: 'rgba(217, 119, 6, 0.12)',
      motifColor: '#4D7C0F',
      switcherBarBg: 'rgba(236, 252, 203, 0.75)',
      moodName: 'Open Paddock',
    },
  ],
  custom: [
    {
      base: '#F1FAF6',
      glowTop: 'rgba(45, 212, 191, 0.18)',
      glowBottom: 'rgba(250, 204, 21, 0.14)',
      motifColor: '#0F766E',
      switcherBarBg: 'rgba(204, 251, 241, 0.76)',
      moodName: 'Mint Meadow',
    },
    {
      base: '#F6F3FE',
      glowTop: 'rgba(129, 140, 248, 0.18)',
      glowBottom: 'rgba(250, 204, 21, 0.13)',
      motifColor: '#4338CA',
      switcherBarBg: 'rgba(224, 231, 255, 0.78)',
      moodName: 'Starlight Habitat',
    },
    {
      base: '#FFF5EB',
      glowTop: 'rgba(251, 146, 60, 0.18)',
      glowBottom: 'rgba(250, 204, 21, 0.13)',
      motifColor: '#C2410C',
      switcherBarBg: 'rgba(255, 237, 213, 0.78)',
      moodName: 'Warm Sanctuary',
    },
  ],
};

function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Generates a delicate, seamless 136x136 SVG wallpaper tile tailored to each pet species.
 * Kept intentionally clean and refined (~9% opacity) so the wallpaper shifts noticeably
 * from pet to pet while keeping every white card effortless to read.
 */
function buildSpeciesPatternSvg(species: PetSpecies, strokeColor: string): string {
  const c = strokeColor;
  let shapes = '';

  switch (species) {
    case 'dog':
      // Crisp paw prints + minimal bone outline
      shapes = `
        <g fill="${c}" fill-opacity="0.095">
          <circle cx="30" cy="26" r="4"/>
          <circle cx="42" cy="21" r="4"/>
          <circle cx="54" cy="26" r="4"/>
          <circle cx="60" cy="37" r="3.6"/>
          <path d="M33 44c0-7 6-11 11-11s11 4 11 11c0 5-4 8-11 8s-11-3-11-8z"/>
        </g>
        <g stroke="${c}" stroke-opacity="0.11" stroke-width="2" fill="none" stroke-linecap="round">
          <path d="M88 94a5 5 0 1 1 5-8l18 10a5 5 0 1 1 4 8 5 5 0 1 1-5 8l-18-10a5 5 0 1 1-4-8z"/>
        </g>
      `;
      break;

    case 'cat':
      // Minimalist cat-ear silhouette + delicate crescent moon + sparkle dots
      shapes = `
        <g stroke="${c}" stroke-opacity="0.11" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="M24 42l4-16 11 9h12l11-9 4 16c1 10-8 16-21 16s-22-6-21-16z"/>
          <path d="M37 44c2 2 4 2 6 0M47 44c2 2 4 2 6 0"/>
          <path d="M98 86a14 14 0 1 0 14 20 11 11 0 1 1-14-20z"/>
        </g>
        <g fill="${c}" fill-opacity="0.10">
          <circle cx="104" cy="32" r="2.5"/>
          <circle cx="28" cy="102" r="2.5"/>
        </g>
      `;
      break;

    case 'bird':
      // Airy soaring wing arcs + minimalist feather
      shapes = `
        <g stroke="${c}" stroke-opacity="0.115" stroke-width="2" fill="none" stroke-linecap="round">
          <path d="M20 38c8-10 18-10 24 0 6-10 16-10 24 0"/>
          <path d="M86 30c5-6 11-6 15 0 4-6 10-6 15 0"/>
          <path d="M82 110c6-20 20-30 34-32-2 14-12 28-34 32z"/>
          <path d="M82 110l26-24"/>
          <path d="M26 98c12-4 22-4 34 0"/>
        </g>
      `;
      break;

    case 'reptile':
      // Botanical terrarium leaves + subtle desert sun arc
      shapes = `
        <g stroke="${c}" stroke-opacity="0.115" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="M24 52c4-18 18-28 34-28-2 16-12 28-34 28z"/>
          <path d="M24 52l26-22"/>
          <path d="M84 106a18 18 0 0 1 36 0"/>
          <path d="M90 106a12 12 0 0 1 24 0"/>
          <path d="M102 78v5M84 85l4 4M120 85l-4 4"/>
          <path d="M32 104c6-8 14-8 20 0"/>
        </g>
      `;
      break;

    case 'fish':
      // Calm water wave lines, minimalist fish silhouette, rising bubbles
      shapes = `
        <g stroke="${c}" stroke-opacity="0.12" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 40c10-10 24-10 34 0-10 10-24 10-34 0z"/>
          <path d="M56 40l10-8v16l-10-8z"/>
          <circle cx="33" cy="39" r="1.5" fill="${c}" fill-opacity="0.14"/>
          <path d="M78 96c8-6 16 6 24 0s16 6 24 0"/>
          <path d="M18 106c8-6 16 6 24 0"/>
          <circle cx="96" cy="34" r="5"/>
          <circle cx="107" cy="24" r="3"/>
          <circle cx="48" cy="84" r="3.5"/>
        </g>
      `;
      break;

    case 'rabbit':
      // Subtle clover leaves + minimalist bunny ears
      shapes = `
        <g stroke="${c}" stroke-opacity="0.11" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="M34 48c-5-16-1-28 5-28s8 12 5 26"/>
          <path d="M48 46c3-14 9-26 14-24s4 14-4 26"/>
          <path d="M32 50c6 8 22 8 28 0"/>
          <circle cx="98" cy="94" r="6"/>
          <circle cx="108" cy="94" r="6"/>
          <circle cx="103" cy="85" r="6"/>
          <path d="M103 100v12"/>
        </g>
      `;
      break;

    case 'horse':
      // Clean horseshoe + subtle wheat/pasture lines
      shapes = `
        <g stroke="${c}" stroke-opacity="0.115" stroke-width="2.2" fill="none" stroke-linecap="round">
          <path d="M30 28v14a16 16 0 0 0 32 0V28"/>
          <path d="M27 28h6M59 28h6"/>
          <path d="M96 112l16-30"/>
          <path d="M104 97l-6-4M104 97l7-1M109 88l-6-4M109 88l7-1"/>
        </g>
      `;
      break;

    default:
      // Custom pet: soft stars + tiny heart-paw emblem
      shapes = `
        <g stroke="${c}" stroke-opacity="0.115" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="M42 22l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/>
          <path d="M98 92c0-5 7-8 11-2 4-6 11-3 11 2 0 7-11 14-11 14s-11-7-11-14z"/>
          <circle cx="98" cy="36" r="3"/>
          <circle cx="34" cy="100" r="2.5"/>
        </g>
      `;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="136" height="136" viewBox="0 0 136 136">${shapes}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function getPetWallpaperStyle(pet?: Pet | null): PetWallpaperStyle {
  const species: PetSpecies = pet?.species ?? 'dog';
  const gender = pet?.gender ?? 'unspecified';
  const variants =
    gender === 'girl'
      ? GIRL_WALLPAPER_VARIANTS
      : gender === 'boy'
        ? BOY_WALLPAPER_VARIANTS
        : (SPECIES_WALLPAPER_VARIANTS[species] ?? SPECIES_WALLPAPER_VARIANTS.dog);
  const seed = pet ? hashSeed(`${pet.id}:${pet.name}:${pet.breed}:${gender}`) : 0;
  const variant = variants[seed % variants.length];
  const patternUrl = buildSpeciesPatternSvg(species, variant.motifColor);

  // Offset tile slightly per pet so switching even between two pets of the same species feels fresh
  const offsetX = (seed % 5) * 14;
  const offsetY = ((seed >> 2) % 5) * 12;

  return {
    label: variant.moodName,
    baseColor: variant.base,
    tintHex: variant.motifColor,
    backgroundImage: [
      `radial-gradient(ellipse 85% 55% at 15% 0%, ${variant.glowTop}, transparent 68%)`,
      `radial-gradient(ellipse 75% 55% at 92% 100%, ${variant.glowBottom}, transparent 70%)`,
      patternUrl,
    ].join(', '),
    backgroundSize: '100% 100%, 100% 100%, 136px 136px',
    backgroundPosition: `0 0, 0 0, ${offsetX}px ${offsetY}px`,
    switcherBarBg: variant.switcherBarBg,
  };
}
