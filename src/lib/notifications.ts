import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { GroomingTask, Medication, Pet, VetAppointment } from '../types/pet411';

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export function isNativeCapacitorAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display === 'granted') return 'granted';
      if (status.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.requestPermissions();
      if (status.display === 'granted') return 'granted';
      return 'denied';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') return 'granted';
    if (result === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'denied';
  }
}

function hashToPositiveInt(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash % 2_000_000_000) + 1;
}

/**
 * Syncs scheduled local notifications on native Android/iOS Capacitor builds.
 * In web browsers, reminders are evaluated in-app and can fire Web Notifications when permitted.
 */
export async function syncNativeReminders(params: {
  pets: Pet[];
  medications: Medication[];
  groomingTasks: GroomingTask[];
  appointments: VetAppointment[];
}): Promise<{ scheduledCount: number }> {
  if (!Capacitor.isNativePlatform()) {
    const medCount = params.medications.filter((m) => m.active && m.remindersEnabled).length;
    const groomCount = params.groomingTasks.filter((t) => t.remindersEnabled).length;
    const apptCount = params.appointments.filter((a) => a.status === 'upcoming' && a.remindersEnabled).length;
    return { scheduledCount: medCount + groomCount + apptCount };
  }

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return { scheduledCount: 0 };

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    }

    const petMap = new Map(params.pets.map((p) => [p.id, p.name]));
    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { on?: { hour: number; minute: number }; at?: Date; repeats?: boolean };
    }> = [];

    for (const med of params.medications) {
      if (!med.active || !med.remindersEnabled) continue;
      const petName = petMap.get(med.petId) ?? 'Your pet';
      for (const slot of med.doseTimes) {
        const [hour, minute] = slot.split(':').map(Number);
        if (Number.isNaN(hour) || Number.isNaN(minute)) continue;
        // Privacy & family-safety rule: never display medication names or dosages on lock screens.
        notifications.push({
          id: hashToPositiveInt(`med_${med.id}_${slot}`),
          title: `PET411 · Adult care reminder for ${petName}`,
          body: `Scheduled adult reminder at ${slot}. Unlock Adult Mode in PET411 to view details.`,
          schedule: { on: { hour, minute }, repeats: true },
        });
      }
    }

    for (const task of params.groomingTasks) {
      if (!task.remindersEnabled || !task.nextDueDate) continue;
      const [y, m, d] = task.nextDueDate.split('-').map(Number);
      const fireAt = new Date(y, (m || 1) - 1, d || 1, 9, 0, 0);
      if (fireAt.getTime() > Date.now()) {
        const petName = petMap.get(task.petId) ?? 'Your pet';
        notifications.push({
          id: hashToPositiveInt(`groom_${task.id}`),
          title: `PET411 · ${petName} care reminder`,
          body: `${task.title} is due today.`,
          schedule: { at: fireAt },
        });
      }
    }

    for (const appt of params.appointments) {
      if (appt.status !== 'upcoming' || !appt.remindersEnabled || !appt.date) continue;
      const [y, m, d] = appt.date.split('-').map(Number);
      const [hh, mm] = (appt.time || '09:00').split(':').map(Number);
      const fireAt = new Date(y, (m || 1) - 1, d || 1, Math.max(0, (hh || 9) - 2), mm || 0, 0);
      if (fireAt.getTime() > Date.now()) {
        const petName = petMap.get(appt.petId) ?? 'Your pet';
        // Privacy & family-safety rule: keep clinical appointment titles inside Adult Mode.
        notifications.push({
          id: hashToPositiveInt(`appt_${appt.id}`),
          title: `PET411 · Upcoming vet reminder for ${petName}`,
          body: `An adult-managed vet visit is scheduled (${appt.time || 'today'}). Unlock Adult Mode in PET411 for details.`,
          schedule: { at: fireAt },
        });
      }
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    return { scheduledCount: notifications.length };
  } catch {
    return { scheduledCount: 0 };
  }
}

export async function sendTestReminderNotification(petName: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') return false;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashToPositiveInt(`test_${Date.now()}`),
            title: `PET411 Reminder Active`,
            body: `Scheduled medication and care reminders for ${petName} are ready on this device.`,
            schedule: { at: new Date(Date.now() + 1500) },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    if (Notification.permission === 'granted') {
      new Notification('PET411 Reminder Active', {
        body: `Care and medication reminders for ${petName} are enabled.`,
      });
      return true;
    }
  }
  return false;
}
