import React, { useId, useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  Download,
  Edit3,
  Eye,
  FileText,
  Paperclip,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import {
  daysUntil,
  formatCountdownLabel,
  formatShortDate,
  formatTime12h,
  generateSafeId,
  getTodayIso,
} from '../lib/dateUtils';
import {
  formatBytes,
  getMediaFile,
  isSupportedImageFile,
  normalizeImageFile,
  saveMediaFile,
} from '../lib/mediaVault';
import {
  FIELD_LIMITS,
  type MedicalRecord,
  type MedicalRecordCategory,
  type Medication,
  type Pet,
  type VetAppointment,
  type VetContact,
} from '../types/pet411';
import { BottomSheet } from './BottomSheet';
import { MedicalPhotoScannerSheet } from './MedicalPhotoScannerSheet';

interface VetRecordsScreenProps {
  pet: Pet;
  appointments: VetAppointment[];
  contacts: VetContact[];
  records: MedicalRecord[];
  onSaveMedication: (
    input: Omit<Medication, 'id' | 'ownerId' | 'lastGivenAt'>,
    existingId?: string,
  ) => Promise<string | undefined | void>;
  onSaveAppointment: (
    input: Omit<VetAppointment, 'id' | 'ownerId'>,
    existingId?: string,
  ) => Promise<void>;
  onUpdateAppointmentStatus: (apptId: string, status: 'completed' | 'cancelled') => Promise<void>;
  onDeleteAppointment: (apptId: string) => Promise<void>;
  onSaveContact: (input: Omit<VetContact, 'id' | 'ownerId'>, existingId?: string) => Promise<void>;
  onDeleteContact: (contactId: string) => Promise<void>;
  onSaveRecord: (input: Omit<MedicalRecord, 'id' | 'ownerId'>, existingId?: string) => Promise<void>;
  onDeleteRecord: (record: MedicalRecord) => Promise<void>;
}

const RECORD_CATEGORY_LABELS: Record<MedicalRecordCategory, string> = {
  vaccination: 'Vaccination',
  prescription: 'Prescription',
  lab_result: 'Lab Result',
  invoice: 'Visit Summary / Invoice',
  exam_photo: 'Medical Photo',
  other: 'Other Document',
};

export function VetRecordsScreen({
  pet,
  appointments,
  contacts,
  records,
  onSaveMedication,
  onSaveAppointment,
  onUpdateAppointmentStatus,
  onDeleteAppointment,
  onSaveContact,
  onDeleteContact,
  onSaveRecord,
  onDeleteRecord,
}: VetRecordsScreenProps) {
  const [section, setSection] = useState<'records' | 'appointments' | 'contacts'>('records');
  const [recordFilter, setRecordFilter] = useState<'all' | MedicalRecordCategory>('all');
  const [recordQuery, setRecordQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Preview modal for uploaded PDF / photo
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    name: string;
    mime: string;
    url: string;
  } | null>(null);
  const [previewError, setPreviewError] = useState('');

  // Appointment Sheet state
  const [apptSheetOpen, setApptSheetOpen] = useState(false);
  const [editingAppt, setEditingAppt] = useState<VetAppointment | null>(null);
  const [apptTitle, setApptTitle] = useState('');
  const [apptClinic, setApptClinic] = useState('');
  const [apptVet, setApptVet] = useState('');
  const [apptDate, setApptDate] = useState(getTodayIso());
  const [apptTime, setApptTime] = useState('10:00');
  const [apptReminders, setApptReminders] = useState(true);
  const [apptNotes, setApptNotes] = useState('');

  // Contact Sheet state
  const [contactSheetOpen, setContactSheetOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<VetContact | null>(null);
  const [clinicName, setClinicName] = useState('');
  const [doctorName, setDoctorName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [hours, setHours] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);
  const [contactNotes, setContactNotes] = useState('');

  // Record Sheet state
  const [recordSheetOpen, setRecordSheetOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MedicalRecord | null>(null);
  const [recTitle, setRecTitle] = useState('');
  const [recCategory, setRecCategory] = useState<MedicalRecordCategory>('vaccination');
  const [recDate, setRecDate] = useState(getTodayIso());
  const [recNextDue, setRecNextDue] = useState('');
  const [recClinic, setRecClinic] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [existingAttachment, setExistingAttachment] = useState({
    id: '',
    name: '',
    mime: '',
    size: 0,
  });
  const recordFileInputId = useId();
  const [recordFileError, setRecordFileError] = useState('');
  const [saving, setSaving] = useState(false);

  const petAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.petId === pet.id)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [appointments, pet.id],
  );

  const sortedContacts = useMemo(
    () => [...contacts].sort((a, b) => Number(b.isEmergency) - Number(a.isEmergency)),
    [contacts],
  );

  const filteredRecords = useMemo(() => {
    const q = recordQuery.trim().toLowerCase();
    return records
      .filter((r) => r.petId === pet.id)
      .filter((r) => recordFilter === 'all' || r.category === recordFilter)
      .filter(
        (r) =>
          !q ||
          r.title.toLowerCase().includes(q) ||
          r.clinicName.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q),
      )
      .sort((a, b) => b.recordDate.localeCompare(a.recordDate));
  }, [records, pet.id, recordFilter, recordQuery]);

  // Handlers: Appointments
  const openAddAppt = () => {
    setEditingAppt(null);
    setApptTitle('');
    setApptClinic(contacts.find((c) => !c.isEmergency)?.clinicName ?? '');
    setApptVet(contacts.find((c) => !c.isEmergency)?.doctorName ?? '');
    setApptDate(getTodayIso());
    setApptTime('10:00');
    setApptReminders(true);
    setApptNotes('');
    setApptSheetOpen(true);
  };

  const openEditAppt = (appt: VetAppointment) => {
    setEditingAppt(appt);
    setApptTitle(appt.title);
    setApptClinic(appt.clinicName);
    setApptVet(appt.vetName);
    setApptDate(appt.date);
    setApptTime(appt.time);
    setApptReminders(appt.remindersEnabled);
    setApptNotes(appt.notes);
    setApptSheetOpen(true);
  };

  const handleSaveAppt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptTitle.trim() || !apptClinic.trim()) return;
    setSaving(true);
    try {
      await onSaveAppointment(
        {
          petId: pet.id,
          title: apptTitle.trim(),
          clinicName: apptClinic.trim(),
          vetName: apptVet.trim(),
          date: apptDate || getTodayIso(),
          time: apptTime,
          status: editingAppt?.status ?? 'upcoming',
          remindersEnabled: apptReminders,
          notes: apptNotes.trim(),
        },
        editingAppt?.id,
      );
      setApptSheetOpen(false);
    } finally {
      setSaving(false);
    }
  };

  // Handlers: Contacts
  const openAddContact = () => {
    setEditingContact(null);
    setClinicName('');
    setDoctorName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setHours('');
    setIsEmergency(false);
    setContactNotes('');
    setContactSheetOpen(true);
  };

  const openEditContact = (c: VetContact) => {
    setEditingContact(c);
    setClinicName(c.clinicName);
    setDoctorName(c.doctorName);
    setPhone(c.phone);
    setEmail(c.email);
    setAddress(c.address);
    setHours(c.hours);
    setIsEmergency(c.isEmergency);
    setContactNotes(c.notes);
    setContactSheetOpen(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicName.trim() || !phone.trim()) return;
    setSaving(true);
    try {
      await onSaveContact(
        {
          clinicName: clinicName.trim(),
          doctorName: doctorName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          hours: hours.trim(),
          isEmergency,
          notes: contactNotes.trim(),
        },
        editingContact?.id,
      );
      setContactSheetOpen(false);
    } finally {
      setSaving(false);
    }
  };

  // Handlers: Medical Records + File Upload (Photo/PDF)
  const openAddRecord = () => {
    setEditingRecord(null);
    setRecTitle('');
    setRecCategory('vaccination');
    setRecDate(getTodayIso());
    setRecNextDue('');
    setRecClinic(contacts.find((c) => !c.isEmergency)?.clinicName ?? '');
    setRecNotes('');
    setPendingFile(null);
    setRecordFileError('');
    setExistingAttachment({ id: '', name: '', mime: '', size: 0 });
    setRecordSheetOpen(true);
  };

  const openEditRecord = (r: MedicalRecord) => {
    setEditingRecord(r);
    setRecTitle(r.title);
    setRecCategory(r.category);
    setRecDate(r.recordDate);
    setRecNextDue(r.nextDueDate);
    setRecClinic(r.clinicName);
    setRecNotes(r.notes);
    setPendingFile(null);
    setExistingAttachment({
      id: r.attachmentLocalId,
      name: r.attachmentName,
      mime: r.attachmentMime,
      size: r.attachmentSize,
    });
    setRecordSheetOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim()) return;
    setSaving(true);
    try {
      let attachmentLocalId = existingAttachment.id;
      let attachmentName = existingAttachment.name;
      let attachmentMime = existingAttachment.mime;
      let attachmentSize = existingAttachment.size;

      if (pendingFile) {
        const localId = generateSafeId('doc');
        const isPdf =
          pendingFile.type === 'application/pdf' ||
          pendingFile.name.toLowerCase().endsWith('.pdf');
        if (!isPdf && isSupportedImageFile(pendingFile)) {
          const minimized = await normalizeImageFile(pendingFile);
          await saveMediaFile(localId, minimized.file, minimized.file.name, minimized.mimeType);
          attachmentLocalId = localId;
          attachmentName = minimized.file.name.slice(0, FIELD_LIMITS.attachmentName);
          attachmentMime = minimized.mimeType.slice(0, FIELD_LIMITS.attachmentMime);
          attachmentSize = minimized.minimizedBytes;
        } else {
          await saveMediaFile(
            localId,
            pendingFile,
            pendingFile.name,
            pendingFile.type || 'application/octet-stream',
          );
          attachmentLocalId = localId;
          attachmentName = pendingFile.name.slice(0, FIELD_LIMITS.attachmentName);
          attachmentMime = (pendingFile.type || 'application/octet-stream').slice(
            0,
            FIELD_LIMITS.attachmentMime,
          );
          attachmentSize = pendingFile.size;
        }
      }

      await onSaveRecord(
        {
          petId: pet.id,
          title: recTitle.trim(),
          category: recCategory,
          recordDate: recDate || getTodayIso(),
          nextDueDate: recNextDue,
          clinicName: recClinic.trim(),
          notes: recNotes.trim(),
          attachmentLocalId,
          attachmentName,
          attachmentMime,
          attachmentSize,
        },
        editingRecord?.id,
      );
      setRecordSheetOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenAttachment = async (rec: MedicalRecord) => {
    setPreviewError('');
    if (!rec.attachmentLocalId) return;
    const entry = await getMediaFile(rec.attachmentLocalId);
    if (!entry) {
      setPreviewError(
        `"${rec.attachmentName}" was uploaded on another device. Re-attach the file on this device to preview it locally.`,
      );
      return;
    }
    const url = URL.createObjectURL(entry.blob);
    setPreviewDoc({
      title: rec.title,
      name: rec.attachmentName || entry.name,
      mime: rec.attachmentMime || entry.mimeType,
      url,
    });
  };

  const closePreview = () => {
    if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
    setPreviewDoc(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[var(--species-ink)]">
            Vet &amp; Medical Vault
          </h1>
          <p className="text-xs text-[var(--species-muted)] mt-0.5">
            Adult-only papers, shots, vet visits &amp; clinic numbers for {pet.name}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="min-h-[48px] px-4 rounded-2xl bg-[#FACC15] text-[#111111] border-2 border-[#111111] text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap hover:bg-[#FDE047] transition-colors"
          >
            <Camera className="w-4 h-4" />
            Add by Picture
          </button>
          <button
            type="button"
            onClick={() => {
              if (section === 'records') openAddRecord();
              else if (section === 'appointments') openAddAppt();
              else openAddContact();
            }}
            className="min-h-[48px] px-4 rounded-2xl text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
            style={{ backgroundColor: 'var(--species-accent)' }}
          >
            <Plus className="w-4 h-4" />
            {section === 'records'
              ? 'Add Record'
              : section === 'appointments'
                ? 'Book Visit'
                : 'Add Clinic'}
          </button>
        </div>
      </div>

      {/* Sub-navigation Segmented Control */}
      <div
        className="flex flex-wrap p-1 rounded-2xl border gap-1 w-fit"
        style={{ backgroundColor: 'var(--species-surface-subtle)', borderColor: 'var(--species-border)' }}
      >
        <button
          type="button"
          onClick={() => setSection('records')}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
            section === 'records' ? 'bg-white text-[var(--species-ink)] shadow-xs' : 'text-[var(--species-muted)]'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Papers &amp; Shots ({records.filter((r) => r.petId === pet.id).length})
        </button>
        <button
          type="button"
          onClick={() => setSection('appointments')}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
            section === 'appointments' ? 'bg-white text-[var(--species-ink)] shadow-xs' : 'text-[var(--species-muted)]'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          Vet Visits ({petAppointments.filter((a) => a.status === 'upcoming').length})
        </button>
        <button
          type="button"
          onClick={() => setSection('contacts')}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
            section === 'contacts' ? 'bg-white text-[var(--species-ink)] shadow-xs' : 'text-[var(--species-muted)]'
          }`}
        >
          <Stethoscope className="w-3.5 h-3.5" />
          Vet Numbers ({contacts.length})
        </button>
      </div>

      {previewError && (
        <div className="rounded-2xl p-3.5 bg-amber-50 border border-amber-200 text-xs text-amber-900">
          {previewError}
        </div>
      )}

      {/* SECTION 1: MEDICAL RECORDS & VACCINES */}
      {section === 'records' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--species-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={recordQuery}
                onChange={(e) => setRecordQuery(e.target.value)}
                placeholder="Search vaccines, prescriptions, lab notes..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-white border text-sm"
                style={{ borderColor: 'var(--species-border)' }}
              />
            </div>
            <select
              aria-label="Filter record category"
              value={recordFilter}
              onChange={(e) => setRecordFilter(e.target.value as 'all' | MedicalRecordCategory)}
              className="min-h-[44px] px-3.5 rounded-xl bg-white border text-sm"
              style={{ borderColor: 'var(--species-border)' }}
            >
              <option value="all">All Categories</option>
              {Object.entries(RECORD_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {filteredRecords.length === 0 ? (
            <div
              className="bg-white rounded-3xl p-8 border text-center space-y-3"
              style={{ borderColor: 'var(--species-border)' }}
            >
              <FileText className="w-8 h-8 mx-auto text-[var(--species-muted)]" />
              <h2 className="font-display text-base font-bold text-[var(--species-ink)]">
                No medical records found
              </h2>
              <p className="text-xs text-[var(--species-muted)] max-w-sm mx-auto">
                Store vaccination dates, booster reminders, lab PDFs, prescriptions, and exam photos for {pet.name}.
              </p>
              <button
                type="button"
                onClick={openAddRecord}
                className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                <Plus className="w-4 h-4" />
                Upload First Record
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredRecords.map((rec) => {
                const booster = rec.nextDueDate ? formatCountdownLabel(daysUntil(rec.nextDueDate)) : null;
                return (
                  <article
                    key={rec.id}
                    className="bg-white rounded-3xl p-5 border flex flex-col justify-between gap-3.5"
                    style={{ borderColor: 'var(--species-border)' }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs text-[var(--species-muted)] tabular-nums">
                            {RECORD_CATEGORY_LABELS[rec.category]} · {formatShortDate(rec.recordDate)}
                          </p>
                          <h3 className="font-display text-base font-bold text-[var(--species-ink)] mt-0.5">
                            {rec.title}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditRecord(rec)}
                          aria-label={`Edit ${rec.title}`}
                          className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[var(--species-muted)] hover:bg-black/5"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>

                      {rec.clinicName && (
                        <p className="text-xs text-[var(--species-muted)]">{rec.clinicName}</p>
                      )}

                      {rec.nextDueDate && booster && (
                        <p
                          className={`text-xs font-semibold tabular-nums ${
                            booster.tone === 'overdue'
                              ? 'text-red-700'
                              : booster.tone === 'today' || booster.tone === 'soon'
                                ? 'text-amber-700'
                                : 'text-[var(--species-accent-ink)]'
                          }`}
                        >
                          Next Booster / Follow-up: {formatShortDate(rec.nextDueDate)} ({booster.label})
                        </p>
                      )}

                      {rec.notes && (
                        <p className="text-xs text-[var(--species-muted)] leading-relaxed">
                          {rec.notes}
                        </p>
                      )}
                    </div>

                    {rec.attachmentName && (
                      <div className="pt-3 border-t border-black/8 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex items-center gap-2 text-xs text-[var(--species-ink)]">
                          <Paperclip className="w-3.5 h-3.5 shrink-0 text-[var(--species-muted)]" />
                          <span className="truncate font-medium">{rec.attachmentName}</span>
                          <span className="text-[var(--species-muted)] shrink-0 tabular-nums">
                            {formatBytes(rec.attachmentSize)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenAttachment(rec)}
                          className="min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                          style={{
                            backgroundColor: 'var(--species-accent-soft)',
                            color: 'var(--species-accent-ink)',
                          }}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: VET APPOINTMENTS */}
      {section === 'appointments' && (
        <div className="space-y-4">
          {petAppointments.length === 0 ? (
            <div
              className="bg-white rounded-3xl p-8 border text-center space-y-3"
              style={{ borderColor: 'var(--species-border)' }}
            >
              <Calendar className="w-8 h-8 mx-auto text-[var(--species-muted)]" />
              <h2 className="font-display text-base font-bold text-[var(--species-ink)]">
                No vet appointments logged for {pet.name}
              </h2>
              <button
                type="button"
                onClick={openAddAppt}
                className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                <Plus className="w-4 h-4" />
                Schedule Vet Visit
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {petAppointments.map((appt) => {
                const isUpcoming = appt.status === 'upcoming';
                const countdown = isUpcoming ? formatCountdownLabel(daysUntil(appt.date)) : null;
                return (
                  <article
                    key={appt.id}
                    className="bg-white rounded-3xl p-5 border flex flex-col justify-between gap-4"
                    style={{ borderColor: 'var(--species-border)' }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold tabular-nums text-[var(--species-accent-ink)]">
                            {formatShortDate(appt.date)}
                            {appt.time ? ` · ${formatTime12h(appt.time)}` : ''}
                            {countdown ? ` · ${countdown.label}` : ` · ${appt.status}`}
                          </p>
                          <h3 className="font-display text-base font-bold text-[var(--species-ink)] mt-0.5">
                            {appt.title}
                          </h3>
                          <p className="text-xs text-[var(--species-muted)] mt-0.5">
                            {appt.clinicName}
                            {appt.vetName ? ` · ${appt.vetName}` : ''}
                          </p>
                        </div>
                        {isUpcoming && (
                          <button
                            type="button"
                            onClick={() => openEditAppt(appt)}
                            aria-label={`Edit ${appt.title}`}
                            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[var(--species-muted)] hover:bg-black/5"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {appt.notes && (
                        <p className="text-xs text-[var(--species-muted)] leading-relaxed">
                          {appt.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-black/8">
                      <button
                        type="button"
                        onClick={() => onDeleteAppointment(appt.id)}
                        className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                      {isUpcoming ? (
                        <button
                          type="button"
                          onClick={() => onUpdateAppointmentStatus(appt.id, 'completed')}
                          className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                          style={{ backgroundColor: 'var(--species-accent)' }}
                        >
                          <Check className="w-4 h-4" />
                          Mark Attended
                        </button>
                      ) : (
                        <span className="text-xs font-semibold capitalize text-[var(--species-muted)]">
                          {appt.status}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: VET & EMERGENCY CONTACTS */}
      {section === 'contacts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sortedContacts.length === 0 ? (
            <div
              className="lg:col-span-2 bg-white rounded-3xl p-8 border text-center space-y-3"
              style={{ borderColor: 'var(--species-border)' }}
            >
              <Stethoscope className="w-8 h-8 mx-auto text-[var(--species-muted)]" />
              <h2 className="font-display text-base font-bold text-[var(--species-ink)]">
                Save your primary vet &amp; 24/7 emergency hospital
              </h2>
              <button
                type="button"
                onClick={openAddContact}
                className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                <Plus className="w-4 h-4" />
                Add Clinic Contact
              </button>
            </div>
          ) : (
            sortedContacts.map((c) => (
              <article
                key={c.id}
                className="bg-white rounded-3xl p-5 border flex flex-col justify-between gap-4"
                style={{ borderColor: c.isEmergency ? 'rgba(220,38,38,0.28)' : 'var(--species-border)' }}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p
                        className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                          c.isEmergency ? 'text-red-700' : 'text-[var(--species-accent-ink)]'
                        }`}
                      >
                        {c.isEmergency && <ShieldAlert className="w-3.5 h-3.5" />}
                        {c.isEmergency ? '24/7 Emergency Clinic' : 'Primary / Specialist Vet'}
                      </p>
                      <h3 className="font-display text-base font-bold text-[var(--species-ink)] mt-0.5">
                        {c.clinicName}
                      </h3>
                      {c.doctorName && (
                        <p className="text-xs text-[var(--species-muted)]">{c.doctorName}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditContact(c)}
                      aria-label={`Edit ${c.clinicName}`}
                      className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[var(--species-muted)] hover:bg-black/5"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs font-mono-num text-[var(--species-ink)] pt-1">{c.phone}</p>
                  {c.address && <p className="text-xs text-[var(--species-muted)]">{c.address}</p>}
                  {c.hours && <p className="text-xs text-[var(--species-muted)]">{c.hours}</p>}
                  {c.notes && <p className="text-xs text-[var(--species-muted)] pt-1">{c.notes}</p>}
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-black/8">
                  {c.email ? (
                    <a
                      href={`mailto:${c.email}`}
                      className="text-xs font-medium text-[var(--species-muted)] underline truncate"
                    >
                      {c.email}
                    </a>
                  ) : (
                    <span className="text-xs text-[var(--species-muted)]">Tap to dial</span>
                  )}
                  <a
                    href={`tel:${c.phone.replace(/[^0-9+]/g, '')}`}
                    className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 ${
                      c.isEmergency ? 'bg-red-600 hover:bg-red-700' : ''
                    }`}
                    style={!c.isEmergency ? { backgroundColor: 'var(--species-accent)' } : undefined}
                  >
                    <Phone className="w-4 h-4" />
                    Call Clinic
                  </a>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* SHEET 1: Add/Edit Medical Record */}
      <BottomSheet
        open={recordSheetOpen}
        onClose={() => setRecordSheetOpen(false)}
        title={editingRecord ? 'Edit Medical Record' : `Add Medical Record for ${pet.name}`}
        footer={
          <div className="flex items-center justify-between gap-3">
            {editingRecord ? (
              <button
                type="button"
                onClick={async () => {
                  await onDeleteRecord(editingRecord);
                  setRecordSheetOpen(false);
                }}
                className="min-h-[48px] px-4 rounded-xl border border-red-200 text-red-700 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRecordSheetOpen(false)}
                className="min-h-[48px] px-4 rounded-xl border border-black/15 text-sm font-medium text-[var(--species-muted)]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              form="record-form"
              disabled={saving}
              className="flex-1 min-h-[48px] px-5 rounded-xl text-white font-semibold text-sm disabled:opacity-60"
              style={{ backgroundColor: 'var(--species-accent)' }}
            >
              {saving ? 'Saving...' : 'Save Record'}
            </button>
          </div>
        }
      >
        <form id="record-form" onSubmit={handleSaveRecord} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="rec-title" className="block text-xs font-semibold text-[var(--species-muted)]">
              Record Title *
            </label>
            <input
              id="rec-title"
              type="text"
              required
              maxLength={FIELD_LIMITS.recordTitle}
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="e.g., Rabies 3-Year Vaccine, Blood Chemistry Panel"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="rec-cat" className="block text-xs font-semibold text-[var(--species-muted)]">
                Category
              </label>
              <select
                id="rec-cat"
                value={recCategory}
                onChange={(e) => setRecCategory(e.target.value as MedicalRecordCategory)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm bg-white"
              >
                {Object.entries(RECORD_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="rec-date" className="block text-xs font-semibold text-[var(--species-muted)]">
                Record Date *
              </label>
              <input
                id="rec-date"
                type="date"
                required
                value={recDate}
                onChange={(e) => setRecDate(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="rec-due" className="block text-xs font-semibold text-[var(--species-muted)]">
                Next Booster / Renewal (optional)
              </label>
              <input
                id="rec-due"
                type="date"
                value={recNextDue}
                onChange={(e) => setRecNextDue(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm font-mono-num"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="rec-clinic" className="block text-xs font-semibold text-[var(--species-muted)]">
                Clinic / Lab Name
              </label>
              <input
                id="rec-clinic"
                type="text"
                maxLength={FIELD_LIMITS.clinicName}
                value={recClinic}
                onChange={(e) => setRecClinic(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>

          {/* Photo / PDF File Upload */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--species-muted)]">
              Attach Photo or PDF Document
            </span>
            <div className="p-3.5 rounded-2xl border border-dashed border-black/20 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--species-ink)] truncate">
                  {pendingFile
                    ? pendingFile.name
                    : existingAttachment.name || 'No file attached'}
                </p>
                <p className="text-[11px] text-[var(--species-muted)]">
                  {pendingFile
                    ? formatBytes(pendingFile.size)
                    : existingAttachment.name
                      ? formatBytes(existingAttachment.size)
                      : 'Supports PDF, JPG, PNG, WebP'}
                </p>
              </div>
              <label
                htmlFor={recordFileInputId}
                className="min-h-[42px] px-3.5 rounded-xl border border-black/15 text-xs font-semibold hover:bg-black/5 whitespace-nowrap inline-flex items-center cursor-pointer"
              >
                Choose File
              </label>
              <input
                id={recordFileInputId}
                type="file"
                accept="image/*,application/pdf"
                onClick={(e) => {
                  e.currentTarget.value = '';
                }}
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  if (!f) return;
                  if (f.size > FIELD_LIMITS.maxAttachmentBytes) {
                    setRecordFileError(
                      `File is too large. Please keep attachments under ${formatBytes(FIELD_LIMITS.maxAttachmentBytes)}.`,
                    );
                    return;
                  }
                  setRecordFileError('');
                  setPendingFile(f);
                }}
                className="sr-only"
              />
            </div>
            {recordFileError && (
              <p className="text-xs font-medium text-red-700" role="alert">
                {recordFileError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rec-notes" className="block text-xs font-semibold text-[var(--species-muted)]">
              Notes &amp; Lot Numbers
            </label>
            <textarea
              id="rec-notes"
              rows={3}
              maxLength={FIELD_LIMITS.notes}
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
              className="w-full p-3 rounded-xl border border-black/15 text-sm resize-none"
            />
          </div>
        </form>
      </BottomSheet>

      {/* SHEET 2: Add/Edit Vet Appointment */}
      <BottomSheet
        open={apptSheetOpen}
        onClose={() => setApptSheetOpen(false)}
        title={editingAppt ? 'Edit Appointment' : `Schedule Visit for ${pet.name}`}
        footer={
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setApptSheetOpen(false)}
              className="min-h-[48px] px-4 rounded-xl border border-black/15 text-sm font-medium text-[var(--species-muted)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="appt-form"
              disabled={saving}
              className="flex-1 min-h-[48px] px-5 rounded-xl text-white font-semibold text-sm disabled:opacity-60"
              style={{ backgroundColor: 'var(--species-accent)' }}
            >
              {saving ? 'Saving...' : 'Save Appointment'}
            </button>
          </div>
        }
      >
        <form id="appt-form" onSubmit={handleSaveAppt} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="appt-title" className="block text-xs font-semibold text-[var(--species-muted)]">
              Reason for Visit *
            </label>
            <input
              id="appt-title"
              type="text"
              required
              maxLength={FIELD_LIMITS.apptTitle}
              value={apptTitle}
              onChange={(e) => setApptTitle(e.target.value)}
              placeholder="e.g., Annual Wellness Exam, Dental Cleaning"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="appt-clinic" className="block text-xs font-semibold text-[var(--species-muted)]">
                Clinic Name *
              </label>
              <input
                id="appt-clinic"
                type="text"
                required
                maxLength={FIELD_LIMITS.clinicName}
                value={apptClinic}
                onChange={(e) => setApptClinic(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="appt-vet" className="block text-xs font-semibold text-[var(--species-muted)]">
                Veterinarian
              </label>
              <input
                id="appt-vet"
                type="text"
                maxLength={FIELD_LIMITS.vetName}
                value={apptVet}
                onChange={(e) => setApptVet(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="appt-date" className="block text-xs font-semibold text-[var(--species-muted)]">
                Date *
              </label>
              <input
                id="appt-date"
                type="date"
                required
                value={apptDate}
                onChange={(e) => setApptDate(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm font-mono-num"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="appt-time" className="block text-xs font-semibold text-[var(--species-muted)]">
                Time
              </label>
              <input
                id="appt-time"
                type="time"
                value={apptTime}
                onChange={(e) => setApptTime(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm font-mono-num"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="appt-notes" className="block text-xs font-semibold text-[var(--species-muted)]">
              Prep Notes &amp; Questions for Vet
            </label>
            <textarea
              id="appt-notes"
              rows={2}
              maxLength={FIELD_LIMITS.apptNotes}
              value={apptNotes}
              onChange={(e) => setApptNotes(e.target.value)}
              className="w-full p-3 rounded-xl border border-black/15 text-sm resize-none"
            />
          </div>
          <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
            <input
              type="checkbox"
              checked={apptReminders}
              onChange={(e) => setApptReminders(e.target.checked)}
              className="w-5 h-5 rounded accent-[var(--species-accent)]"
            />
            <span className="text-sm font-medium text-[var(--species-ink)]">
              Appointment reminder alert
            </span>
          </label>
        </form>
      </BottomSheet>

      {/* SHEET 3: Add/Edit Clinic Contact */}
      <BottomSheet
        open={contactSheetOpen}
        onClose={() => setContactSheetOpen(false)}
        title={editingContact ? 'Edit Clinic Contact' : 'Add Vet / Emergency Clinic'}
        footer={
          <div className="flex items-center justify-between gap-3">
            {editingContact ? (
              <button
                type="button"
                onClick={async () => {
                  await onDeleteContact(editingContact.id);
                  setContactSheetOpen(false);
                }}
                className="min-h-[48px] px-4 rounded-xl border border-red-200 text-red-700 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setContactSheetOpen(false)}
                className="min-h-[48px] px-4 rounded-xl border border-black/15 text-sm font-medium text-[var(--species-muted)]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              form="contact-form"
              disabled={saving}
              className="flex-1 min-h-[48px] px-5 rounded-xl text-white font-semibold text-sm disabled:opacity-60"
              style={{ backgroundColor: 'var(--species-accent)' }}
            >
              {saving ? 'Saving...' : 'Save Clinic'}
            </button>
          </div>
        }
      >
        <form id="contact-form" onSubmit={handleSaveContact} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="c-clinic" className="block text-xs font-semibold text-[var(--species-muted)]">
              Clinic / Hospital Name *
            </label>
            <input
              id="c-clinic"
              type="text"
              required
              maxLength={FIELD_LIMITS.clinicName}
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="c-phone" className="block text-xs font-semibold text-[var(--species-muted)]">
                Phone Number *
              </label>
              <input
                id="c-phone"
                type="tel"
                required
                maxLength={FIELD_LIMITS.phone}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm font-mono-num"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="c-doc" className="block text-xs font-semibold text-[var(--species-muted)]">
                Doctor / Specialist
              </label>
              <input
                id="c-doc"
                type="text"
                maxLength={FIELD_LIMITS.vetName}
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="c-address" className="block text-xs font-semibold text-[var(--species-muted)]">
              Address
            </label>
            <input
              id="c-address"
              type="text"
              maxLength={FIELD_LIMITS.address}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="c-hours" className="block text-xs font-semibold text-[var(--species-muted)]">
                Hours
              </label>
              <input
                id="c-hours"
                type="text"
                maxLength={FIELD_LIMITS.hours}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                placeholder="Mon–Sat 8am–6pm"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="c-email" className="block text-xs font-semibold text-[var(--species-muted)]">
                Email
              </label>
              <input
                id="c-email"
                type="email"
                maxLength={FIELD_LIMITS.email}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-black/15 text-sm"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2.5 min-h-[44px] cursor-pointer">
            <input
              type="checkbox"
              checked={isEmergency}
              onChange={(e) => setIsEmergency(e.target.checked)}
              className="w-5 h-5 rounded accent-red-600"
            />
            <span className="text-sm font-semibold text-red-700">
              Mark as 24/7 Emergency Clinic
            </span>
          </label>
        </form>
      </BottomSheet>

      {/* Document / Photo Viewer Sheet */}
      <BottomSheet
        open={Boolean(previewDoc)}
        onClose={closePreview}
        title={previewDoc?.title ?? 'Document Preview'}
        subtitle={previewDoc?.name}
        maxWidthClass="lg:max-w-3xl"
        footer={
          previewDoc ? (
            <div className="flex justify-end gap-3">
              <a
                href={previewDoc.url}
                download={previewDoc.name}
                className="min-h-[46px] px-5 rounded-xl text-white text-sm font-semibold inline-flex items-center gap-2"
                style={{ backgroundColor: 'var(--species-accent)' }}
              >
                <Download className="w-4 h-4" />
                Download File
              </a>
            </div>
          ) : undefined
        }
      >
        {previewDoc && (
          <div className="w-full">
            {previewDoc.mime.startsWith('image/') ? (
              <img
                src={previewDoc.url}
                alt={previewDoc.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[65vh] object-contain rounded-2xl bg-black/5"
              />
            ) : previewDoc.mime === 'application/pdf' ? (
              <iframe
                src={previewDoc.url}
                title={previewDoc.title}
                className="w-full h-[65vh] rounded-2xl border border-black/10"
              />
            ) : (
              <div className="p-6 text-center text-sm text-[var(--species-muted)]">
                Preview not supported for this file format. Use Download File below.
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      <MedicalPhotoScannerSheet
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        mode="medical_record"
        pet={pet}
        existingContacts={contacts}
        onSaveMedication={onSaveMedication}
        onSaveRecord={onSaveRecord}
        onSaveAppointment={onSaveAppointment}
        onSaveContact={onSaveContact}
      />
    </div>
  );
}
