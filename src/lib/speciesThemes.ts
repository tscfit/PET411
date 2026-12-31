import type { GroomingCategory, PetSpecies } from '../types/pet411';

export type AdaptiveTileIcon =
  | 'utensils'
  | 'camera'
  | 'scale'
  | 'video'
  | 'chat'
  | 'sun'
  | 'droplets'
  | 'footprints'
  | 'feather'
  | 'leaf'
  | 'heart';

export interface SpeciesQuickTile {
  section: 'plan' | 'photo' | 'weight' | 'videos' | 'chat';
  title: string;
  subtitle: string;
  icon: AdaptiveTileIcon;
}

export interface SpeciesTheme {
  id: PetSpecies;
  label: string;
  habitatLabel: string;
  canvas: string;
  surface: string;
  surfaceSubtle: string;
  border: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
  secondary: string;
  ink: string;
  muted: string;
  themeColorMeta: string;
  presetPhotoUrl: string;
  defaultWeightUnit: 'kg' | 'lb';
  quickTiles: SpeciesQuickTile[];
  groomingTemplates: Array<{
    title: string;
    category: GroomingCategory;
    intervalDays: number;
    notes: string;
  }>;
}

export const SPECIES_LIST: PetSpecies[] = [
  'dog',
  'cat',
  'bird',
  'reptile',
  'fish',
  'rabbit',
  'horse',
  'custom',
];

