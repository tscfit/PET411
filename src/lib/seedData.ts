import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { addDaysToIso, getTodayIso } from './dateUtils';
import { SPECIES_THEMES } from './speciesThemes';

/**
 * Seeds a curated, realistic starter pack (3 distinct species so users can immediately
 * experience PET411's dynamic species themes, medication schedules, grooming countdowns,
 * vet appointments, emergency clinic contacts, and vaccination records).
 * Guarded by userProfile.seededDemo and triggered explicitly once.
 */
export async function seedStarterPetsForUser(uid: string): Promise<string> {
  const today = getTodayIso();
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const petDogId = 'pet_barney_dog';
  const petCatId = 'pet_mochi_cat';
  const petGeckoId = 'pet_yuzu_reptile';

  const pets = [
    {
      id: petDogId,
      ownerId: uid,
      name: 'Barnaby',
      species: 'dog',
      customSpecies: '',
      gender: 'boy',
      breed: 'Golden Retriever',
      photoUrl: SPECIES_THEMES.dog.presetPhotoUrl,
      photoLocalId: '',
      birthday: '2022-04-14',
      microchipId: '985-112-004-8821',
      weight: 68.4,
      weightUnit: 'lb',
      notes: 'Mild seasonal grass allergy in spring. Loves salmon chews after ear drops.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: petCatId,
      ownerId: uid,
      name: 'Mochi',
      species: 'cat',
      customSpecies: '',
      gender: 'girl',
      breed: 'British Shorthair',
      photoUrl: SPECIES_THEMES.cat.presetPhotoUrl,
      photoLocalId: '',
      birthday: '2023-09-02',
      microchipId: '981-020-041-3390',
      weight: 10.6,
      weightUnit: 'lb',
      notes: 'Indoor only. Prefers ceramic water fountain and quiet exam rooms.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: petGeckoId,
      ownerId: uid,
      name: 'Yuzu',
      species: 'reptile',
      customSpecies: '',
      gender: 'unspecified',
      breed: 'Leopard Gecko',
      photoUrl: SPECIES_THEMES.reptile.presetPhotoUrl,
      photoLocalId: '',
      birthday: '2024-06-18',
      microchipId: '',
      weight: 0.07,
      weightUnit: 'kg',
      notes: 'Warm hide 88–92°F, cool hide 75°F. Dust feeders with calcium + D3 twice weekly.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const pet of pets) {
    const { id, ...payload } = pet;
    batch.set(doc(db, 'users', uid, 'pets', id), payload);
  }

  // Medications
  const meds = [
    {
      id: 'med_apoquel_dog',
      ownerId: uid,
      petId: petDogId,
      name: 'Apoquel (Oclacitinib)',
      dosage: '16 mg · 1 tablet',
      frequency: 'twice_daily',
      doseTimes: ['08:00', '20:00'],
      startDate: addDaysToIso(today, -14),
      endDate: '',
      prescribingVet: 'Dr. Hannah Cho',
      instructions: 'Give with morning and evening meals for seasonal itch relief.',
      remindersEnabled: true,
      active: true,
      lastGivenAt: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'med_heartgard_dog',
      ownerId: uid,
      petId: petDogId,
      name: 'Heartgard Plus Chew',
      dosage: '51–100 lb · 1 chew',
      frequency: 'monthly',
      doseTimes: ['09:00'],
      startDate: addDaysToIso(today, -30),
      endDate: '',
      prescribingVet: 'Dr. Hannah Cho',
      instructions: 'Monthly heartworm and intestinal parasite preventative.',
      remindersEnabled: true,
      active: true,
      lastGivenAt: '',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'med_lysine_cat',
      ownerId: uid,
      petId: petCatId,
      name: 'L-Lysine Immune Gel',
      dosage: '250 mg · 1/2 tsp',
      frequency: 'once_daily',
      doseTimes: ['08:30'],
      startDate: addDaysToIso(today, -10),
      endDate: '',
      prescribingVet: 'Dr. Hannah Cho',
      instructions: 'Mix into morning wet food.',
      remindersEnabled: true,
      active: true,
      lastGivenAt: '',
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const med of meds) {
    const { id, ...payload } = med;
    batch.set(doc(db, 'users', uid, 'medications', id), payload);
  }

  // Grooming & Habitat Tasks
  const groomingTasks = [
    {
      id: 'groom_dog_bath',
      ownerId: uid,
      petId: petDogId,
      title: 'Warm Oatmeal Bath',
      category: 'bath',
      intervalDays: 21,
      nextDueDate: addDaysToIso(today, 2),
      lastCompletedDate: addDaysToIso(today, -19),
      remindersEnabled: true,
      notes: 'Use soothing oatmeal shampoo and towel dry ears.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'groom_dog_nails',
      ownerId: uid,
      petId: petDogId,
      title: 'Nail Trim & Paw Check',
      category: 'nails',
      intervalDays: 14,
      nextDueDate: today,
      lastCompletedDate: addDaysToIso(today, -14),
      remindersEnabled: true,
      notes: 'Check dewclaws and apply paw wax.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'groom_cat_brush',
      ownerId: uid,
      petId: petCatId,
      title: 'De-Shedding Coat Brush',
      category: 'brushing',
      intervalDays: 3,
      nextDueDate: addDaysToIso(today, 1),
      lastCompletedDate: addDaysToIso(today, -2),
      remindersEnabled: true,
      notes: 'Rubber grooming mitt along cheeks and shoulders.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'groom_gecko_tank',
      ownerId: uid,
      petId: petGeckoId,
      title: 'Terrarium Spot Clean & Moist Hide Mist',
      category: 'habitat',
      intervalDays: 3,
      nextDueDate: today,
      lastCompletedDate: addDaysToIso(today, -3),
      remindersEnabled: true,
      notes: 'Refresh sphagnum moss humidity and clean water dish.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  for (const task of groomingTasks) {
    const { id, ...payload } = task;
    batch.set(doc(db, 'users', uid, 'groomingTasks', id), payload);
  }

  // Vet Appointments
  batch.set(doc(db, 'users', uid, 'vetAppointments', 'appt_dog_wellness'), {
    ownerId: uid,
    petId: petDogId,
    title: 'Annual Wellness & Rabies Booster',
    clinicName: 'Cedar Grove Veterinary Hospital',
    vetName: 'Dr. Hannah Cho',
    date: addDaysToIso(today, 9),
    time: '10:30',
    status: 'upcoming',
    remindersEnabled: true,
    notes: 'Bring stool sample and review seasonal allergy dosage.',
    createdAt: now,
    updatedAt: now,
  });

  // Vet & Emergency Contacts
  batch.set(doc(db, 'users', uid, 'vetContacts', 'contact_primary_vet'), {
    ownerId: uid,
    clinicName: 'Cedar Grove Veterinary Hospital',
    doctorName: 'Dr. Hannah Cho, DVM',
    phone: '(555) 234-8910',
    email: 'care@cedargrovevet.example',
    address: '412 Meadowbrook Ave, Suite 100',
    hours: 'Mon–Sat 8:00 AM – 6:00 PM',
    isEmergency: false,
    notes: 'Primary care for dogs, cats, and exotics.',
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', uid, 'vetContacts', 'contact_er_vet'), {
    ownerId: uid,
    clinicName: 'Metro 24/7 Animal Emergency & Trauma',
    doctorName: 'On-Call Triage Team',
    phone: '(555) 911-4400',
    email: 'er@metroanimaler.example',
    address: '1280 Westside Parkway',
    hours: 'Open 24 Hours / 7 Days',
    isEmergency: true,
    notes: 'Call ahead during transit so triage is ready at the entrance.',
    createdAt: now,
    updatedAt: now,
  });

  // Medical Records
  batch.set(doc(db, 'users', uid, 'medicalRecords', 'rec_dog_rabies'), {
    ownerId: uid,
    petId: petDogId,
    title: 'Rabies 3-Year Vaccination Certificate',
    category: 'vaccination',
    recordDate: addDaysToIso(today, -356),
    nextDueDate: addDaysToIso(today, 9),
    clinicName: 'Cedar Grove Veterinary Hospital',
    notes: 'Lot #RB-2025-8841 · Right hind leg administration · No reaction.',
    attachmentLocalId: '',
    attachmentName: '',
    attachmentMime: '',
    attachmentSize: 0,
    createdAt: now,
    updatedAt: now,
  });

  // Update user profile flag + activePetId
  batch.update(doc(db, 'users', uid), {
    seededDemo: true,
    activePetId: petDogId,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return petDogId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}
