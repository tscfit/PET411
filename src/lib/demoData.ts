import { addDaysToIso, getTodayIso } from './dateUtils';
import type { WeightLogEntry } from './weightLog';
import type { GroomingLog, GroomingTask, Pet, PetSpecies } from '../types/pet411';

export interface DemoSessionState {
  activePetId: string;
  pets: Pet[];
  groomingTasks: GroomingTask[];
  groomingLogs: GroomingLog[];
  weightLogsByPet: Record<string, WeightLogEntry[]>;
}

const DEMO_STORAGE_KEY = 'pet411_isolated_demo_state_v1';
export const DEMO_OWNER_ID = 'demo_sample_family';

export interface LandingSamplePetCard {
  id: string;
  name: string;
  species: PetSpecies;
  speciesLabel: string;
  breed: string;
  tagline: string;
}

export const LANDING_SAMPLE_PETS: LandingSamplePetCard[] = [
  {
    id: 'demo_pet_dog',
    name: 'Barnaby',
    species: 'dog',
    speciesLabel: 'Dog',
    breed: 'Golden Retriever',
    tagline: 'Daily walks, brushing & weight log',
  },
  {
    id: 'demo_pet_cat',
    name: 'Mochi',
    species: 'cat',
    speciesLabel: 'Cat',
    breed: 'British Shorthair',
    tagline: 'Litter refresh, coat care & weight log',
  },
  {
    id: 'demo_pet_bird',
    name: 'Kiwi',
    species: 'bird',
    speciesLabel: 'Bird',
    breed: 'Green-Cheek Conure',
    tagline: 'Perch clean, mist bath & weight log',
  },
  {
    id: 'demo_pet_reptile',
    name: 'Yuzu',
    species: 'reptile',
    speciesLabel: 'Reptile',
    breed: 'Leopard Gecko',
    tagline: 'Terrarium check, misting & weight log',
  },
];