// All species live inside PET411's signature Yellow & Black brand palette,
// while each species adapts its quick-helper tiles, habitat cues, and care templates automatically.
export const SPECIES_THEMES: Record<PetSpecies, SpeciesTheme> = {
  dog: {
    id: 'dog',
    label: 'Dog',
    habitatLabel: 'Walks & Play',
    canvas: '#FEFCE8',
    surface: '#FFFFFF',
    surfaceSubtle: '#FEF9C3',
    border: 'rgba(17, 17, 17, 0.14)',
    accent: '#111111',
    accentHover: '#262626',
    accentSoft: '#FEF08A',
    accentInk: '#111111',
    secondary: '#FACC15',
    ink: '#111111',
    muted: '#52524B',
    themeColorMeta: '#111111',
    presetPhotoUrl: '/pets/dog-400.webp',
    defaultWeightUnit: 'lb',
    quickTiles: [
      { section: 'plan', title: 'Walks & Meals', subtitle: 'Daily food and exercise routine guide', icon: 'footprints' },
      { section: 'weight', title: 'Weight Log', subtitle: 'Record measured weight and track changes', icon: 'scale' },
      { section: 'videos', title: 'Dog Care & Tricks', subtitle: 'Brushing, walking, and training videos', icon: 'video' },
      { section: 'chat', title: 'Ask Dog Care Q&A', subtitle: 'General dog care tips (not vet advice)', icon: 'chat' },
    ],
    groomingTemplates: [
      { title: 'Warm Oatmeal Bath', category: 'bath', intervalDays: 21, notes: 'Use gentle coat shampoo and dry ears thoroughly.' },
      { title: 'Nail Trim & Paw Balm', category: 'nails', intervalDays: 14, notes: 'Trim tips carefully and check paw pads.' },
      { title: 'Undercoat Brushing', category: 'brushing', intervalDays: 4, notes: 'Slicker brush behind ears and tail feathering.' },
      { title: 'Ear Check & Dental Brush', category: 'ears_teeth', intervalDays: 7, notes: 'Enzymatic pet toothpaste and cotton wipe.' },
    ],
  },
  cat: {
    id: 'cat',
    label: 'Cat',
    habitatLabel: 'Cozy Indoor Care',
    canvas: '#FFFBEB',
    surface: '#FFFFFF',
    surfaceSubtle: '#FEF3C7',
    border: 'rgba(17, 17, 17, 0.14)',
    accent: '#111111',
    accentHover: '#262626',
    accentSoft: '#FDE68A',
    accentInk: '#111111',
    secondary: '#FACC15',
    ink: '#111111',
    muted: '#57534E',
    themeColorMeta: '#111111',
    presetPhotoUrl: '/pets/cat-400.webp',
    defaultWeightUnit: 'lb',
    quickTiles: [
      { section: 'plan', title: 'Cat Meals & Play', subtitle: 'Hydration, meals, and indoor play guide', icon: 'utensils' },
      { section: 'weight', title: 'Weight Log', subtitle: 'Record measured weight and track changes', icon: 'scale' },
      { section: 'videos', title: 'Cat Care Videos', subtitle: 'Litter care, brushing, and play guides', icon: 'video' },
      { section: 'chat', title: 'Ask Cat Care Q&A', subtitle: 'General cat care tips (not vet advice)', icon: 'chat' },
    ],
    groomingTemplates: [
      { title: 'Claw Tip Trim', category: 'nails', intervalDays: 14, notes: 'Trim front and dewclaw tips while relaxed.' },
      { title: 'De-Shedding Coat Brush', category: 'brushing', intervalDays: 3, notes: 'Reduces hairballs and keeps coat glossy.' },
      { title: 'Litter Box Deep Wash', category: 'habitat', intervalDays: 14, notes: 'Empty completely, wash with unscented soap.' },
      { title: 'Ear & Chin Wipe', category: 'ears_teeth', intervalDays: 10, notes: 'Inspect outer ear canal for wax buildup.' },
    ],
  },
  bird: {
    id: 'bird',
    label: 'Bird',
    habitatLabel: 'Perch & Flight',
    canvas: '#FEFDF0',
    surface: '#FFFFFF',
    surfaceSubtle: '#FEF9C3',
    border: 'rgba(17, 17, 17, 0.14)',
    accent: '#111111',
    accentHover: '#262626',
    accentSoft: '#FEF08A',
    accentInk: '#111111',
    secondary: '#FACC15',
    ink: '#111111',
    muted: '#52524B',
    themeColorMeta: '#111111',
    presetPhotoUrl: '/pets/bird-400.webp',
    defaultWeightUnit: 'kg',
    quickTiles: [
      { section: 'plan', title: 'Fresh Chop & Flight', subtitle: 'Pellets, produce, and enrichment guide', icon: 'feather' },
      { section: 'weight', title: 'Weight Log', subtitle: 'Record measured weight and track changes', icon: 'scale' },
      { section: 'videos', title: 'Bird Care Videos', subtitle: 'Perch setup, mist baths, and foraging', icon: 'video' },
      { section: 'chat', title: 'Ask Bird Care Q&A', subtitle: 'General bird care tips (not vet advice)', icon: 'chat' },
    ],
    groomingTemplates: [
      { title: 'Cage Liner & Perch Sanitize', category: 'habitat', intervalDays: 3, notes: 'Replace paper liner and scrub natural perches.' },
      { title: 'Warm Mist Feather Bath', category: 'bath', intervalDays: 4, notes: 'Fine room-temp spray away from drafts.' },
      { title: 'Nail & Beak Inspection', category: 'nails', intervalDays: 30, notes: 'Check talon sharpness and cuttlebone wear.' },
      { title: 'Deep Cage & Toy Wash', category: 'habitat', intervalDays: 14, notes: 'Wash bars, bowls, and foraging toys.' },
    ],
  },
  reptile: {
    id: 'reptile',
    label: 'Reptile',
    habitatLabel: 'Terrarium & Heat',
    canvas: '#FCFBE8',
    surface: '#FFFFFF',
    surfaceSubtle: '#FEF9C3',
    border: 'rgba(17, 17, 17, 0.15)',
    accent: '#111111',
    accentHover: '#262626',
    accentSoft: '#FDE047',
    accentInk: '#111111',
    secondary: '#FACC15',
    ink: '#111111',
    muted: '#52524B',
    themeColorMeta: '#111111',
    presetPhotoUrl: '/pets/reptile-400.webp',
    defaultWeightUnit: 'kg',
    quickTiles: [
      { section: 'plan', title: 'Diet, Heat & UVB', subtitle: 'Habitat temps, feeders, and greens guide', icon: 'sun' },
      { section: 'weight', title: 'Weight Log', subtitle: 'Record measured weight and track changes', icon: 'scale' },
      { section: 'videos', title: 'Terrarium Videos', subtitle: 'Habitat setup and shed care guides', icon: 'video' },
      { section: 'chat', title: 'Ask Reptile Care Q&A', subtitle: 'General habitat tips (not vet advice)', icon: 'chat' },
    ],
    groomingTemplates: [
      { title: 'Terrarium Spot Clean & Water Refresh', category: 'habitat', intervalDays: 3, notes: 'Remove waste and sanitize drinking dish.' },
      { title: 'Warm Shedding Soak & Humidity Check', category: 'bath', intervalDays: 14, notes: 'Inspect toes and tail tip for stuck shed.' },
      { title: 'Full Substrate & Hide Sanitize', category: 'habitat', intervalDays: 30, notes: 'Deep clean glass, hides, and thermostat probe.' },
      { title: 'UVB Lamp Output & Calcium Check', category: 'other', intervalDays: 30, notes: 'Verify basking temp gradient and bulb age.' },
    ],
  },
  fish: {
    id: 'fish',
    label: 'Fish',
    habitatLabel: 'Aquarium & Water',
    canvas: '#FEFCE8',
    surface: '#FFFFFF',
    surfaceSubtle: '#FEF9C3',
    border: 'rgba(17, 17, 17, 0.14)',
    accent: '#111111',
    accentHover: '#262626',
    accentSoft: '#FEF08A',
    accentInk: '#111111',
    secondary: '#FACC15',
    ink: '#111111',
    muted: '#52524B',
    themeColorMeta: '#111111',
    presetPhotoUrl: '',
    defaultWeightUnit: 'kg',
    quickTiles: [
      { section: 'plan', title: 'Tank Feed & Water', subtitle: 'Feeding portions and tank routine guide', icon: 'droplets' },
      { section: 'weight', title: 'Weight & Size Log', subtitle: 'Record measured notes and track changes', icon: 'scale' },
      { section: 'videos', title: 'Aquarium Videos', subtitle: 'Water changes and filter care guides', icon: 'video' },
      { section: 'chat', title: 'Ask Aquarium Q&A', subtitle: 'General tank care info (not vet advice)', icon: 'chat' },
    ],
    groomingTemplates: [
      { title: '25% Partial Water Change', category: 'habitat', intervalDays: 7, notes: 'Match temperature and dose water conditioner.' },
      { title: 'Water Parameter Test (pH / NH3 / NO2)', category: 'other', intervalDays: 7, notes: 'Log ammonia, nitrite, nitrate, and pH.' },
      { title: 'Filter Media Rinse (Tank Water)', category: 'habitat', intervalDays: 21, notes: 'Rinse sponge in siphoned tank water only.' },
      { title: 'Algae Glass Scrape & Gravel Vac', category: 'habitat', intervalDays: 14, notes: 'Clear front glass and trim live plants.' },
    ],
  },
  rabbit: {
    id: 'rabbit',
    label: 'Rabbit',
    habitatLabel: 'Hay & Hop Time',
    canvas: '#FFFDF0',
    surface: '#FFFFFF',
    surfaceSubtle: '#FEF9C3',
    border: 'rgba(17, 17, 17, 0.14)',
    accent: '#111111',
    accentHover: '#262626',
    accentSoft: '#FEF08A',
    accentInk: '#111111',
    secondary: '#FACC15',
    ink: '#111111',
    muted: '#52524B',
    themeColorMeta: '#111111',
    presetPhotoUrl: '/pets/rabbit-400.webp',
    defaultWeightUnit: 'lb',
    quickTiles: [
      { section: 'plan', title: 'Hay, Greens & Hop', subtitle: 'Timothy hay and daily play guide', icon: 'leaf' },
      { section: 'weight', title: 'Weight Log', subtitle: 'Record measured weight and track changes', icon: 'scale' },
      { section: 'videos', title: 'Bunny Care Videos', subtitle: 'Brushing, litter, and bonding guides', icon: 'video' },
      { section: 'chat', title: 'Ask Bunny Care Q&A', subtitle: 'General rabbit tips (not vet advice)', icon: 'chat' },
    ],
    groomingTemplates: [
      { title: 'Gentle Coat Brushing', category: 'brushing', intervalDays: 3, notes: 'Prevent wool block during molting seasons.' },
      { title: 'Hutch & Litter Pan Change', category: 'habitat', intervalDays: 2, notes: 'Refresh paper pellets and timothy hay.' },
      { title: 'Nail Trim & Hock Check', category: 'nails', intervalDays: 28, notes: 'Use small-animal clippers with good lighting.' },
      { title: 'Ear & Scent Gland Check', category: 'ears_teeth', intervalDays: 30, notes: 'Gentle inspection for lop ear ventilation.' },
    ],
  },
  horse: {
    id: 'horse',
    label: 'Horse',
    habitatLabel: 'Barn & Pasture',
    canvas: '#FDF9E7',
    surface: '#FFFFFF',
    surfaceSubtle: '#FEF3C7',
    border: 'rgba(17, 17, 17, 0.15)',
    accent: '#111111',
    accentHover: '#262626',
    accentSoft: '#FDE68A',
    accentInk: '#111111',
    secondary: '#FACC15',
    ink: '#111111',
    muted: '#57534E',
    themeColorMeta: '#111111',
    presetPhotoUrl: '',
    defaultWeightUnit: 'lb',
    quickTiles: [
      { section: 'plan', title: 'Forage & Exercise', subtitle: 'Hay, hydration, and turnout guide', icon: 'heart' },
      { section: 'weight', title: 'Weight Log', subtitle: 'Record measured weight and track changes', icon: 'scale' },
      { section: 'videos', title: 'Horse Care Videos', subtitle: 'Hoof picking and grooming guides', icon: 'video' },
      { section: 'chat', title: 'Ask Horse Care Q&A', subtitle: 'General barn care info (not vet advice)', icon: 'chat' },
    ],
    groomingTemplates: [
      { title: 'Hoof Pick & Thrush Check', category: 'hoof_coat', intervalDays: 1, notes: 'Clear frogs and inspect shoes or hoof walls.' },
      { title: 'Curry Comb, Dandy Brush & Mane', category: 'brushing', intervalDays: 2, notes: 'Check saddle area for rubs or heat.' },
      { title: 'Farrier Trim / Shoeing Reset', category: 'nails', intervalDays: 42, notes: 'Coordinate 6-week farrier cycle.' },
      { title: 'Stall Deep Strip & Water Trough Scrub', category: 'habitat', intervalDays: 7, notes: 'Sanitize water buckets and refresh bedding.' },
    ],
  },
  custom: {
    id: 'custom',
    label: 'Custom Pet',
    habitatLabel: 'Custom Habitat',
    canvas: '#FEFCE8',
    surface: '#FFFFFF',
    surfaceSubtle: '#FEF9C3',
    border: 'rgba(17, 17, 17, 0.14)',
    accent: '#111111',
    accentHover: '#262626',
    accentSoft: '#FEF08A',
    accentInk: '#111111',
    secondary: '#FACC15',
    ink: '#111111',
    muted: '#52524B',
    themeColorMeta: '#111111',
    presetPhotoUrl: '',
    defaultWeightUnit: 'kg',
    quickTiles: [
      { section: 'plan', title: 'Food & Play Plan', subtitle: 'General diet and daily care guide', icon: 'utensils' },
      { section: 'weight', title: 'Weight Log', subtitle: 'Record measured weight and track changes', icon: 'scale' },
      { section: 'videos', title: 'Care Videos', subtitle: 'Species grooming and habitat guides', icon: 'video' },
      { section: 'chat', title: 'Ask Pet Care Q&A', subtitle: 'General care info (not vet advice)', icon: 'chat' },
    ],
    groomingTemplates: [
      { title: 'Enclosure / Habitat Cleaning', category: 'habitat', intervalDays: 7, notes: 'Clean bedding, surfaces, and feeding bowls.' },
      { title: 'Coat / Shell / Plumage Check', category: 'brushing', intervalDays: 7, notes: 'General wellness and hygiene inspection.' },
      { title: 'Nail / Claw Care', category: 'nails', intervalDays: 21, notes: 'Check length and comfort.' },
    ],
  },
};

