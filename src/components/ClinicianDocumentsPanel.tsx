import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Mail,
  Pill,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DailyMedicationItem,
  HealthLabReport,
  HealthLabReportCategory,
  HealthLabReportStatus,
  MealTiming,
  MedicationForm,
  MedicationSlot,
  PatientRecord,
  PatientTrackingCheckpoint,
  PrescriptionRecord,
  ReminderMailRecord,
  SupportedLanguage,
  UploadedAttachment,
} from '../types/clinical.ts';

interface ClinicianDocumentsPanelProps {
  patient: PatientRecord;
  staffName: string;
  staffRole: string;
  onUpdatePatient: (updated: PatientRecord) => void;
}

type DocSubTab = 'prescriptions' | 'reports' | 'tracking' | 'mails';

const REPORT_CATEGORIES: HealthLabReportCategory[] = [
  'Blood Test Report',
  'Urine Test Report',
  'Viral Fever & Infection Panel',
  'Diabetes & Blood Sugar Panel',
  'Healthcare Condition Report',
  'Lab Test Report',
  'Cardiac & Vitals Report',
  'Imaging & Radiology',
  'Discharge Summary Report',
];

const TRACKING_STAGES: PatientTrackingCheckpoint['stage'][] = [
  'After 1st Doctor Appointment',
  'After 2nd Doctor Appointment',
  'General Recovery Check',
  'Discharge Baseline',
];

const REPORT_STATUSES: HealthLabReportStatus[] = ['Normal', 'Attention Needed', 'Critical'];

const LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Spanish',
];

const SLOTS: MedicationSlot[] = ['Morning', 'Afternoon', 'Evening', 'Night'];
const PILL_COLORS = ['#0F766E', '#2563EB', '#D97706', '#7C3AED', '#DC2626', '#059669'];

const ALLOWED_FILE_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);
const MAX_FILE_BYTES = 1_500_000;