export function createInitialDemoState(initialSpecies: PetSpecies = 'dog'): DemoSessionState {
  const today = getTodayIso();
  const weekAgo = addDaysToIso(today, -7);
  const twoWeeksAgo = addDaysToIso(today, -14);

  const pets: Pet[] = [
    {
      id: 'demo_pet_dog',
      ownerId: DEMO_OWNER_ID,
      name: 'Barnaby (Sample)',
      species: 'dog',
      customSpecies: '',
      gender: 'boy',
      breed: 'Golden Retriever',
      photoUrl: '/pets/dog-400.webp',
      photoLocalId: '',
      birthday: '2022-05-14',
      microchipId: '',
      weight: 66.4,
      weightUnit: 'lb',
      notes: 'Sample pet profile for exploring PET411 routines.',
    },
    {
      id: 'demo_pet_cat',
      ownerId: DEMO_OWNER_ID,
      name: 'Mochi (Sample)',
      species: 'cat',
      customSpecies: '',
      gender: 'girl',
      breed: 'British Shorthair',
      photoUrl: '/pets/cat-400.webp',
      photoLocalId: '',
      birthday: '2023-02-09',
      microchipId: '',
      weight: 9.8,
      weightUnit: 'lb',
      notes: 'Sample indoor cat profile for exploring PET411 routines.',
    },
    {
      id: 'demo_pet_bird',
      ownerId: DEMO_OWNER_ID,
      name: 'Kiwi (Sample)',
      species: 'bird',
      customSpecies: '',
      gender: 'unspecified',
      breed: 'Green-Cheek Conure',
      photoUrl: '/pets/bird-400.webp',
      photoLocalId: '',
      birthday: '2024-03-21',
      microchipId: '',
      weight: 0.16,
      weightUnit: 'lb',
      notes: 'Sample companion bird profile for exploring PET411 routines.',
    },
    {
      id: 'demo_pet_reptile',
      ownerId: DEMO_OWNER_ID,
      name: 'Yuzu (Sample)',
      species: 'reptile',
      customSpecies: '',
      gender: 'unspecified',
      breed: 'Leopard Gecko',
      photoUrl: '/pets/reptile-400.webp',
      photoLocalId: '',
      birthday: '2023-08-11',
      microchipId: '',
      weight: 0.14,
      weightUnit: 'lb',
      notes: 'Sample reptile profile for exploring PET411 routines.',
    },
    {
      id: 'demo_pet_rabbit',
      ownerId: DEMO_OWNER_ID,
      name: 'Clover (Sample)',
      species: 'rabbit',
      customSpecies: '',
      gender: 'girl',
      breed: 'Holland Lop',
      photoUrl: '/pets/rabbit-400.webp',
      photoLocalId: '',
      birthday: '2023-10-03',
      microchipId: '',
      weight: 3.9,
      weightUnit: 'lb',
      notes: 'Sample rabbit profile for exploring PET411 routines.',
    },
  ];

  const groomingTasks: GroomingTask[] = [
    // Barnaby (Dog)
    {
      id: 'demo_task_dog_1',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_dog',
      title: 'Brush Double Coat',
      category: 'brushing',
      intervalDays: 3,
      nextDueDate: today,
      lastCompletedDate: addDaysToIso(today, -3),
      remindersEnabled: true,
      notes: 'Slicker brush behind ears and tail feathering.',
    },
    {
      id: 'demo_task_dog_2',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_dog',
      title: 'Fresh Water & Bowl Wash',
      category: 'other',
      intervalDays: 1,
      nextDueDate: today,
      lastCompletedDate: addDaysToIso(today, -1),
      remindersEnabled: true,
      notes: 'Rinse food and water bowls with warm water.',
    },
    {
      id: 'demo_task_dog_3',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_dog',
      title: 'Nail Trim & Paw Check',
      category: 'nails',
      intervalDays: 14,
      nextDueDate: addDaysToIso(today, 4),
      lastCompletedDate: addDaysToIso(today, -10),
      remindersEnabled: true,
      notes: 'Adult supervision required for trimming nails.',
    },
    // Mochi (Cat)
    {
      id: 'demo_task_cat_1',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_cat',
      title: 'Scoop & Refresh Litter Box',
      category: 'habitat',
      intervalDays: 1,
      nextDueDate: today,
      lastCompletedDate: addDaysToIso(today, -1),
      remindersEnabled: true,
      notes: 'Check litter depth and wipe mat around tray.',
    },
    {
      id: 'demo_task_cat_2',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_cat',
      title: 'Gentle Coat Brushing',
      category: 'brushing',
      intervalDays: 4,
      nextDueDate: addDaysToIso(today, 1),
      lastCompletedDate: addDaysToIso(today, -3),
      remindersEnabled: true,
      notes: 'Soft brush for plush undercoat to reduce hairballs.',
    },
    // Kiwi (Bird)
    {
      id: 'demo_task_bird_1',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_bird',
      title: 'Cage Liner & Perch Wipe',
      category: 'habitat',
      intervalDays: 2,
      nextDueDate: today,
      lastCompletedDate: addDaysToIso(today, -2),
      remindersEnabled: true,
      notes: 'Replace paper liner and inspect natural wood perches.',
    },
    {
      id: 'demo_task_bird_2',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_bird',
      title: 'Warm Mist Feather Bath',
      category: 'bath',
      intervalDays: 3,
      nextDueDate: addDaysToIso(today, 1),
      lastCompletedDate: addDaysToIso(today, -2),
      remindersEnabled: true,
      notes: 'Offer shallow lukewarm bath dish in a draft-free room.',
    },
    // Yuzu (Reptile)
    {
      id: 'demo_task_reptile_1',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_reptile',
      title: 'Check Warm & Cool Side Temps',
      category: 'habitat',
      intervalDays: 1,
      nextDueDate: today,
      lastCompletedDate: addDaysToIso(today, -1),
      remindersEnabled: true,
      notes: 'Verify thermostat probe and moist hide humidity.',
    },
    {
      id: 'demo_task_reptile_2',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_reptile',
      title: 'Spot-Clean Terrarium & Dish',
      category: 'habitat',
      intervalDays: 3,
      nextDueDate: addDaysToIso(today, 2),
      lastCompletedDate: addDaysToIso(today, -1),
      remindersEnabled: true,
      notes: 'Wash calcium and water dishes with warm water.',
    },
    // Clover (Rabbit)
    {
      id: 'demo_task_rabbit_1',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_rabbit',
      title: 'Refill Fresh Timothy Hay',
      category: 'habitat',
      intervalDays: 1,
      nextDueDate: today,
      lastCompletedDate: addDaysToIso(today, -1),
      remindersEnabled: true,
      notes: 'Keep hay rack full and refresh water bowl.',
    },
  ];

  const groomingLogs: GroomingLog[] = [
    {
      id: 'demo_log_1',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_dog',
      taskId: 'demo_task_dog_1',
      taskTitle: 'Brush Double Coat',
      category: 'brushing',
      completedDate: addDaysToIso(today, -3),
      notes: 'Completed with family helper.',
    },
    {
      id: 'demo_log_2',
      ownerId: DEMO_OWNER_ID,
      petId: 'demo_pet_cat',
      taskId: 'demo_task_cat_1',
      taskTitle: 'Scoop & Refresh Litter Box',
      category: 'habitat',
      completedDate: addDaysToIso(today, -1),
      notes: 'Fresh litter topped up.',
    },
  ];

  const weightLogsByPet: Record<string, WeightLogEntry[]> = {
    demo_pet_dog: [
      {
        id: 'demo_wl_dog_2',
        petId: 'demo_pet_dog',
        weight: 66.4,
        unit: 'lb',
        measuredDate: weekAgo,
        note: 'Weighed on vet lobby scale',
        createdAtIso: new Date(Date.now() - 7 * 86400_000).toISOString(),
      },
      {
        id: 'demo_wl_dog_1',
        petId: 'demo_pet_dog',
        weight: 65.8,
        unit: 'lb',
        measuredDate: twoWeeksAgo,
        note: 'Home scale check with adult',
        createdAtIso: new Date(Date.now() - 14 * 86400_000).toISOString(),
      },
    ],
    demo_pet_cat: [
      {
        id: 'demo_wl_cat_2',
        petId: 'demo_pet_cat',
        weight: 9.8,
        unit: 'lb',
        measuredDate: weekAgo,
        note: 'Weighed in carrier (carrier tared)',
        createdAtIso: new Date(Date.now() - 7 * 86400_000).toISOString(),
      },
      {
        id: 'demo_wl_cat_1',
        petId: 'demo_pet_cat',
        weight: 9.7,
        unit: 'lb',
        measuredDate: twoWeeksAgo,
        note: 'Monthly home weigh-in',
        createdAtIso: new Date(Date.now() - 14 * 86400_000).toISOString(),
      },
    ],
    demo_pet_bird: [
      {
        id: 'demo_wl_bird_1',
        petId: 'demo_pet_bird',
        weight: 0.16,
        unit: 'lb',
        measuredDate: weekAgo,
        note: 'Gram perch scale (72 g)',
        createdAtIso: new Date(Date.now() - 7 * 86400_000).toISOString(),
      },
    ],
    demo_pet_reptile: [
      {
        id: 'demo_wl_reptile_1',
        petId: 'demo_pet_reptile',
        weight: 0.14,
        unit: 'lb',
        measuredDate: weekAgo,
        note: 'Digital kitchen gram scale (64 g)',
        createdAtIso: new Date(Date.now() - 7 * 86400_000).toISOString(),
      },
    ],
    demo_pet_rabbit: [
      {
        id: 'demo_wl_rabbit_1',
        petId: 'demo_pet_rabbit',
        weight: 3.9,
        unit: 'lb',
        measuredDate: weekAgo,
        note: 'Measured on baby/pet scale',
        createdAtIso: new Date(Date.now() - 7 * 86400_000).toISOString(),
      },
    ],
  };

  const matchedPet = pets.find((p) => p.species === initialSpecies) ?? pets[0];
  return {
    activePetId: matchedPet.id,
    pets,
    groomingTasks,
    groomingLogs,
    weightLogsByPet,
  };
}

export function loadDemoState(initialSpecies: PetSpecies = 'dog'): DemoSessionState {
  try {
    const raw = window.sessionStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoSessionState;
      if (parsed && Array.isArray(parsed.pets) && parsed.pets.length > 0) {
        const matched = parsed.pets.find((p) => p.species === initialSpecies);
        return {
          ...parsed,
          activePetId: matched ? matched.id : parsed.activePetId || parsed.pets[0].id,
        };
      }
    }
  } catch {
    // Ignore storage issues
  }
  return createInitialDemoState(initialSpecies);
}

export function saveDemoState(state: DemoSessionState): void {
  try {
    window.sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage issues
  }
}

export function clearDemoState(): void {
  try {
    window.sessionStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