export interface PetCatalogSuggestion {
  label: string;
  species: PetSpecies;
  breed: string;
  customSpecies?: string;
  keywords: string[];
}

// Built-in popular pet & breed directory for instant Pet Search + Auto-Add
export const POPULAR_PET_CATALOG: PetCatalogSuggestion[] = [
  { label: 'Golden Retriever', species: 'dog', breed: 'Golden Retriever', keywords: ['dog', 'puppy', 'golden', 'retriever'] },
  { label: 'French Bulldog', species: 'dog', breed: 'French Bulldog', keywords: ['dog', 'frenchie', 'bulldog', 'puppy'] },
  { label: 'Labrador Retriever', species: 'dog', breed: 'Labrador Retriever', keywords: ['dog', 'lab', 'labrador', 'puppy'] },
  { label: 'Corgi', species: 'dog', breed: 'Pembroke Welsh Corgi', keywords: ['dog', 'corgi', 'puppy'] },
  { label: 'British Shorthair Cat', species: 'cat', breed: 'British Shorthair', keywords: ['cat', 'kitten', 'shorthair', 'tabby'] },
  { label: 'Maine Coon Cat', species: 'cat', breed: 'Maine Coon', keywords: ['cat', 'kitten', 'maine', 'coon'] },
  { label: 'Siamese Cat', species: 'cat', breed: 'Siamese', keywords: ['cat', 'kitten', 'siamese'] },
  { label: 'Green-Cheeked Conure', species: 'bird', breed: 'Green-Cheeked Conure', keywords: ['bird', 'parrot', 'conure'] },
  { label: 'Budgie / Parakeet', species: 'bird', breed: 'Budgerigar Parakeet', keywords: ['bird', 'budgie', 'parakeet', 'parrot'] },
  { label: 'Cockatiel', species: 'bird', breed: 'Cockatiel', keywords: ['bird', 'cockatiel', 'parrot'] },
  { label: 'Leopard Gecko', species: 'reptile', breed: 'Leopard Gecko', keywords: ['reptile', 'gecko', 'lizard', 'leopard'] },
  { label: 'Bearded Dragon', species: 'reptile', breed: 'Bearded Dragon', keywords: ['reptile', 'bearded', 'dragon', 'lizard'] },
  { label: 'Ball Python', species: 'reptile', breed: 'Ball Python', keywords: ['reptile', 'snake', 'python'] },
  { label: 'Red-Eared Slider Turtle', species: 'reptile', breed: 'Red-Eared Slider Turtle', keywords: ['reptile', 'turtle', 'tortoise'] },
  { label: 'Betta Fish', species: 'fish', breed: 'Betta Splendens', keywords: ['fish', 'betta', 'aquarium'] },
  { label: 'Goldfish', species: 'fish', breed: 'Fancy Goldfish', keywords: ['fish', 'goldfish', 'aquarium'] },
  { label: 'Holland Lop Rabbit', species: 'rabbit', breed: 'Holland Lop', keywords: ['rabbit', 'bunny', 'lop'] },
  { label: 'Mini Rex Rabbit', species: 'rabbit', breed: 'Mini Rex', keywords: ['rabbit', 'bunny', 'rex'] },
  { label: 'Quarter Horse', species: 'horse', breed: 'American Quarter Horse', keywords: ['horse', 'pony', 'equine'] },
  { label: 'Guinea Pig', species: 'custom', breed: 'American Guinea Pig', customSpecies: 'Guinea Pig', keywords: ['guinea', 'pig', 'cavy', 'rodent'] },
  { label: 'Syrian Hamster', species: 'custom', breed: 'Syrian Hamster', customSpecies: 'Hamster', keywords: ['hamster', 'rodent', 'pocket'] },
  { label: 'Ferret', species: 'custom', breed: 'Domestic Ferret', customSpecies: 'Ferret', keywords: ['ferret', 'exotic'] },
  { label: 'Hedgehog', species: 'custom', breed: 'African Pygmy Hedgehog', customSpecies: 'Hedgehog', keywords: ['hedgehog', 'exotic'] },
  { label: 'Axolotl', species: 'custom', breed: 'Mexican Axolotl', customSpecies: 'Axolotl', keywords: ['axolotl', 'amphibian', 'salamander'] },
];