function readFileAsAttachment(file: File): Promise<UploadedAttachment> {
  return new Promise((resolve, reject) => {
    const mime = file.type.toLowerCase();
    if (!ALLOWED_FILE_TYPES.has(mime)) {
      reject(new Error('Unsupported file type. Please upload PDF, PNG, JPG, WEBP, or TXT.'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('File is too large. Maximum allowed attachment size is 1.5 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Unable to read uploaded file.'));
        return;
      }
      resolve({
        fileName: file.name,
        mimeType: mime,
        sizeBytes: file.size,
        dataUrl: reader.result,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function nowDateIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowTime12(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function ClinicianDocumentsPanel({
  patient,
  staffName,
  staffRole,
  onUpdatePatient,
}: ClinicianDocumentsPanelProps) {
  const [subTab, setSubTab] = useState<DocSubTab>('prescriptions');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Prescription Upload State
  const [rxMedicine, setRxMedicine] = useState('');
  const [rxDosage, setRxDosage] = useState('1 Tablet');
  const [rxForm, setRxForm] = useState<MedicationForm>('Tablet');
  const [rxMeal, setRxMeal] = useState<MealTiming>('After Food');
  const [rxSlots, setRxSlots] = useState<MedicationSlot[]>(['Morning']);
  const [rxDuration, setRxDuration] = useState('30 days');
  const [rxDate, setRxDate] = useState(nowDateIso);
  const [rxTime, setRxTime] = useState(nowTime12);
  const [rxInstructions, setRxInstructions] = useState('');
  const [rxAttachment, setRxAttachment] = useState<UploadedAttachment | undefined>(undefined);
  const [syncToDailySchedule, setSyncToDailySchedule] = useState(true);

  // Lab / Health Report Upload State
  const [repTitle, setRepTitle] = useState('');
  const [repCategory, setRepCategory] = useState<HealthLabReportCategory>(
    'Diabetes & Blood Sugar Panel'
  );
  const [repDate, setRepDate] = useState(nowDateIso);
  const [repTime, setRepTime] = useState(nowTime12);
  const [repMetrics, setRepMetrics] = useState('');
  const [repFindings, setRepFindings] = useState('');
  const [repStatus, setRepStatus] = useState<HealthLabReportStatus>('Attention Needed');
  const [repNotes, setRepNotes] = useState('');
  const [repAttachment, setRepAttachment] = useState<UploadedAttachment | undefined>(undefined);

  // Daily Reminder Mail State
  const [mailEmail, setMailEmail] = useState(patient.email || '');
  const [mailLanguage, setMailLanguage] = useState<SupportedLanguage>(patient.preferredLanguage);
  const [mailSchedule, setMailSchedule] = useState('Daily at 08:00 AM');
  const [mailSubject, setMailSubject] = useState(
    `Daily Medicine & Care Reminder — ${patient.primaryDiagnosis}`
  );
  const [mailBody, setMailBody] = useState(() => {
    const meds = patient.dailyMedications
      .map((m) => `${m.name} (${m.doseLabel}, ${m.slots.join(' & ')}, ${m.mealTiming})`)
      .join('; ');
    return `Hello ${patient.name},\nPlease take your daily prescribed medicines on time: ${meds || 'As prescribed by your doctor'}.\nYour next clinic appointment is with ${patient.appointment.doctorName} on ${patient.appointment.date} at ${patient.appointment.timeSlot}.`;
  });

  // Condition Tracking Update State
  const [trkStage, setTrkStage] = useState<PatientTrackingCheckpoint['stage']>(
    'After 1st Doctor Appointment'
  );
  const [trkDate, setTrkDate] = useState(nowDateIso);
  const [trkBp, setTrkBp] = useState(patient.bloodPressure || '126/80 mmHg');
  const [trkMetric, setTrkMetric] = useState('');
  const [trkSummary, setTrkSummary] = useState('');
  const [trkStatus, setTrkStatus] =
    useState<PatientTrackingCheckpoint['status']>('Completed');

  const prescriptions = patient.prescriptionRecords ?? [];
  const labReports = patient.labReports ?? [];
  const trackingCheckpoints = patient.trackingCheckpoints ?? [];
  const reminderMails = patient.reminderMails ?? [];

  function notifySuccess(msg: string) {
    setErrorMsg(null);
    setStatusBanner(msg);
  }

  function toggleRxSlot(slot: MedicationSlot) {
    setRxSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  }

  async function handleFileSelect(
    file: File | undefined,
    setter: (att: UploadedAttachment | undefined) => void
  ) {
    if (!file) return;
    setErrorMsg(null);
    try {
      const att = await readFileAsAttachment(file);
      setter(att);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach file.');
    }
  }

  function handleAddPrescription(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!rxMedicine.trim() || rxSlots.length === 0) {
      setErrorMsg('Please enter the medicine name and select at least one time slot.');
      return;
    }

    const newRx: PrescriptionRecord = {
      id: `rx-${Date.now()}`,
      medicineName: rxMedicine.trim(),
      dosage: rxDosage.trim() || '1 Tablet',
      form: rxForm,
      mealTiming: rxMeal,
      slots: rxSlots,
      durationDays: rxDuration.trim() || undefined,
      prescribedDate: rxDate || nowDateIso(),
      prescribedTime: rxTime.trim() || nowTime12(),
      prescribedBy: staffName,
      prescribedByRole: staffRole,
      instructions: rxInstructions.trim() || undefined,
      attachment: rxAttachment,
    };

    let nextDailyMeds = patient.dailyMedications;
    let nextMedStrings = patient.medications;

    if (syncToDailySchedule) {
      const newDailyItem: DailyMedicationItem = {
        id: `med-${Date.now()}`,
        name: newRx.medicineName,
        doseLabel: newRx.dosage,
        unitsPerDose: 1,
        form: newRx.form,
        mealTiming: newRx.mealTiming,
        slots: newRx.slots,
        pillColor: PILL_COLORS[patient.dailyMedications.length % PILL_COLORS.length],
        simplePurpose: newRx.instructions || 'Prescribed recovery medicine',
      };
      nextDailyMeds = [...patient.dailyMedications, newDailyItem];
      const textEntry = `${newRx.medicineName} (${newRx.dosage}) ${newRx.slots.join(' & ')} ${newRx.mealTiming}`;
      if (!nextMedStrings.includes(textEntry)) {
        nextMedStrings = [...nextMedStrings, textEntry];
      }
    }

    onUpdatePatient({
      ...patient,
      medications: nextMedStrings,
      dailyMedications: nextDailyMeds,
      prescriptionRecords: [newRx, ...prescriptions],
    });

    setRxMedicine('');
    setRxInstructions('');
    setRxAttachment(undefined);
    notifySuccess(
      `Prescription "${newRx.medicineName}" uploaded for ${newRx.prescribedDate} at ${newRx.prescribedTime} and synced to Patient Portal.`
    );
  }

  function handleRemovePrescription(rxId: string) {
    onUpdatePatient({
      ...patient,
      prescriptionRecords: prescriptions.filter((r) => r.id !== rxId),
    });
    notifySuccess('Prescription removed from patient record.');
  }

  function handleAddLabReport(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!repTitle.trim() || !repFindings.trim()) {
      setErrorMsg('Please enter the report title and key clinical findings.');
      return;
    }

    const newReport: HealthLabReport = {
      id: `rep-${Date.now()}`,
      title: repTitle.trim(),
      category: repCategory,
      reportDate: repDate || nowDateIso(),
      reportTime: repTime.trim() || nowTime12(),
      keyMetrics: repMetrics.trim() || undefined,
      summaryFindings: repFindings.trim(),
      status: repStatus,
      uploadedBy: staffName,
      uploadedByRole: staffRole,
      notes: repNotes.trim() || undefined,
      attachment: repAttachment,
    };

    onUpdatePatient({
      ...patient,
      labReports: [newReport, ...labReports],
    });

    setRepTitle('');
    setRepMetrics('');
    setRepFindings('');
    setRepNotes('');
    setRepAttachment(undefined);
    notifySuccess(
      `Report "${newReport.title}" uploaded (${newReport.reportDate} ${newReport.reportTime}) and visible in Patient Portal.`
    );
  }

  function handleRemoveReport(reportId: string) {
    onUpdatePatient({
      ...patient,
      labReports: labReports.filter((r) => r.id !== reportId),
    });
    notifySuccess('Health / lab report removed from patient record.');
  }

  function handleSaveTrackingCheckpoint(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!trkSummary.trim()) {
      setErrorMsg('Please enter condition progress notes for this stage.');
      return;
    }

    const checkpoint: PatientTrackingCheckpoint = {
      id: `trk-${Date.now()}`,
      stage: trkStage,
      date: trkDate || nowDateIso(),
      clinicianName: staffName,
      bloodPressure: trkBp.trim() || undefined,
      keyMetric: trkMetric.trim() || undefined,
      conditionSummary: trkSummary.trim(),
      status: trkStatus,
    };

    const existingWithoutStage = trackingCheckpoints.filter((c) => c.stage !== trkStage);
    const updatedList = [checkpoint, ...existingWithoutStage];

    onUpdatePatient({
      ...patient,
      bloodPressure: trkBp.trim() || patient.bloodPressure,
      trackingCheckpoints: updatedList,
    });

    setTrkMetric('');
    setTrkSummary('');
    notifySuccess(
      `Condition tracking "${trkStage}" updated and synced to Patient Portal.`
    );
  }

  function handleAutoDraftMail() {
    const rxLines =
      prescriptions.length > 0
        ? prescriptions
            .slice(0, 5)
            .map((r) => `- ${r.medicineName} (${r.dosage}, ${r.slots.join(' & ')}, ${r.mealTiming})`)
            .join('\n')
        : patient.dailyMedications
            .map((m) => `- ${m.name} (${m.doseLabel}, ${m.slots.join(' & ')}, ${m.mealTiming})`)
            .join('\n');

    setMailSubject(`Daily Recovery & Medicine Reminder — ${patient.name}`);
    setMailBody(
      `Hello ${patient.name},\n\nThis is a daily care reminder from ${staffName} (${patient.department}):\n\nToday's Medicines:\n${rxLines || '- Follow prescribed hospital discharge sheet'}\n\nNext Clinic Visit: ${patient.appointment.date} at ${patient.appointment.timeSlot} with ${patient.appointment.doctorName} (${patient.appointment.clinicRoom}).\n\nPlease reply or log in to your HexaCare Patient Portal if you have any doubts.`
    );
  }

  function handleSendReminderMail(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const cleanEmail = mailEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid patient email address or leave email blank for phone-only delivery.');
      return;
    }
    if (!mailSubject.trim() || !mailBody.trim()) {
      setErrorMsg('Please enter both the reminder mail subject and message.');
      return;
    }

    const sentTime = nowTime12();
    const newMail: ReminderMailRecord = {
      id: `mail-${Date.now()}`,
      recipientEmail: cleanEmail || undefined,
      recipientPhone: patient.phone,
      subject: mailSubject.trim(),
      messageBody: mailBody.trim(),
      scheduleLabel: mailSchedule,
      sentDate: nowDateIso(),
      sentTime,
      sentBy: staffName,
      language: mailLanguage,
      status: mailSchedule.toLowerCase().includes('daily') ? 'Scheduled Daily' : 'Sent',
    };

    onUpdatePatient({
      ...patient,
      email: cleanEmail || patient.email,
      reminderMails: [newMail, ...reminderMails],
      reminderConfig: {
        ...patient.reminderConfig,
        enabled: true,
        language: mailLanguage,
        lastDispatchedAt: sentTime,
        dailySmsPreview: mailBody.trim().slice(0, 320),
      },
    });

    notifySuccess(
      `Daily reminder mail scheduled & saved for ${patient.name}${cleanEmail ? ` (${cleanEmail})` : ''} — synced to Patient Portal.`
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
      <div className="pb-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-950">
            Upload Prescriptions, Health Reports &amp; Daily Reminder Mails
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Changes saved here by Doctors or Nurses / Staff sync immediately to {patient.name}&apos;s Patient Portal.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1.5 p-1.5 bg-slate-100 border border-slate-200 rounded-lg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'prescriptions'}
            onClick={() => setSubTab('prescriptions')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer ${
              subTab === 'prescriptions'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-teal-50 hover:text-teal-950'
            }`}
          >
            <Pill className={`w-3.5 h-3.5 ${subTab === 'prescriptions' ? 'text-white' : 'text-slate-500'}`} />
            <span>Prescriptions ({prescriptions.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'reports'}
            onClick={() => setSubTab('reports')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer ${
              subTab === 'reports'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-teal-50 hover:text-teal-950'
            }`}
          >
            <FileText className={`w-3.5 h-3.5 ${subTab === 'reports' ? 'text-white' : 'text-slate-500'}`} />
            <span>Health &amp; Lab Reports ({labReports.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'tracking'}
            onClick={() => setSubTab('tracking')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer ${
              subTab === 'tracking'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-teal-50 hover:text-teal-950'
            }`}
          >
            <Calendar className={`w-3.5 h-3.5 ${subTab === 'tracking' ? 'text-white' : 'text-slate-500'}`} />
            <span>Condition Tracking ({trackingCheckpoints.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'mails'}
            onClick={() => setSubTab('mails')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer ${
              subTab === 'mails'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-teal-50 hover:text-teal-950'
            }`}
          >
            <Mail className={`w-3.5 h-3.5 ${subTab === 'mails' ? 'text-white' : 'text-slate-500'}`} />
            <span>Daily Reminder Mails ({reminderMails.length})</span>
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-md text-xs text-teal-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
            <span>{statusBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-teal-700 hover:text-teal-950 font-medium cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. PRESCRIPTIONS UPLOAD & LOG */}
      {subTab === 'prescriptions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddPrescription}
            className="lg:col-span-5 p-4 bg-emerald-50/50 border border-emerald-200 rounded-lg space-y-3"
          >
            <div className="text-xs font-bold uppercase tracking-wide text-emerald-800">
              Add / Upload New Prescription
            </div>

            <div>
              <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                Medicine Name *
              </label>
              <input
                type="text"
                required
                value={rxMedicine}
                onChange={(e) => setRxMedicine(e.target.value)}
                placeholder="e.g., Metformin 500mg"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 hover:border-emerald-400 rounded-md focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Dosage
                </label>
                <input
                  type="text"
                  value={rxDosage}
                  onChange={(e) => setRxDosage(e.target.value)}
                  placeholder="1 Tablet / 10 units"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Duration
                </label>
                <input
                  type="text"
                  value={rxDuration}
                  onChange={(e) => setRxDuration(e.target.value)}
                  placeholder="30 days"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Form
                </label>
                <select
                  value={rxForm}
                  onChange={(e) => setRxForm(e.target.value as MedicationForm)}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="Tablet">Tablet</option>
                  <option value="Injection">Injection</option>
                  <option value="Inhaler">Inhaler</option>
                  <option value="Syrup">Syrup</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Meal Timing
                </label>
                <select
                  value={rxMeal}
                  onChange={(e) => setRxMeal(e.target.value as MealTiming)}
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="After Food">After Food</option>
                  <option value="Before Food">Before Food</option>
                  <option value="Anytime">Anytime</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Prescribed Date *
                </label>
                <input
                  type="date"
                  required
                  value={rxDate}
                  onChange={(e) => setRxDate(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Prescribed Time *
                </label>
                <input
                  type="text"
                  required
                  value={rxTime}
                  onChange={(e) => setRxTime(e.target.value)}
                  placeholder="10:30 AM"
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <div className="text-[11px] font-medium text-slate-700 mb-1">Time Slots</div>
              <div className="flex flex-wrap gap-3 text-xs">
                {SLOTS.map((slot) => (
                  <label key={slot} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rxSlots.includes(slot)}
                      onChange={() => toggleRxSlot(slot)}
                      className="accent-teal-700"
                    />
                    <span>{slot}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Clinician Instructions
              </label>
              <textarea
                rows={2}
                value={rxInstructions}
                onChange={(e) => setRxInstructions(e.target.value)}
                placeholder="e.g., Check fasting sugar weekly and take after breakfast."
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-indigo-900 mb-1.5">
                Upload Prescription Image or PDF (PNG, JPG, PDF · max 1.5 MB)
              </label>
              <label className="flex flex-col gap-2 px-3.5 py-3 bg-indigo-50/80 hover:bg-indigo-100 border-2 border-dashed border-indigo-400 hover:border-indigo-600 hover:shadow-sm rounded-lg text-xs text-indigo-950 transition-all duration-150 cursor-pointer">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-semibold truncate">
                    <Upload className="w-4 h-4 text-indigo-700 shrink-0" />
                    <span className="truncate">
                      {rxAttachment ? rxAttachment.fileName : 'Click to Upload Image / Prescription File'}
                    </span>
                  </span>
                  <span className="px-2.5 py-1 text-[11px] font-bold text-white bg-indigo-600 rounded-md shrink-0">
                    {rxAttachment ? 'Change File' : 'Upload Image'}
                  </span>
                </div>
                {rxAttachment && rxAttachment.mimeType.startsWith('image/') && (
                  <img
                    src={rxAttachment.dataUrl}
                    alt={rxAttachment.fileName}
                    className="h-20 w-auto max-w-full object-contain rounded border border-indigo-200 bg-white p-1"
                  />
                )}
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => handleFileSelect(e.target.files?.[0], setRxAttachment)}
                  className="hidden"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={syncToDailySchedule}
                onChange={(e) => setSyncToDailySchedule(e.target.checked)}
                className="accent-emerald-700"
              />
              <span>Also add to Daily Tablet Schedule &amp; Voice Reminders</span>
            </label>

            <button
              type="submit"
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 hover:shadow-sm rounded-md transition-all duration-150 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Prescription</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-semibold text-slate-900">
              Dated Prescription History ({prescriptions.length})
            </div>
            {prescriptions.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-500 text-center">
                No dated prescriptions added yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
                {prescriptions.map((rx) => (
                  <div key={rx.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-slate-950 text-sm">
                          {rx.medicineName} ·{' '}
                          <span className="font-normal text-slate-700">{rx.dosage}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-mono text-teal-800 font-medium">
                            <Calendar className="w-3 h-3" />
                            {rx.prescribedDate}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-teal-800 font-medium">
                            <Clock className="w-3 h-3" />
                            {rx.prescribedTime}
                          </span>
                          <span>·</span>
                          <span>
                            {rx.prescribedBy}
                            {rx.prescribedByRole ? ` (${rx.prescribedByRole})` : ''}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePrescription(rx.id)}
                        aria-label={`Delete ${rx.medicineName}`}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-slate-700">
                      <span className="font-medium">{rx.slots.join(' & ')}</span> · {rx.mealTiming}
                      {rx.durationDays ? ` · Duration: ${rx.durationDays}` : ''}
                    </div>
                    {rx.instructions && <p className="text-slate-600">{rx.instructions}</p>}

                    {rx.attachment && (
                      <div className="pt-1">
                        <a
                          href={rx.attachment.dataUrl}
                          download={rx.attachment.fileName}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-700 hover:text-teal-900 underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download {rx.attachment.fileName}</span>
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. HEALTH & LAB REPORTS UPLOAD */}
      {subTab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddLabReport}
            className="lg:col-span-5 p-4 bg-cyan-50/50 border border-cyan-200 rounded-lg space-y-3"
          >
            <div className="text-xs font-bold uppercase tracking-wide text-cyan-800">
              Upload Patient Health or Lab Report
            </div>

            <div>
              <label className="block text-[11px] font-bold text-cyan-950 mb-1">
                Report Title *
              </label>
              <input
                type="text"
                required
                value={repTitle}
                onChange={(e) => setRepTitle(e.target.value)}
                placeholder="e.g., Diabetes HbA1c & Fasting Glucose Report"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 hover:border-cyan-400 rounded-md focus:outline-none focus:border-cyan-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={repCategory}
                  onChange={(e) => setRepCategory(e.target.value as HealthLabReportCategory)}
                  className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {REPORT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={repStatus}
                  onChange={(e) => setRepStatus(e.target.value as HealthLabReportStatus)}
                  className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  {REPORT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Report Date *
                </label>
                <input
                  type="date"
                  required
                  value={repDate}
                  onChange={(e) => setRepDate(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Report Time *
                </label>
                <input
                  type="text"
                  required
                  value={repTime}
                  onChange={(e) => setRepTime(e.target.value)}
                  placeholder="09:00 AM"
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Key Test Values / Metrics
              </label>
              <input
                type="text"
                value={repMetrics}
                onChange={(e) => setRepMetrics(e.target.value)}
                placeholder="e.g., HbA1c: 8.1% · Fasting Sugar: 162 mg/dL"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Summary Findings *
              </label>
              <textarea
                rows={3}
                required
                value={repFindings}
                onChange={(e) => setRepFindings(e.target.value)}
                placeholder="Plain-language summary of lab/health findings for doctor and patient..."
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Doctor / Nurse Follow-Up Note
              </label>
              <input
                type="text"
                value={repNotes}
                onChange={(e) => setRepNotes(e.target.value)}
                placeholder="Optional advice for home care"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-cyan-900 mb-1.5">
                Upload Report Image or Document (PNG, JPG, PDF · max 1.5 MB)
              </label>
              <label className="flex flex-col gap-2 px-3.5 py-3 bg-cyan-50/90 hover:bg-cyan-100 border-2 border-dashed border-cyan-400 hover:border-cyan-600 hover:shadow-sm rounded-lg text-xs text-cyan-950 transition-all duration-150 cursor-pointer">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-semibold truncate">
                    <Upload className="w-4 h-4 text-cyan-700 shrink-0" />
                    <span className="truncate">
                      {repAttachment ? repAttachment.fileName : 'Click to Upload Lab Report Image / PDF'}
                    </span>
                  </span>
                  <span className="px-2.5 py-1 text-[11px] font-bold text-white bg-cyan-700 rounded-md shrink-0">
                    {repAttachment ? 'Change File' : 'Upload Image'}
                  </span>
                </div>
                {repAttachment && repAttachment.mimeType.startsWith('image/') && (
                  <img
                    src={repAttachment.dataUrl}
                    alt={repAttachment.fileName}
                    className="h-20 w-auto max-w-full object-contain rounded border border-cyan-200 bg-white p-1"
                  />
                )}
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => handleFileSelect(e.target.files?.[0], setRepAttachment)}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-800 hover:shadow-sm rounded-md transition-all duration-150 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Health Report</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-semibold text-slate-900">
              Uploaded Health & Lab Reports ({labReports.length})
            </div>
            {labReports.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-500 text-center">
                No reports uploaded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {labReports.map((rep) => {
                  const statusColor =
                    rep.status === 'Critical'
                      ? 'text-red-700'
                      : rep.status === 'Attention Needed'
                        ? 'text-amber-700'
                        : 'text-emerald-700';
                  return (
                    <div
                      key={rep.id}
                      className="p-4 border border-slate-200 rounded-lg bg-white space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-950 text-sm">{rep.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                            <span>{rep.category}</span>
                            <span>·</span>
                            <span className="font-mono">
                              {rep.reportDate} {rep.reportTime}
                            </span>
                            <span>·</span>
                            <span>Uploaded by {rep.uploadedBy}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`font-semibold ${statusColor}`}>{rep.status}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveReport(rep.id)}
                            aria-label={`Delete ${rep.title}`}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {rep.keyMetrics && (
                        <div className="p-2 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-800">
                          {rep.keyMetrics}
                        </div>
                      )}

                      <p className="text-slate-700 leading-relaxed">{rep.summaryFindings}</p>
                      {rep.notes && <div className="text-slate-500">Note: {rep.notes}</div>}

                      {rep.attachment && (
                        <div className="pt-1 space-y-2">
                          {rep.attachment.mimeType.startsWith('image/') && (
                            <img
                              src={rep.attachment.dataUrl}
                              alt={rep.title}
                              className="max-h-40 rounded border border-slate-200 object-contain"
                            />
                          )}
                          <div>
                            <a
                              href={rep.attachment.dataUrl}
                              download={rep.attachment.fileName}
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-700 hover:text-teal-900 underline"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download {rep.attachment.fileName}</span>
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. CONDITION TRACKING CHECKPOINTS */}
      {subTab === 'tracking' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveTrackingCheckpoint}
            className="lg:col-span-5 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3"
          >
            <div className="text-xs font-semibold text-slate-900">
              Update Patient Recovery Milestone
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Tracking Stage *
              </label>
              <select
                value={trkStage}
                onChange={(e) =>
                  setTrkStage(e.target.value as PatientTrackingCheckpoint['stage'])
                }
                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                {TRACKING_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Visit / Check Date
                </label>
                <input
                  type="date"
                  value={trkDate}
                  onChange={(e) => setTrkDate(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Milestone Status
                </label>
                <select
                  value={trkStatus}
                  onChange={(e) =>
                    setTrkStatus(e.target.value as PatientTrackingCheckpoint['status'])
                  }
                  className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="Completed">Completed</option>
                  <option value="Scheduled">Scheduled</option>
                  <option value="Needs Attention">Needs Attention</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Blood Pressure
                </label>
                <input
                  type="text"
                  value={trkBp}
                  onChange={(e) => setTrkBp(e.target.value)}
                  placeholder="124/80 mmHg"
                  className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Key Metric / Lab
                </label>
                <input
                  type="text"
                  value={trkMetric}
                  onChange={(e) => setTrkMetric(e.target.value)}
                  placeholder="Temp 98.4°F / Sugar 138"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Progress Summary *
              </label>
              <textarea
                rows={3}
                required
                value={trkSummary}
                onChange={(e) => setTrkSummary(e.target.value)}
                placeholder="Describe patient recovery after 1st or 2nd appointment..."
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Tracking Milestone</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-semibold text-slate-900">
              Patient Condition Tracking Timeline ({trackingCheckpoints.length})
            </div>
            <div className="space-y-2.5">
              {trackingCheckpoints.map((cp) => (
                <div
                  key={cp.id}
                  className="p-4 border border-slate-200 rounded-lg bg-white space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-950">{cp.stage}</span>
                    <span
                      className={`font-semibold ${
                        cp.status === 'Completed'
                          ? 'text-emerald-700'
                          : cp.status === 'Needs Attention'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {cp.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {cp.date} · {cp.clinicianName}
                    {cp.bloodPressure ? ` · BP: ${cp.bloodPressure}` : ''}
                    {cp.keyMetric ? ` · ${cp.keyMetric}` : ''}
                  </div>
                  <p className="text-slate-700 leading-relaxed">{cp.conditionSummary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. DAILY REMINDER MAILS */}
      {subTab === 'mails' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSendReminderMail}
            className="lg:col-span-5 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-900">
                Compose Daily Reminder Mail
              </span>
              <button
                type="button"
                onClick={handleAutoDraftMail}
                className="text-[11px] font-medium text-teal-700 hover:text-teal-900 underline cursor-pointer"
              >
                Auto-Draft from Chart
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Patient Email
                </label>
                <input
                  type="email"
                  value={mailEmail}
                  onChange={(e) => setMailEmail(e.target.value)}
                  placeholder="patient@email.com"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Schedule Frequency
                </label>
                <select
                  value={mailSchedule}
                  onChange={(e) => setMailSchedule(e.target.value)}
                  className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="Daily at 08:00 AM">Daily at 08:00 AM</option>
                  <option value="Daily Morning & Night">Daily Morning & Night</option>
                  <option value="Weekly Clinic Check-In">Weekly Clinic Check-In</option>
                  <option value="One-Time Discharge Mail">One-Time Discharge Mail</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Language
              </label>
              <select
                value={mailLanguage}
                onChange={(e) => setMailLanguage(e.target.value as SupportedLanguage)}
                className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Subject *
              </label>
              <input
                type="text"
                required
                value={mailSubject}
                onChange={(e) => setMailSubject(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Daily Reminder Mail Content *
              </label>
              <textarea
                rows={5}
                required
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Save & Schedule Reminder Mail</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="text-xs font-semibold text-slate-900">
              Sent & Scheduled Reminder Mails ({reminderMails.length})
            </div>
            {reminderMails.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-500 text-center">
                No reminder mails sent yet.
              </div>
            ) : (
              <div className="space-y-3">
                {reminderMails.map((mail) => (
                  <div
                    key={mail.id}
                    className="p-4 border border-slate-200 rounded-lg bg-white space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-950">{mail.subject}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                          <span className="font-mono">
                            {mail.sentDate} {mail.sentTime}
                          </span>
                          <span>·</span>
                          <span>{mail.scheduleLabel}</span>
                          <span>·</span>
                          <span>By {mail.sentBy}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-teal-800 whitespace-nowrap">
                        {mail.status}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500">
                      To: {mail.recipientEmail ? `${mail.recipientEmail} · ` : ''}
                      <span className="font-mono">{mail.recipientPhone || patient.phone}</span> ({mail.language})
                    </div>

                    <p className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-700 whitespace-pre-line leading-relaxed">
                      {mail.messageBody}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
