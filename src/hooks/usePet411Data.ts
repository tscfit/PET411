import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { addDaysToIso, generateSafeId, getTodayIso } from '../lib/dateUtils';
import { deleteMediaFile } from '../lib/mediaVault';
import {
  closeExternalAuthBrowser,
  createDirectMobileAuthSession,
  isNativeMobileApp,
  loadPendingMobileNonce,
  openExternalAuthBrowser,
  parseMobileAuthCallbackUrl,
  savePendingMobileNonce,
  type PendingMobileNonce,
} from '../lib/mobileAuth';
import { syncNativeReminders } from '../lib/notifications';
import { seedStarterPetsForUser } from '../lib/seedData';
import {
  FIELD_LIMITS,
  type AppointmentStatus,
  type DoseLog,
  type GroomingLog,
  type GroomingTask,
  type MedicalRecord,
  type Medication,
  type Pet,
  type UserProfile,
  type VetAppointment,
  type VetContact,
} from '../types/pet411';

const clampStr = (val: string | undefined | null, max: number) =>
  (val ?? '').trim().slice(0, max);

const clampNum = (val: number, min: number, max: number) => {
  const n = Number(val);
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
};

export function usePet411Data() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [pets, setPets] = useState<Pet[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [doseLogs, setDoseLogs] = useState<DoseLog[]>([]);
  const [groomingTasks, setGroomingTasks] = useState<GroomingTask[]>([]);
  const [groomingLogs, setGroomingLogs] = useState<GroomingLog[]>([]);
  const [vetAppointments, setVetAppointments] = useState<VetAppointment[]>([]);
  const [vetContacts, setVetContacts] = useState<VetContact[]>([]);
  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>([]);
  const [activePetId, setActivePetId] = useState<string>('');
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [awaitingBrowserAuth, setAwaitingBrowserAuth] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const pendingAuthRef = useRef<PendingMobileNonce | null>(null);
  const exchangingRef = useRef(false);

  // 1. Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setPets([]);
        setMedications([]);
        setDoseLogs([]);
        setGroomingTasks([]);
        setGroomingLogs([]);
        setVetAppointments([]);
        setVetContacts([]);
        setMedicalRecords([]);
        setActivePetId('');
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  // 2. Ensure UserProfile document exists on first sign-in
  useEffect(() => {
    if (!authReady || !uid || !user) return;
    let cancelled = false;
    setLoadingData(true);

    const ensureProfile = async () => {
      const userPath = `users/${uid}`;
      try {
        const ref = doc(db, 'users', uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          const initialProfile = {
            ownerId: uid,
            displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Pet Parent', FIELD_LIMITS.displayName) || 'Pet Parent',
            email: clampStr(user.email || '', FIELD_LIMITS.email),
            emergencyPhone: '',
            activePetId: '',
            seededDemo: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(ref, initialProfile);
          if (!cancelled) {
            setProfile({
              ownerId: uid,
              displayName: initialProfile.displayName,
              email: initialProfile.email,
              emergencyPhone: '',
              activePetId: '',
              seededDemo: false,
            });
          }
        } else if (!cancelled) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          if (data.activePetId) {
            setActivePetId(data.activePetId);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, userPath);
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    void ensureProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, user]);

  // 3. Real-time Firestore listeners (strictly gated on authReady && uid, scoped by ownerId & bounded by limit)
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubscribers: Array<() => void> = [];

    const subscribeCol = <T,>(
      colName: string,
      maxDocs: number,
      setter: (items: T[]) => void,
    ) => {
      const colPath = `users/${uid}/${colName}`;
      const q = query(
        collection(db, 'users', uid, colName),
        where('ownerId', '==', uid),
        limit(maxDocs),
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) })) as T[];
          setter(list);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colPath);
        },
      );
      unsubscribers.push(unsub);
    };

    subscribeCol<Pet>('pets', 30, setPets);
    subscribeCol<Medication>('medications', 100, setMedications);
    subscribeCol<DoseLog>('doseLogs', 150, setDoseLogs);
    subscribeCol<GroomingTask>('groomingTasks', 100, setGroomingTasks);
    subscribeCol<GroomingLog>('groomingLogs', 150, setGroomingLogs);
    subscribeCol<VetAppointment>('vetAppointments', 80, setVetAppointments);
    subscribeCol<VetContact>('vetContacts', 40, setVetContacts);
    subscribeCol<MedicalRecord>('medicalRecords', 120, setMedicalRecords);

    return () => {
      unsubscribers.forEach((fn) => fn());
    };
  }, [authReady, uid]);

  // Keep activePetId valid whenever pets array updates
  useEffect(() => {
    if (pets.length === 0) {
      setActivePetId('');
      return;
    }
    if (!activePetId || !pets.some((p) => p.id === activePetId)) {
      setActivePetId(pets[0].id);
    }
  }, [pets, activePetId]);

  // Sync Capacitor local notifications whenever care schedules change
  useEffect(() => {
    if (!uid || pets.length === 0) return;
    void syncNativeReminders({
      pets,
      medications,
      groomingTasks,
      appointments: vetAppointments,
    });
  }, [uid, pets, medications, groomingTasks, vetAppointments]);

  const cancelMobileSignIn = useCallback(() => {
    pendingAuthRef.current = null;
    savePendingMobileNonce(null);
    setAwaitingBrowserAuth(false);
    setAuthError(null);
  }, []);

  const handleMobileCallbackUrl = useCallback(async (rawUrl: string) => {
    const parsed = parseMobileAuthCallbackUrl(rawUrl);
    if (!parsed || exchangingRef.current || auth.currentUser) return;

    const pending = pendingAuthRef.current || loadPendingMobileNonce();
    if (!pending || pending.nonce !== parsed.nonce) {
      setAuthError('Sign-in link did not match this session. Please tap Continue with Google again.');
      setAwaitingBrowserAuth(false);
      return;
    }

    exchangingRef.current = true;
    try {
      pendingAuthRef.current = null;
      savePendingMobileNonce(null);
      await closeExternalAuthBrowser();
      const credential = GoogleAuthProvider.credential(
        parsed.idToken || null,
        parsed.accessToken || null,
      );
      await signInWithCredential(auth, credential);
      setAwaitingBrowserAuth(false);
      setAuthError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to finish Google sign-in.';
      setAuthError(msg);
      setAwaitingBrowserAuth(false);
    } finally {
      exchangingRef.current = false;
    }
  }, []);

  // Listen for `pet411://auth-callback#...` (both warm resume via appUrlOpen and cold launch via getLaunchUrl)
  useEffect(() => {
    if (!isNativeMobileApp() || user) return;

    const existing = loadPendingMobileNonce();
    if (existing) {
      pendingAuthRef.current = existing;
      setAwaitingBrowserAuth(true);
    }

    let removed = false;
    let removeUrlListener: (() => Promise<void> | void) | null = null;
    const capWindow = window as unknown as {
      Capacitor?: {
        Plugins?: {
          App?: {
            getLaunchUrl?: () => Promise<{ url?: string } | undefined>;
            addListener?: (
              event: string,
              cb: (data: { url?: string }) => void,
            ) => Promise<{ remove: () => Promise<void> }> | { remove: () => Promise<void> };
          };
        };
      };
    };
    const appPlugin = capWindow.Capacitor?.Plugins?.App;
    if (appPlugin) {
      const wire = async () => {
        try {
          if (appPlugin.getLaunchUrl) {
            const launched = await appPlugin.getLaunchUrl();
            if (!removed && launched?.url) {
              void handleMobileCallbackUrl(launched.url);
            }
          }
        } catch {
          // ignore
        }
        try {
          if (appPlugin.addListener) {
            const handle = await appPlugin.addListener('appUrlOpen', (data) => {
              if (data?.url) {
                void handleMobileCallbackUrl(data.url);
              }
            });
            if (removed) {
              void handle?.remove?.();
            } else if (handle?.remove) {
              removeUrlListener = () => handle.remove();
            }
          }
        } catch {
          // ignore
        }
      };
      void wire();
    }

    return () => {
      removed = true;
      if (removeUrlListener) {
        void removeUrlListener();
      }
    };
  }, [user, handleMobileCallbackUrl]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);

    // Installed Capacitor Android APK: open Chrome directly on the authorized PET411
    // web domain (zero cross-origin fetch!) and receive the Google OAuth credential back
    // over the local `pet411://auth-callback#...` deep link for signInWithCredential.
    if (isNativeMobileApp()) {
      try {
        const session = createDirectMobileAuthSession();
        pendingAuthRef.current = session;
        setAwaitingBrowserAuth(true);
        await openExternalAuthBrowser(session.authUrl);
      } catch (error) {
        setAwaitingBrowserAuth(false);
        const msg =
          error instanceof Error
            ? error.message
            : 'Unable to open Google sign-in browser. Please try again.';
        setAuthError(msg);
      }
      return;
    }

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  }, []);

  const formatEmailAuthError = (error: unknown, fallback: string): string => {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    const msg = error instanceof Error ? error.message : '';
    const combined = `${code} ${msg}`;

    if (combined.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not turned on in Firebase Console yet. Enable Email/Password under Authentication -> Sign-in method, or use Continue with Google.';
    }
    if (
      combined.includes('auth/invalid-credential') ||
      combined.includes('auth/wrong-password') ||
      combined.includes('auth/user-not-found')
    ) {
      return 'Incorrect email or password. Double-check your details or switch to Create Account.';
    }
    if (combined.includes('auth/email-already-in-use')) {
      return 'An account already exists with that email. Switch to Sign In instead.';
    }
    if (combined.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters long.';
    }
    if (combined.includes('auth/invalid-email')) {
      return 'Please enter a valid email address.';
    }
    if (combined.includes('auth/too-many-requests')) {
      return 'Too many attempts right now. Please wait a minute and try again.';
    }
    if (combined.includes('auth/network-request-failed')) {
      return 'Network error. Check your internet connection and try again.';
    }
    return msg || fallback;
  };

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      setAuthError(formatEmailAuthError(error, 'Unable to sign in with email and password.'));
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = clampStr(displayName, FIELD_LIMITS.displayName);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName }).catch(() => {
            // Non-blocking profile display name update
          });
        }
      } catch (error) {
        setAuthError(formatEmailAuthError(error, 'Unable to create your account right now.'));
      }
    },
    [],
  );

  const resetPasswordForEmail = useCallback(async (email: string): Promise<boolean> => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (error) {
      setAuthError(formatEmailAuthError(error, 'Unable to send password reset email.'));
      return false;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    cancelMobileSignIn();
    await signOut(auth);
  }, [cancelMobileSignIn]);

  const selectActivePet = useCallback(
    async (petId: string) => {
      setActivePetId(petId);
      if (!uid) return;
      try {
        await updateDoc(doc(db, 'users', uid), {
          activePetId: clampStr(petId, 128),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking preference sync
      }
    },
    [uid],
  );

  const loadStarterDemoPets = useCallback(async () => {
    if (!uid || seedingDemo) return;
    setSeedingDemo(true);
    try {
      const firstPetId = await seedStarterPetsForUser(uid);
      setActivePetId(firstPetId);
      setProfile((prev) => (prev ? { ...prev, seededDemo: true, activePetId: firstPetId } : prev));
    } finally {
      setSeedingDemo(false);
    }
  }, [uid, seedingDemo]);

  const updateUserProfile = useCallback(
    async (updates: { displayName: string; emergencyPhone: string }) => {
      if (!uid) return;
      const path = `users/${uid}`;
      const cleanName = clampStr(updates.displayName, FIELD_LIMITS.displayName) || 'Pet Parent';
      const cleanPhone = clampStr(updates.emergencyPhone, FIELD_LIMITS.emergencyPhone);
      try {
        await updateDoc(doc(db, 'users', uid), {
          displayName: cleanName,
          emergencyPhone: cleanPhone,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev ? { ...prev, displayName: cleanName, emergencyPhone: cleanPhone } : prev,
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid],
  );

  // --- Pet CRUD ---
  const savePet = useCallback(
    async (input: Omit<Pet, 'id' | 'ownerId'>, existingId?: string): Promise<string> => {
      if (!uid) throw new Error('Not signed in');
      const petId = existingId || generateSafeId('pet');
      const path = `users/${uid}/pets/${petId}`;
      const payload = {
        ownerId: uid,
        name: clampStr(input.name, FIELD_LIMITS.petName) || 'My Pet',
        species: input.species,
        customSpecies: clampStr(input.customSpecies, FIELD_LIMITS.customSpecies),
        gender: input.gender === 'boy' || input.gender === 'girl' ? input.gender : 'unspecified',
        breed: clampStr(input.breed, FIELD_LIMITS.breed),
        photoUrl: clampStr(input.photoUrl, FIELD_LIMITS.photoUrl),
        photoLocalId: clampStr(input.photoLocalId, 128),
        birthday: clampStr(input.birthday, 10),
        microchipId: clampStr(input.microchipId, FIELD_LIMITS.microchipId),
        weight: clampNum(input.weight, 0, 2000),
        weightUnit: input.weightUnit,
        notes: clampStr(input.notes, FIELD_LIMITS.notes),
      };

      try {
        if (existingId) {
          const { ownerId: _omit, ...updateFields } = payload;
          await updateDoc(doc(db, 'users', uid, 'pets', petId), {
            ...updateFields,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'pets', petId), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setActivePetId(petId);
        }
        return petId;
      } catch (error) {
        handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const deletePet = useCallback(
    async (pet: Pet) => {
      if (!uid) return;
      const path = `users/${uid}/pets/${pet.id}`;
      try {
        if (pet.photoLocalId) {
          void deleteMediaFile(pet.photoLocalId);
        }
        const batch = writeBatch(db);
        batch.delete(doc(db, 'users', uid, 'pets', pet.id));
        medications.filter((m) => m.petId === pet.id).forEach((m) => batch.delete(doc(db, 'users', uid, 'medications', m.id)));
        doseLogs.filter((l) => l.petId === pet.id).forEach((l) => batch.delete(doc(db, 'users', uid, 'doseLogs', l.id)));
        groomingTasks.filter((t) => t.petId === pet.id).forEach((t) => batch.delete(doc(db, 'users', uid, 'groomingTasks', t.id)));
        groomingLogs.filter((l) => l.petId === pet.id).forEach((l) => batch.delete(doc(db, 'users', uid, 'groomingLogs', l.id)));
        vetAppointments.filter((a) => a.petId === pet.id).forEach((a) => batch.delete(doc(db, 'users', uid, 'vetAppointments', a.id)));
        medicalRecords.filter((r) => r.petId === pet.id).forEach((r) => {
          if (r.attachmentLocalId) void deleteMediaFile(r.attachmentLocalId);
          batch.delete(doc(db, 'users', uid, 'medicalRecords', r.id));
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid, medications, doseLogs, groomingTasks, groomingLogs, vetAppointments, medicalRecords],
  );

  // --- Medication CRUD & One-Tap Mark as Given ---
  const saveMedication = useCallback(
    async (
      input: Omit<Medication, 'id' | 'ownerId' | 'lastGivenAt'>,
      existingId?: string,
    ): Promise<string | undefined> => {
      if (!uid) return undefined;
      const medId = existingId || generateSafeId('med');
      const path = `users/${uid}/medications/${medId}`;
      const cleanTimes = input.doseTimes
        .map((t) => clampStr(t, 10))
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.maxDoseTimes);

      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'medications', medId), {
            name: clampStr(input.name, FIELD_LIMITS.medName) || 'Medication',
            dosage: clampStr(input.dosage, FIELD_LIMITS.dosage) || '1 dose',
            frequency: input.frequency,
            doseTimes: cleanTimes,
            startDate: clampStr(input.startDate, 10),
            endDate: clampStr(input.endDate, 10),
            prescribingVet: clampStr(input.prescribingVet, FIELD_LIMITS.prescribingVet),
            instructions: clampStr(input.instructions, FIELD_LIMITS.instructions),
            remindersEnabled: Boolean(input.remindersEnabled),
            active: Boolean(input.active),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'medications', medId), {
            ownerId: uid,
            petId: input.petId,
            name: clampStr(input.name, FIELD_LIMITS.medName) || 'Medication',
            dosage: clampStr(input.dosage, FIELD_LIMITS.dosage) || '1 dose',
            frequency: input.frequency,
            doseTimes: cleanTimes,
            startDate: clampStr(input.startDate, 10),
            endDate: clampStr(input.endDate, 10),
            prescribingVet: clampStr(input.prescribingVet, FIELD_LIMITS.prescribingVet),
            instructions: clampStr(input.instructions, FIELD_LIMITS.instructions),
            remindersEnabled: Boolean(input.remindersEnabled),
            active: Boolean(input.active),
            lastGivenAt: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return medId;
      } catch (error) {
        handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const deleteMedication = useCallback(
    async (medId: string) => {
      if (!uid) return;
      const path = `users/${uid}/medications/${medId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'medications', medId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  const markDoseGiven = useCallback(
    async (med: Medication, scheduledSlot: string, notes = ''): Promise<string | null> => {
      if (!uid) return null;
      const logId = generateSafeId('dlog');
      const nowIso = new Date().toISOString();
      const todayIso = getTodayIso();
      const path = `users/${uid}/doseLogs/${logId}`;
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid, 'doseLogs', logId), {
          ownerId: uid,
          petId: med.petId,
          medicationId: med.id,
          medicationName: clampStr(med.name, FIELD_LIMITS.medName),
          dosage: clampStr(med.dosage, FIELD_LIMITS.dosage),
          scheduledSlot: clampStr(scheduledSlot, 20),
          givenDate: todayIso,
          givenAtIso: nowIso.slice(0, 40),
          notes: clampStr(notes, FIELD_LIMITS.logNotes),
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', uid, 'medications', med.id), {
          lastGivenAt: nowIso.slice(0, 40),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return logId;
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const deleteDoseLog = useCallback(
    async (logId: string) => {
      if (!uid) return;
      const path = `users/${uid}/doseLogs/${logId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'doseLogs', logId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  const toggleMedicationReminder = useCallback(
    async (med: Medication) => {
      if (!uid) return;
      const path = `users/${uid}/medications/${med.id}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'medications', med.id), {
          remindersEnabled: !med.remindersEnabled,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid],
  );

  // --- Grooming CRUD & Complete ---
  const saveGroomingTask = useCallback(
    async (input: Omit<GroomingTask, 'id' | 'ownerId' | 'lastCompletedDate'>, existingId?: string) => {
      if (!uid) return;
      const taskId = existingId || generateSafeId('groom');
      const path = `users/${uid}/groomingTasks/${taskId}`;
      const interval = clampNum(Math.round(input.intervalDays), 1, 365);

      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'groomingTasks', taskId), {
            title: clampStr(input.title, FIELD_LIMITS.groomingTitle) || 'Care Task',
            category: input.category,
            intervalDays: interval,
            nextDueDate: clampStr(input.nextDueDate, 10) || getTodayIso(),
            remindersEnabled: Boolean(input.remindersEnabled),
            notes: clampStr(input.notes, FIELD_LIMITS.groomingNotes),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'groomingTasks', taskId), {
            ownerId: uid,
            petId: input.petId,
            title: clampStr(input.title, FIELD_LIMITS.groomingTitle) || 'Care Task',
            category: input.category,
            intervalDays: interval,
            nextDueDate: clampStr(input.nextDueDate, 10) || getTodayIso(),
            lastCompletedDate: '',
            remindersEnabled: Boolean(input.remindersEnabled),
            notes: clampStr(input.notes, FIELD_LIMITS.groomingNotes),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const completeGroomingTask = useCallback(
    async (task: GroomingTask, notes = '') => {
      if (!uid) return;
      const todayIso = getTodayIso();
      const nextDue = addDaysToIso(todayIso, Math.max(1, task.intervalDays));
      const logId = generateSafeId('glog');
      const path = `users/${uid}/groomingTasks/${task.id}`;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid, 'groomingTasks', task.id), {
          lastCompletedDate: todayIso,
          nextDueDate: nextDue,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', uid, 'groomingLogs', logId), {
          ownerId: uid,
          petId: task.petId,
          taskId: task.id,
          taskTitle: clampStr(task.title, FIELD_LIMITS.groomingTitle),
          category: task.category,
          completedDate: todayIso,
          notes: clampStr(notes, FIELD_LIMITS.logNotes),
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid],
  );

  const deleteGroomingTask = useCallback(
    async (taskId: string) => {
      if (!uid) return;
      const path = `users/${uid}/groomingTasks/${taskId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'groomingTasks', taskId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  // --- Vet Appointments CRUD ---
  const saveVetAppointment = useCallback(
    async (input: Omit<VetAppointment, 'id' | 'ownerId'>, existingId?: string) => {
      if (!uid) return;
      const apptId = existingId || generateSafeId('appt');
      const path = `users/${uid}/vetAppointments/${apptId}`;
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'vetAppointments', apptId), {
            title: clampStr(input.title, FIELD_LIMITS.apptTitle) || 'Vet Visit',
            clinicName: clampStr(input.clinicName, FIELD_LIMITS.clinicName) || 'Veterinary Clinic',
            vetName: clampStr(input.vetName, FIELD_LIMITS.vetName),
            date: clampStr(input.date, 10) || getTodayIso(),
            time: clampStr(input.time, 10),
            remindersEnabled: Boolean(input.remindersEnabled),
            notes: clampStr(input.notes, FIELD_LIMITS.apptNotes),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'vetAppointments', apptId), {
            ownerId: uid,
            petId: input.petId,
            title: clampStr(input.title, FIELD_LIMITS.apptTitle) || 'Vet Visit',
            clinicName: clampStr(input.clinicName, FIELD_LIMITS.clinicName) || 'Veterinary Clinic',
            vetName: clampStr(input.vetName, FIELD_LIMITS.vetName),
            date: clampStr(input.date, 10) || getTodayIso(),
            time: clampStr(input.time, 10),
            status: 'upcoming' as AppointmentStatus,
            remindersEnabled: Boolean(input.remindersEnabled),
            notes: clampStr(input.notes, FIELD_LIMITS.apptNotes),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const updateAppointmentStatus = useCallback(
    async (apptId: string, status: 'completed' | 'cancelled') => {
      if (!uid) return;
      const path = `users/${uid}/vetAppointments/${apptId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'vetAppointments', apptId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [uid],
  );

  const deleteVetAppointment = useCallback(
    async (apptId: string) => {
      if (!uid) return;
      const path = `users/${uid}/vetAppointments/${apptId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'vetAppointments', apptId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  // --- Vet & Emergency Contacts CRUD ---
  const saveVetContact = useCallback(
    async (input: Omit<VetContact, 'id' | 'ownerId'>, existingId?: string) => {
      if (!uid) return;
      const contactId = existingId || generateSafeId('vetc');
      const path = `users/${uid}/vetContacts/${contactId}`;
      const clean = {
        clinicName: clampStr(input.clinicName, FIELD_LIMITS.clinicName) || 'Veterinary Clinic',
        doctorName: clampStr(input.doctorName, FIELD_LIMITS.vetName),
        phone: clampStr(input.phone, FIELD_LIMITS.phone) || 'Not provided',
        email: clampStr(input.email, FIELD_LIMITS.email),
        address: clampStr(input.address, FIELD_LIMITS.address),
        hours: clampStr(input.hours, FIELD_LIMITS.hours),
        isEmergency: Boolean(input.isEmergency),
        notes: clampStr(input.notes, FIELD_LIMITS.contactNotes),
      };
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'vetContacts', contactId), {
            ...clean,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'vetContacts', contactId), {
            ownerId: uid,
            ...clean,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const deleteVetContact = useCallback(
    async (contactId: string) => {
      if (!uid) return;
      const path = `users/${uid}/vetContacts/${contactId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'vetContacts', contactId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  // --- Medical Records CRUD ---
  const saveMedicalRecord = useCallback(
    async (input: Omit<MedicalRecord, 'id' | 'ownerId'>, existingId?: string) => {
      if (!uid) return;
      const recordId = existingId || generateSafeId('rec');
      const path = `users/${uid}/medicalRecords/${recordId}`;
      const clean = {
        title: clampStr(input.title, FIELD_LIMITS.recordTitle) || 'Medical Record',
        category: input.category,
        recordDate: clampStr(input.recordDate, 10) || getTodayIso(),
        nextDueDate: clampStr(input.nextDueDate, 10),
        clinicName: clampStr(input.clinicName, FIELD_LIMITS.clinicName),
        notes: clampStr(input.notes, FIELD_LIMITS.notes),
        attachmentLocalId: clampStr(input.attachmentLocalId, 128),
        attachmentName: clampStr(input.attachmentName, FIELD_LIMITS.attachmentName),
        attachmentMime: clampStr(input.attachmentMime, FIELD_LIMITS.attachmentMime),
        attachmentSize: clampNum(input.attachmentSize, 0, FIELD_LIMITS.maxAttachmentBytes),
      };
      try {
        if (existingId) {
          await updateDoc(doc(db, 'users', uid, 'medicalRecords', recordId), {
            ...clean,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'users', uid, 'medicalRecords', recordId), {
            ownerId: uid,
            petId: input.petId,
            ...clean,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [uid],
  );

  const deleteMedicalRecord = useCallback(
    async (record: MedicalRecord) => {
      if (!uid) return;
      const path = `users/${uid}/medicalRecords/${record.id}`;
      try {
        if (record.attachmentLocalId) {
          void deleteMediaFile(record.attachmentLocalId);
        }
        await deleteDoc(doc(db, 'users', uid, 'medicalRecords', record.id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [uid],
  );

  const activePet = pets.find((p) => p.id === activePetId) ?? pets[0] ?? null;

  return {
    user,
    authReady,
    authError,
    awaitingBrowserAuth,
    profile,
    loadingData,
    seedingDemo,
    pets,
    activePet,
    activePetId: activePet?.id ?? '',
    medications,
    doseLogs,
    groomingTasks,
    groomingLogs,
    vetAppointments,
    vetContacts,
    medicalRecords,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPasswordForEmail,
    cancelMobileSignIn,
    signOutUser,
    selectActivePet,
    loadStarterDemoPets,
    updateUserProfile,
    savePet,
    deletePet,
    saveMedication,
    deleteMedication,
    markDoseGiven,
    deleteDoseLog,
    toggleMedicationReminder,
    saveGroomingTask,
    completeGroomingTask,
    deleteGroomingTask,
    saveVetAppointment,
    updateAppointmentStatus,
    deleteVetAppointment,
    saveVetContact,
    deleteVetContact,
    saveMedicalRecord,
    deleteMedicalRecord,
  };
}
