export type PetSpecies =
  | 'dog'
  | 'cat'
  | 'bird'
  | 'reptile'
  | 'fish'
  | 'rabbit'
  | 'horse'
  | 'custom';

export type PetGender = 'boy' | 'girl' | 'unspecified';

export type WeightUnit = 'kg' | 'lb';

export type MedicationFrequency =
  | 'once_daily'
  | 'twice_daily'
  | 'every_8h'
  | 'weekly'
  | 'monthly'
  | 'as_needed';

export type GroomingCategory =
  | 'bath'
  | 'nails'
  | 'brushing'
  | 'habitat'
  | 'ears_teeth'
  | 'hoof_coat'
  | 'other';

export type AppointmentStatus = 'upcoming' | 'completed' | 'cancelled';

export type MedicalRecordCategory =
  | 'vaccination'
  | 'prescription'
  | 'lab_result'
  | 'invoice'
  | 'exam_photo'
  | 'other';

export type AppTab = 'home' | 'meds' | 'grooming' | 'vet' | 'funny' | 'ai';

export interface PetAiFoodRecommendation {
  title: string;
  category: 'primary_diet' | 'fresh_topper' | 'hydration' | 'avoid';
  whyItFits: string;
  servingTip: string;
}

export interface PetFoodPriceOption {
  retailer: string;
  priceText: string;
  sizeOrUnit: string;
  url: string;
  note: string;
}

export interface PetFoodPriceResult {
  foodTitle: string;
  bestOnline: PetFoodPriceOption | null;
  bestLocalPickup: PetFoodPriceOption | null;
}

export interface PetAiFitnessActivity {
  activity: string;
  schedule: string;
  intensity: string;
  benefit: string;
}

export interface PetAiHealthWatchpoint {
  topic: string;
  guidance: string;
  priority: 'routine' | 'monitor' | 'vet_check';
}

export interface PetAiCarePlan {
  summary: string;
  dailyPortionGuide: string;
  feedingSchedule: string;
  foodRecommendations: PetAiFoodRecommendation[];
  fitnessRoutine: PetAiFitnessActivity[];
  healthWatchpoints: PetAiHealthWatchpoint[];
  vetDisclaimer: string;
}

export interface PetAiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  audioUrl?: string;
  voice?: string;
}

export interface PetPhotoIdentification {
  detectedSpecies: PetSpecies;
  customSpeciesName: string;
  likelyBreed: string;
  confidenceNote: string;
  baselineHealthyWeightMin: number;
  baselineHealthyWeightMax: number;
  baselineWeightUnit: WeightUnit;
  visualBodyCondition:
    | 'underweight'
    | 'ideal'
    | 'slightly_overweight'
    | 'overweight'
    | 'unable_to_assess';
  bodyConditionSummary: string;
  weightComparisonAdvice: string;
  keyTraits: string[];
  careBaselineTips: string[];
}

export interface PetVideoItem {
  title: string;
  channel: string;
  url: string;
  videoId: string;
  category: string;
  summary: string;
}

export interface ScannedMedicationItem {
  name: string;
  dosage: string;
  frequency: MedicationFrequency;
  doseTimes: string[];
  startDate: string;
  endDate: string;
  prescribingVet: string;
  instructions: string;
}

export interface ScannedMedicalRecordItem {
  title: string;
  category: MedicalRecordCategory;
  recordDate: string;
  nextDueDate: string;
  clinicName: string;
  notes: string;
}

export interface ScannedVetAppointmentItem {
  title: string;
  clinicName: string;
  vetName: string;
  date: string;
  time: string;
  notes: string;
}

export interface ScannedVetContactItem {
  clinicName: string;
  doctorName: string;
  phone: string;
  email: string;
  address: string;
  hours: string;
  isEmergency: boolean;
}

export interface MedicalPhotoScanResult {
  documentSummary: string;
  record: ScannedMedicalRecordItem | null;
  medications: ScannedMedicationItem[];
  appointment: ScannedVetAppointmentItem | null;
  vetContact: ScannedVetContactItem | null;
}