export function detectSpeciesFromQuery(query: string): {
  species: PetSpecies;
  customSpecies: string;
  breed: string;
} {
  const q = query.trim();
  const lower = q.toLowerCase();
  const catalogMatch = POPULAR_PET_CATALOG.find(
    (item) =>
      item.label.toLowerCase().includes(lower) ||
      item.keywords.some((k) => lower.includes(k)),
  );
  if (catalogMatch) {
    return {
      species: catalogMatch.species,
      customSpecies: catalogMatch.customSpecies ?? '',
      breed: catalogMatch.breed,
    };
  }
  if (/\b(dog|pup|puppy|hound|terrier|poodle|shepherd|husky|beagle|pug|chihuahua)\b/.test(lower)) {
    return { species: 'dog', customSpecies: '', breed: q };
  }
  if (/\b(cat|kitty|kitten|feline|persian|ragdoll|bengal|sphynx|calico)\b/.test(lower)) {
    return { species: 'cat', customSpecies: '', breed: q };
  }
  if (/\b(bird|parrot|macaw|canary|finch|cockatoo|lovebird|chicken|duck)\b/.test(lower)) {
    return { species: 'bird', customSpecies: '', breed: q };
  }
  if (/\b(reptile|lizard|snake|gecko|iguana|chameleon|turtle|tortoise|skink|boa)\b/.test(lower)) {
    return { species: 'reptile', customSpecies: '', breed: q };
  }
  if (/\b(fish|tetra|guppy|koi|cichlid|clownfish|angelfish|shrimp)\b/.test(lower)) {
    return { species: 'fish', customSpecies: '', breed: q };
  }
  if (/\b(rabbit|bunny|hare)\b/.test(lower)) {
    return { species: 'rabbit', customSpecies: '', breed: q };
  }
  if (/\b(horse|pony|mare|stallion|foal|mustang|arabian)\b/.test(lower)) {
    return { species: 'horse', customSpecies: '', breed: q };
  }
  return { species: 'custom', customSpecies: q, breed: q };
}