/** Blueprint length limits synchronized verbatim with firebase-blueprint.json & firestore.rules */
export const FIELD_LIMITS = {
  displayName: 100,
  email: 160,
  emergencyPhone: 40,
  petName: 80,
  customSpecies: 60,
  breed: 80,
  photoUrl: 500,
  microchipId: 64,
  notes: 1000,
  medName: 120,
  dosage: 80,
  prescribingVet: 120,
  instructions: 500,
  logNotes: 300,
  groomingTitle: 120,
  groomingNotes: 500,
  apptTitle: 120,
  clinicName: 120,
  vetName: 100,
  apptNotes: 600,
  phone: 40,
  address: 240,
  hours: 120,
  contactNotes: 400,
  recordTitle: 140,
  attachmentName: 160,
  attachmentMime: 80,
  maxAttachmentBytes: 50_000_000,
  maxDoseTimes: 6,
  photoDataUrl: 180_000,
  photoCaption: 140,
  maxCloudPhotoBytes: 150_000,
} as const;

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email: string;
  emergencyPhone: string;
  activePetId: string;
  seededDemo: boolean;
}

export interface Pet {
  id: string;
  ownerId: string;
  name: string;
  species: PetSpecies;
  customSpecies: string;
  gender?: PetGender;
  breed: string;
  photoUrl: string;
  photoLocalId: string;
  birthday: string; // YYYY-MM-DD or ''
  microchipId: string;
  weight: number;
  weightUnit: WeightUnit;
  notes: string;
}

export interface Medication {
  id: string;
  ownerId: string;
  petId: string;
  name: string;
  dosage: string;
  frequency: MedicationFrequency;
  doseTimes: string[]; // HH:MM
  startDate: string;
  endDate: string;
  prescribingVet: string;
  instructions: string;
  remindersEnabled: boolean;
  active: boolean;
  lastGivenAt: string; // ISO string or ''
}

export interface DoseLog {
  id: string;
  ownerId: string;
  petId: string;
  medicationId: string;
  medicationName: string;
  dosage: string;
  scheduledSlot: string;
  givenDate: string; // YYYY-MM-DD
  givenAtIso: string;
  notes: string;
}

export interface GroomingTask {
  id: string;
  ownerId: string;
  petId: string;
  title: string;
  category: GroomingCategory;
  intervalDays: number;
  nextDueDate: string; // YYYY-MM-DD
  lastCompletedDate: string; // YYYY-MM-DD or ''
  remindersEnabled: boolean;
  notes: string;
}

export interface GroomingLog {
  id: string;
  ownerId: string;
  petId: string;
  taskId: string;
  taskTitle: string;
  category: GroomingCategory;
  completedDate: string; // YYYY-MM-DD
  notes: string;
}

export interface VetAppointment {
  id: string;
  ownerId: string;
  petId: string;
  title: string;
  clinicName: string;
  vetName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  status: AppointmentStatus;
  remindersEnabled: boolean;
  notes: string;
}

export interface VetContact {
  id: string;
  ownerId: string;
  clinicName: string;
  doctorName: string;
  phone: string;
  email: string;
  address: string;
  hours: string;
  isEmergency: boolean;
  notes: string;
}

export interface MedicalRecord {
  id: string;
  ownerId: string;
  petId: string;
  title: string;
  category: MedicalRecordCategory;
  recordDate: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD or ''
  clinicName: string;
  notes: string;
  attachmentLocalId: string;
  attachmentName: string;
  attachmentMime: string;
  attachmentSize: number;
}

export type PetPhotoKind = 'profile' | 'album';

export interface PetPhoto {
  id: string;
  ownerId: string;
  petId: string;
  kind: PetPhotoKind;
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  sizeBytes: number;
  caption: string;
}

export interface PendingCloudPhoto {
  id: string;
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  sizeBytes: number;
}