export function getAdaptiveQuickTiles(
  species: PetSpecies,
  customSpecies?: string,
  breed?: string,
): SpeciesQuickTile[] {
  const theme = getSpeciesTheme(species);
  if (species === 'custom' && customSpecies?.trim()) {
    const label = customSpecies.trim();
    return [
      { section: 'plan', title: `${label} Food & Play`, subtitle: 'General diet and daily care guide', icon: 'utensils' },
      { section: 'weight', title: 'Weight Log', subtitle: 'Record measured weight and track changes', icon: 'scale' },
      { section: 'videos', title: `${label} Videos`, subtitle: `Top ${label} care guides`, icon: 'video' },
      { section: 'chat', title: `Ask ${label} Q&A`, subtitle: 'General care info (not vet advice)', icon: 'chat' },
    ];
  }
  if (breed?.trim()) {
    // Subtle personalization of video/weight tile subtitle with the exact breed
    return theme.quickTiles.map((tile) =>
      tile.section === 'videos'
        ? { ...tile, subtitle: `Top ${breed.trim()} guides` }
        : tile,
    );
  }
  return theme.quickTiles;
}

export function getSpeciesDisplayName(species: PetSpecies, customSpecies?: string): string {
  if (species === 'custom' && customSpecies?.trim()) {
    return customSpecies.trim();
  }
  return SPECIES_THEMES[species]?.label ?? 'Pet';
}

export function getSpeciesTheme(species?: PetSpecies): SpeciesTheme {
  return SPECIES_THEMES[species ?? 'dog'] ?? SPECIES_THEMES.dog;
}
