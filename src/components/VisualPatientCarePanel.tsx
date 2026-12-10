import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Loader2,
  Moon,
  PhoneCall,
  Pill,
  Plus,
  Send,
  Sun,
  Sunrise,
  Sunset,
  Trash2,
  TrendingDown,
  TrendingUp,
  Utensils,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { parseApiResponse } from '../lib/http.ts';
import {
  sanitizeIndianPhoneInput,
  validateIndianPhoneNumber,
} from '../lib/phoneValidation.ts';
import type {
  DailyMedicationItem,
  Department,
  MealTiming,
  MedicationForm,
  MedicationSlot,
  PatientRecord,
  SupportedLanguage,
} from '../types/clinical.ts';

interface VisualSectionProps {
  patient: PatientRecord;
  authToken: string;
  onSessionExpired: () => void;
  onUpdatePatient: (updated: PatientRecord) => void;
}

const LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Spanish',
];

const DEPARTMENTS: Department[] = [
  'Endocrinology',
  'Cardiology',
  'Internal Medicine',
  'Pulmonology',
  'Nephrology',
  'Orthopedics',
];

const TIME_SLOTS = [
  '09:00 AM – 09:30 AM',
  '10:00 AM – 10:30 AM',
  '11:30 AM – 12:00 PM',
  '02:00 PM – 02:30 PM',
  '03:30 PM – 04:00 PM',
  '05:00 PM – 05:30 PM',
];

interface CachedVoiceEntry {
  audioBase64: string;
  mimeType: string;
  voiceScript: string;
  smsText: string;
}

function base64ToAudioUrl(base64Data: string, mimeType: string): string {
  const binaryString = window.atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

const SLOT_META: Array<{
  slot: MedicationSlot;
  timeLabel: string;
  cue: string;
  Icon: typeof Sunrise;
}> = [
  { slot: 'Morning', timeLabel: '8:00 AM', cue: 'Breakfast', Icon: Sunrise },
  { slot: 'Afternoon', timeLabel: '1:30 PM', cue: 'Lunch', Icon: Sun },
  { slot: 'Evening', timeLabel: '7:30 PM', cue: 'Dinner', Icon: Sunset },
  { slot: 'Night', timeLabel: '9:30 PM', cue: 'Bedtime', Icon: Moon },
];

function MedicineVisualIcon({
  form,
  color,
  count,
}: {
  form: MedicationForm;
  color: string;
  count: number;
}) {
  const iconsToRender = Math.min(Math.max(count, 1), 3);

  if (form === 'Injection') {
    return (
      <svg width="32" height="16" viewBox="0 0 34 18" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="6" y="5" width="18" height="8" rx="2" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.5" />
        <line x1="2" y1="9" x2="6" y2="9" stroke={color} strokeWidth="1.8" />
        <line x1="24" y1="9" x2="32" y2="9" stroke={color} strokeWidth="1.5" />
      </svg>
    );
  }

  if (form === 'Inhaler') {
    return (
      <svg width="22" height="18" viewBox="0 0 26 22" fill="none" aria-hidden="true" className="shrink-0">
        <path
          d="M9 3H16V13L21 15V19H9V3Z"
          fill={color}
          fillOpacity="0.18"
          stroke={color}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="10.5" y="1" width="4" height="2" fill={color} />
      </svg>
    );
  }

  return (
    <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
      {Array.from({ length: iconsToRender }).map((_, i) => (
        <svg key={i} width="22" height="12" viewBox="0 0 22 12" fill="none">
          <rect x="1" y="1" width="20" height="10" rx="5" fill="#FFFFFF" stroke={color} strokeWidth="1.5" />
          <path d="M1 6C1 3.23858 3.23858 1 6 1H11V11H6C3.23858 11 1 8.76142 1 6Z" fill={color} />
        </svg>
      ))}
    </div>
  );
}

/* 1. VISUAL HEALTH OVERVIEW SECTION */
export function PatientHealthOverviewSection({
  patient,
  onEditPatient,
}: {
  patient: PatientRecord;
  onEditPatient?: () => void;
}) {
  const verdict =
    patient.riskTier === 'High'
      ? {
          title: 'High Attention Needed',
          color: '#DC2626',
          textClass: 'text-red-700',
          summary:
            'High likelihood of returning within 30 days. Book a 48-hour clinic follow-up and activate daily tablet reminders.',
        }
      : patient.riskTier === 'Moderate'
        ? {
            title: 'Needs Monitoring',
            color: '#D97706',
            textClass: 'text-amber-700',
            summary:
              'Moderate return risk. Schedule a 7-day department visit and keep daily medicine reminders active.',
          }
        : {
            title: 'Stable Recovery',
            color: '#16A34A',
            textClass: 'text-emerald-700',
            summary:
              'Low return risk. Routine 14-day follow-up and simple home instructions are sufficient.',
          };

  const riskIncreasingDrivers = patient.drivers.filter((d) => d.direction === 'increases');
  const riskLoweringDrivers = patient.drivers.filter((d) => d.direction === 'decreases');
  const maxAbsPoints = Math.max(
    ...patient.drivers.map((d) => Math.abs(d.riskPoints)),
    10
  );

  const plainEnglishSummary = (() => {
    const topIncreases = riskIncreasingDrivers
      .slice(0, 4)
      .map((d) => `${d.label} (${d.observedValue})`);
    const topProtections = riskLoweringDrivers
      .slice(0, 3)
      .map((d) => `${d.label} (${d.observedValue})`);

    if (patient.riskTier === 'High') {
      const reasonsText =
        topIncreases.length > 0
          ? topIncreases.join(', ')
          : `${patient.healthSeverity} condition and ${patient.timeInHospital}-day stay`;
      return `${patient.name} is in the High-Risk Zone (${patient.riskScore}%) mainly because of: ${reasonsText}. These combined clinical factors raise the chance of unplanned hospital return within 30 days without close follow-up.`;
    }

    if (patient.riskTier === 'Moderate') {
      const incText = topIncreases.length > 0 ? `remaining watch factors (${topIncreases.join(', ')})` : 'post-discharge monitoring needs';
      const decText =
        topProtections.length > 0
          ? ` offset by stabilizing factors (${topProtections.join(', ')})`
          : '';
      return `${patient.name} is in the Moderate-Risk Zone (${patient.riskScore}%) due to ${incText}${decText}. Scheduled check-ups and consistent daily tablets help keep recovery on track.`;
    }

    const lowReasons =
      topProtections.length > 0
        ? topProtections.join(', ')
        : `${patient.healthSeverity} clinical condition`;
    return `${patient.name} is in the Low-Risk Zone (${patient.riskScore}%) supported by ${lowReasons}. Standard home care instructions and routine follow-up are recommended.`;
  })();

  const meters = [
    {
      label: 'Health Condition Severity',
      value: patient.healthSeverity,
      note:
        patient.healthSeverity === 'Critical'
          ? 'Needs urgent 48-hour doctor check'
          : patient.healthSeverity === 'Needs Monitoring'
            ? 'Watch symptoms closely for 7 days'
            : 'Stable for home recovery',
      pct:
        patient.healthSeverity === 'Critical'
          ? 92
          : patient.healthSeverity === 'Needs Monitoring'
            ? 56
            : 24,
      bar:
        patient.healthSeverity === 'Critical'
          ? 'bg-red-600'
          : patient.healthSeverity === 'Needs Monitoring'
            ? 'bg-amber-500'
            : 'bg-emerald-600',
    },
    {
      label: 'Length of Hospital Stay',
      value: `${patient.timeInHospital} ${patient.timeInHospital === 1 ? 'Day' : 'Days'}`,
      note:
        patient.timeInHospital >= 6
          ? 'Longer stay — extra rest and family support needed'
          : 'Standard inpatient recovery period',
      pct: Math.min(100, Math.max(18, Math.round((patient.timeInHospital / 10) * 100))),
      bar:
        patient.timeInHospital >= 6
          ? 'bg-red-600'
          : patient.timeInHospital >= 4
            ? 'bg-amber-500'
            : 'bg-emerald-600',
    },
    {
      label: 'Past Hospital Visits (Last Year)',
      value: `${patient.numberInpatient} ${patient.numberInpatient === 1 ? 'Visit' : 'Visits'}`,
      note:
        patient.numberInpatient >= 2
          ? 'Multiple recent admissions — strong risk factor'
          : patient.numberInpatient === 1
            ? 'One previous admission in the past year'
            : 'No recent hospital admissions',
      pct: Math.min(100, Math.max(15, patient.numberInpatient * 28)),
      bar:
        patient.numberInpatient >= 2
          ? 'bg-red-600'
          : patient.numberInpatient === 1
            ? 'bg-amber-500'
            : 'bg-emerald-600',
    },
    {
      label: 'Daily Medicines',
      value: `${patient.dailyMedications.length} Daily`,
      note:
        patient.dailyMedications.length >= 4
          ? 'Several tablets daily — voice & picture alerts recommended'
          : 'Tracked on visual Sun/Moon tablet schedule',
      pct: Math.min(100, Math.max(16, patient.dailyMedications.length * 20)),
      bar: patient.dailyMedications.length >= 4 ? 'bg-amber-500' : 'bg-teal-600',
    },
  ];

  const radius = 74;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference * (1 - patient.riskScore / 100);

  return (
    <div className="space-y-6">
      {/* 1. Risk Arc Gauge + Plain-English Explanation */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              Why {patient.name} Is in the {patient.riskTier}-Risk Zone
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Clear clinical summary of readmission risk and recovery progress
              {patient.lastEditedAt && (
                <>
                  {' '}
                  · Updated <span className="font-mono">{patient.lastEditedAt}</span>
                  {patient.lastEditedBy ? ` by ${patient.lastEditedBy}` : ''}
                </>
              )}
            </p>
          </div>

          {onEditPatient && (
            <button
              type="button"
              onClick={onEditPatient}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Recovery & Risk Level</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Risk Arc Gauge */}
          <div className="lg:col-span-4 flex flex-col items-center text-center border-b lg:border-b-0 lg:border-r border-slate-200 pb-6 lg:pb-0 lg:pr-8">
            <svg width="196" height="118" viewBox="0 0 196 118" aria-label={`Return risk ${patient.riskScore}%`}>
              <path
                d="M 24 98 A 74 74 0 0 1 172 98"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="14"
                strokeLinecap="round"
              />
              <path
                d="M 24 98 A 74 74 0 0 1 172 98"
                fill="none"
                stroke={verdict.color}
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
              />
              <text
                x="98"
                y="80"
                textAnchor="middle"
                className="font-mono font-semibold fill-slate-950"
                style={{ fontSize: '30px' }}
              >
                {patient.riskScore}%
              </text>
              <text
                x="98"
                y="101"
                textAnchor="middle"
                className="fill-slate-500"
                style={{ fontSize: '11px' }}
              >
                30-Day Return Risk
              </text>
            </svg>

            <div className={`mt-2 text-sm font-semibold ${verdict.textClass}`}>
              {verdict.title}
            </div>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed max-w-xs">
              {verdict.summary}
            </p>
          </div>

          {/* Plain-English Narrative + 4 Visual Meters */}
          <div className="lg:col-span-8 space-y-5">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs font-semibold text-slate-900 mb-1">
                Plain-Language Reason Summary
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{plainEnglishSummary}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {meters.map((m) => (
                <div key={m.label} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">{m.label}</span>
                    <span className="text-xs font-mono font-semibold tabular-nums text-slate-950">
                      {m.value}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${m.bar}`} style={{ width: `${m.pct}%` }} />
                  </div>
                  <p className="text-xs text-slate-600">{m.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Factor-by-Factor Risk Drivers Breakdown */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-950">
              Detailed Clinical Risk Factors ({patient.drivers.length})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              How each health measurement, hospital stay detail, and medication response contributes to {patient.name}&apos;s {patient.riskScore}% score
            </p>
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
            {riskIncreasingDrivers.length} raising risk · {riskLoweringDrivers.length} lowering risk
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {patient.drivers.map((driver, idx) => {
            const isIncrease = driver.direction === 'increases';
            const barWidthPct = Math.min(
              100,
              Math.max(12, Math.round((Math.abs(driver.riskPoints) / maxAbsPoints) * 100))
            );
            const sign = driver.riskPoints > 0 ? '+' : '';

            return (
              <div
                key={`${driver.feature}-${idx}`}
                className="px-6 py-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
              >
                <div className="md:col-span-4">
                  <div className="text-sm font-semibold text-slate-900">{driver.label}</div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    Recorded value:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {driver.observedValue}
                    </span>
                  </div>
                </div>

                <div className="md:col-span-3 space-y-1.5">
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                      isIncrease ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {isIncrease ? (
                      <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>
                      {isIncrease ? 'Raises Risk' : 'Lowers Risk'} ({sign}
                      {driver.riskPoints} pts)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isIncrease ? 'bg-red-600' : 'bg-emerald-600'
                      }`}
                      style={{ width: `${barWidthPct}%` }}
                    />
                  </div>
                </div>

                <div className="md:col-span-5 text-xs text-slate-700 leading-relaxed">
                  {driver.clinicalRationale}
                </div>
              </div>
            );
          })}
        </div>

        {onEditPatient && (
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              After medication and recovery, hospital staff can update vitals, mark recovery status, or move this patient to Moderate or Low risk.
            </span>
            <button
              type="button"
              onClick={onEditPatient}
              className="font-semibold text-teal-800 hover:text-teal-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Update Patient Condition
            </button>
          </div>
        )}
      </section>

      {/* 3. Complete Patient Clinical Profile & Active Medications */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
          <ClipboardList className="w-4 h-4 text-teal-700 shrink-0" />
          <h3 className="text-sm font-semibold text-slate-950">
            Complete Patient Chart & Prescribed Medications
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <dl className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Full Name</dt>
              <dd className="font-medium text-slate-900">{patient.name}</dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Age & Weight</dt>
              <dd className="font-mono tabular-nums text-slate-900">
                {patient.age} yrs · {patient.weightKg != null ? `${patient.weightKg} kg` : 'Weight not recorded'}
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Blood Pressure</dt>
              <dd className="font-mono tabular-nums text-slate-900">
                {patient.bloodPressure || 'Not recorded'}
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Mobile Number</dt>
              <dd className="font-mono text-slate-900">{patient.phone}</dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Preferred Language</dt>
              <dd className="font-medium text-slate-900">{patient.preferredLanguage}</dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Planned Discharge Date</dt>
              <dd className="font-mono tabular-nums text-slate-900">{patient.plannedDischargeDate}</dd>
            </div>
          </dl>

          <dl className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Department</dt>
              <dd className="font-medium text-slate-900">{patient.department}</dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Primary Problem</dt>
              <dd className="font-semibold text-slate-900 text-right">{patient.primaryDiagnosis}</dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Health Condition</dt>
              <dd className="font-semibold text-slate-900">{patient.healthSeverity}</dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Medication Response</dt>
              <dd className="font-semibold text-teal-800">
                {patient.medicationResponse || 'Baseline'}
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Hospital Stay & Visits</dt>
              <dd className="font-mono tabular-nums text-slate-900">
                {patient.timeInHospital} {patient.timeInHospital === 1 ? 'day' : 'days'} ·{' '}
                {patient.numberInpatient} past {patient.numberInpatient === 1 ? 'visit' : 'visits'}
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Follow-Up Doctor</dt>
              <dd className="text-slate-900 text-right">
                {patient.appointment.doctorName} ·{' '}
                <span className="font-mono tabular-nums">{patient.appointment.date}</span>
              </dd>
            </div>
            <div className="py-2.5 flex items-baseline justify-between gap-4">
              <dt className="text-slate-500">Care Plan Status</dt>
              <dd className="font-medium text-slate-900">
                {patient.reviewStatus}
                {patient.reviewedBy ? ` · ${patient.reviewedBy}` : ''}
              </dd>
            </div>
          </dl>
        </div>

        {/* Clinician Notes */}
        <div className="pt-2 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-900 mb-1">
            Doctor & Care Team Notes
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            {patient.clinicianNotes.trim() || 'No recovery or discharge notes recorded yet.'}
          </p>
        </div>

        {/* Prescribed Medicines */}
        <div className="pt-2 border-t border-slate-200 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Pill className="w-3.5 h-3.5 text-teal-700" />
            <span>Prescribed Daily Medicines ({patient.dailyMedications.length})</span>
          </div>

          {patient.dailyMedications.length === 0 ? (
            <p className="text-xs text-slate-500">No daily medications listed.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {patient.dailyMedications.map((med) => (
                <div
                  key={med.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MedicineVisualIcon
                      form={med.form}
                      color={med.pillColor}
                      count={med.unitsPerDose}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">
                        {med.name}{' '}
                        <span className="font-normal text-slate-500">({med.doseLabel})</span>
                      </div>
                      <div className="text-slate-500">
                        {med.simplePurpose} · {med.mealTiming}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-slate-700 sm:text-right shrink-0">
                    {med.slots.join(', ')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

/* 2. DEPARTMENT APPOINTMENT BOOKING & PHONE ALERT SECTION */
export function DepartmentAppointmentSection({
  patient,
  authToken,
  onSessionExpired,
  onUpdatePatient,
}: VisualSectionProps) {
  const appt = patient.appointment;
  const remConfig = patient.reminderConfig;

  const [apptDept, setApptDept] = useState<Department>(appt.department);
  const [apptDoctor, setApptDoctor] = useState(appt.doctorName);
  const [apptDate, setApptDate] = useState(appt.date);
  const [apptTime, setApptTime] = useState(appt.timeSlot);
  const [apptVisitType, setApptVisitType] = useState(appt.visitType);
  const [patientPhone, setPatientPhone] = useState(remConfig.phone || patient.phone);
  const [alertLanguage, setAlertLanguage] = useState<SupportedLanguage>(
    remConfig.language || patient.preferredLanguage
  );

  const [loading, setLoading] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [localizedPreview, setLocalizedPreview] = useState<{
    key: string;
    smsText: string;
    voiceScript: string;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioCacheRef = useRef<Record<string, CachedVoiceEntry>>({});

  const phoneValidation = validateIndianPhoneNumber(patientPhone);

  const currentSignature = [
    alertLanguage,
    apptDept,
    apptDoctor.trim() || appt.doctorName,
    apptDate,
    apptTime,
    apptVisitType,
    appt.clinicRoom,
    patient.name,
  ].join('|');

  const matchesSavedAppointment =
    appt.status === 'Booked & Sent' &&
    alertLanguage === remConfig.language &&
    apptDept === appt.department &&
    (apptDoctor.trim() || appt.doctorName) === appt.doctorName &&
    apptDate === appt.date &&
    apptTime === appt.timeSlot &&
    apptVisitType === appt.visitType;

  function stopAudio() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setSpeaking(false);
  }

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  async function playCachedAudio(entry: CachedVoiceEntry) {
    stopAudio();
    const url = base64ToAudioUrl(entry.audioBase64, entry.mimeType);
    audioUrlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => {
      stopAudio();
    };
    audio.onerror = () => {
      stopAudio();
      setError('Unable to play generated audio in this browser.');
    };
    setSpeaking(true);
    await audio.play();
  }

  async function toggleVoice() {
    if (speaking) {
      stopAudio();
      return;
    }
    if (voiceLoading) return;

    setError(null);
    const cached = audioCacheRef.current[currentSignature];
    if (cached) {
      setLocalizedPreview({
        key: currentSignature,
        smsText: cached.smsText,
        voiceScript: cached.voiceScript,
      });
      try {
        await playCachedAudio(cached);
      } catch (err) {
        stopAudio();
        setError(err instanceof Error ? err.message : 'Unable to play patient voice.');
      }
      return;
    }

    setVoiceLoading(true);
    try {
      const response = await fetch('/api/ai/speak', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          type: 'appointment',
          patientName: patient.name,
          language: alertLanguage,
          appointment: {
            department: apptDept,
            doctorName: apptDoctor.trim() || appt.doctorName,
            date: apptDate,
            timeSlot: apptTime,
            clinicRoom: appt.clinicRoom,
            visitType: apptVisitType,
            urgency: appt.urgency,
          },
          existingVoiceScript: matchesSavedAppointment ? appt.voiceScript : undefined,
          existingSmsText: matchesSavedAppointment ? appt.smsMessage : undefined,
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{
        audioBase64?: string;
        mimeType?: string;
        voiceScript?: string;
        smsText?: string;
      }>(response);
      if (!parsed.ok || !parsed.data?.audioBase64) {
        throw new Error(parsed.errorMessage || `Unable to generate ${alertLanguage} voice.`);
      }

      const entry: CachedVoiceEntry = {
        audioBase64: parsed.data.audioBase64,
        mimeType: parsed.data.mimeType || 'audio/wav',
        voiceScript: parsed.data.voiceScript || '',
        smsText: parsed.data.smsText || '',
      };
      audioCacheRef.current[currentSignature] = entry;
      if (entry.smsText || entry.voiceScript) {
        setLocalizedPreview({
          key: currentSignature,
          smsText: entry.smsText,
          voiceScript: entry.voiceScript,
        });
      }
      await playCachedAudio(entry);
    } catch (err) {
      stopAudio();
      setError(
        err instanceof Error ? err.message : `Unable to play ${alertLanguage} voice.`
      );
    } finally {
      setVoiceLoading(false);
    }
  }

  async function handleBookAndSend() {
    if (!phoneValidation.valid) {
      setError(
        phoneValidation.error ||
          'Phone number must start with +91 followed by exactly 10 digits.'
      );
      return;
    }

    setLoading(true);
    setError(null);
    const updatedAppt = {
      ...appt,
      department: apptDept,
      doctorName: apptDoctor.trim() || appt.doctorName,
      date: apptDate,
      timeSlot: apptTime,
      visitType: apptVisitType,
    };

    try {
      const response = await fetch('/api/ai/patient-alerts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          type: 'appointment',
          patientName: patient.name,
          language: alertLanguage,
          appointment: updatedAppt,
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{ smsText?: string; voiceScript?: string }>(
        response
      );
      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.errorMessage || 'Unable to generate appointment alert.');
      }

      const bookedAt = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      onUpdatePatient({
        ...patient,
        phone: patientPhone,
        appointment: {
          ...updatedAppt,
          status: 'Booked & Sent',
          bookedAt,
          sentToPhone: patientPhone,
          smsMessage: parsed.data.smsText,
          voiceScript: parsed.data.voiceScript,
        },
        reminderConfig: {
          ...remConfig,
          phone: patientPhone,
          language: alertLanguage,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send appointment alert.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6">
      <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Hospital Department Follow-Up Booking
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Suggested urgency: <span className="font-medium text-slate-800">{appt.urgency}</span>
          </p>
        </div>

        <div className="text-xs font-medium">
          {appt.status === 'Booked & Sent' ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <span>Booked & Sent at {appt.bookedAt}</span>
            </span>
          ) : (
            <span className="text-amber-700">Pending Booking</span>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Department
              </label>
              <select
                value={apptDept}
                onChange={(e) => setApptDept(e.target.value as Department)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Doctor
              </label>
              <input
                type="text"
                value={apptDoctor}
                onChange={(e) => setApptDoctor(e.target.value)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Date
              </label>
              <input
                type="date"
                value={apptDate}
                onChange={(e) => setApptDate(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Time Slot
              </label>
              <select
                value={apptTime}
                onChange={(e) => setApptTime(e.target.value)}
                className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor={`appt-patient-phone-${patient.id}`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Patient Phone Number
              </label>
              <input
                id={`appt-patient-phone-${patient.id}`}
                type="tel"
                inputMode="numeric"
                maxLength={13}
                value={patientPhone}
                onChange={(e) => {
                  setPatientPhone(sanitizeIndianPhoneInput(e.target.value));
                  if (error) setError(null);
                }}
                aria-invalid={!phoneValidation.valid}
                aria-describedby={`appt-patient-phone-feedback-${patient.id}`}
                placeholder="+919848012345"
                className={`w-full h-9 px-3 text-sm font-mono bg-white border rounded-md focus:outline-none ${
                  !phoneValidation.valid
                    ? 'border-red-500 focus:border-red-600'
                    : 'border-slate-300 focus:border-teal-600'
                }`}
              />
              <div id={`appt-patient-phone-feedback-${patient.id}`} className="mt-1">
                {!phoneValidation.valid ? (
                  <p role="alert" className="text-xs text-red-700 font-medium">
                    {phoneValidation.error}
                  </p>
                ) : (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    Valid +91 number (10 digits)
                  </p>
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Language
              </label>
              <select
                value={alertLanguage}
                onChange={(e) => setAlertLanguage(e.target.value as SupportedLanguage)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3 text-xs text-slate-600">
              {(['In-Person Clinic', 'Telehealth Video', 'Home Nurse Visit'] as const).map(
                (vt) => (
                  <label key={vt} className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name={`visitType-${patient.id}`}
                      checked={apptVisitType === vt}
                      onChange={() => setApptVisitType(vt)}
                      className="accent-teal-700 cursor-pointer"
                    />
                    <span>{vt}</span>
                  </label>
                )
              )}
            </div>

            <button
              type="button"
              disabled={loading || !phoneValidation.valid}
              onClick={handleBookAndSend}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CalendarCheck className="w-3.5 h-3.5" />
              )}
              <span>
                {appt.status === 'Booked & Sent'
                  ? 'Update & Resend to Phone'
                  : 'Book & Send to Patient Phone'}
              </span>
            </button>
          </div>
        </div>

        <div className="xl:col-span-5 bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                SMS & Voice Alert Preview
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                {patientPhone} · {alertLanguage}
              </div>
            </div>
            <button
              type="button"
              disabled={voiceLoading}
              onClick={toggleVoice}
              className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {voiceLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Preparing...</span>
                </>
              ) : speaking ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Play Voice</span>
                </>
              )}
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-3.5 text-xs text-slate-800 leading-relaxed space-y-2">
            {localizedPreview?.key === currentSignature && localizedPreview.smsText ? (
              <p>{localizedPreview.smsText}</p>
            ) : matchesSavedAppointment && appt.smsMessage ? (
              <p>{appt.smsMessage}</p>
            ) : (
              <p>
                <strong>HexaCare ({apptDept}):</strong> Hello {patient.name}, your appointment
                with {apptDoctor} is set for <span className="font-mono">{apptDate}</span> at{' '}
                <span className="font-mono">{apptTime}</span> ({appt.clinicRoom}).
              </p>
            )}
            <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
              <span>{appt.clinicRoom}</span>
              <span>{appt.status === 'Booked & Sent' ? `Sent ${appt.bookedAt}` : 'Draft'}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 3. LOW-LITERACY DAILY TABLET & VOICE REMINDER SECTION */
export function DailyTabletRemindersSection({
  patient,
  authToken,
  onSessionExpired,
  onUpdatePatient,
}: VisualSectionProps) {
  const remConfig = patient.reminderConfig;
  const [alertLanguage, setAlertLanguage] = useState<SupportedLanguage>(
    remConfig.language || patient.preferredLanguage
  );
  const [loading, setLoading] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [localizedDailyPreview, setLocalizedDailyPreview] = useState<{
    key: string;
    smsText: string;
    voiceScript: string;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioCacheRef = useRef<Record<string, CachedVoiceEntry>>({});

  const [showAddMed, setShowAddMed] = useState(false);
  const [newMedName, setNewMedName] = useState('');
  const [newMedForm, setNewMedForm] = useState<MedicationForm>('Tablet');
  const [newMedMeal, setNewMedMeal] = useState<MealTiming>('After Food');
  const [newMedSlots, setNewMedSlots] = useState<MedicationSlot[]>(['Morning', 'Night']);

  const dailySignature = [
    alertLanguage,
    patient.name,
    JSON.stringify(
      patient.dailyMedications.map((m) => [
        m.id,
        m.name,
        m.doseLabel,
        m.mealTiming,
        m.slots,
      ])
    ),
  ].join('|');

  const matchesSavedDaily =
    Boolean(remConfig.lastDispatchedAt) && alertLanguage === remConfig.language;

  const defaultVoiceDailyText = `Hello ${patient.name}. Here is your daily medicine reminder. ${SLOT_META.map(
    ({ slot, timeLabel }) => {
      const items = patient.dailyMedications.filter((m) => m.slots.includes(slot));
      if (!items.length) return '';
      return `In the ${slot} at ${timeLabel}, take ${items
        .map((m) => `${m.doseLabel} of ${m.name} ${m.mealTiming.toLowerCase()}`)
        .join(' and ')}.`;
    }
  )
    .filter(Boolean)
    .join(' ')}`;

  function stopAudio() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setSpeaking(false);
  }

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  async function playCachedAudio(entry: CachedVoiceEntry) {
    stopAudio();
    const url = base64ToAudioUrl(entry.audioBase64, entry.mimeType);
    audioUrlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => {
      stopAudio();
    };
    audio.onerror = () => {
      stopAudio();
      setError('Unable to play generated audio in this browser.');
    };
    setSpeaking(true);
    await audio.play();
  }

  async function toggleVoice() {
    if (speaking) {
      stopAudio();
      return;
    }
    if (voiceLoading) return;

    setError(null);
    const cached = audioCacheRef.current[dailySignature];
    if (cached) {
      setLocalizedDailyPreview({
        key: dailySignature,
        smsText: cached.smsText,
        voiceScript: cached.voiceScript,
      });
      try {
        await playCachedAudio(cached);
      } catch (err) {
        stopAudio();
        setError(err instanceof Error ? err.message : 'Unable to play tablet voice reminder.');
      }
      return;
    }

    setVoiceLoading(true);
    try {
      const response = await fetch('/api/ai/speak', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          type: 'daily_meds',
          patientName: patient.name,
          language: alertLanguage,
          dailyMedications: patient.dailyMedications,
          existingVoiceScript: matchesSavedDaily ? remConfig.dailyVoiceScript : undefined,
          existingSmsText: matchesSavedDaily ? remConfig.dailySmsPreview : undefined,
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{
        audioBase64?: string;
        mimeType?: string;
        voiceScript?: string;
        smsText?: string;
      }>(response);
      if (!parsed.ok || !parsed.data?.audioBase64) {
        throw new Error(parsed.errorMessage || `Unable to generate ${alertLanguage} voice.`);
      }

      const entry: CachedVoiceEntry = {
        audioBase64: parsed.data.audioBase64,
        mimeType: parsed.data.mimeType || 'audio/wav',
        voiceScript: parsed.data.voiceScript || '',
        smsText: parsed.data.smsText || '',
      };
      audioCacheRef.current[dailySignature] = entry;
      if (entry.smsText || entry.voiceScript) {
        setLocalizedDailyPreview({
          key: dailySignature,
          smsText: entry.smsText,
          voiceScript: entry.voiceScript,
        });
      }
      await playCachedAudio(entry);
    } catch (err) {
      stopAudio();
      setError(
        err instanceof Error ? err.message : `Unable to play ${alertLanguage} voice.`
      );
    } finally {
      setVoiceLoading(false);
    }
  }

  async function handleSendDailyReminders() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/ai/patient-alerts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          type: 'daily_meds',
          patientName: patient.name,
          language: alertLanguage,
          dailyMedications: patient.dailyMedications,
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{ smsText?: string; voiceScript?: string }>(
        response
      );
      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.errorMessage || 'Unable to generate daily reminder.');
      }

      const sentAt = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      onUpdatePatient({
        ...patient,
        reminderConfig: {
          ...remConfig,
          enabled: true,
          language: alertLanguage,
          lastDispatchedAt: sentAt,
          dailySmsPreview: parsed.data.smsText,
          dailyVoiceScript: parsed.data.voiceScript,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send daily reminders.');
    } finally {
      setLoading(false);
    }
  }

  function toggleChannel(channel: 'sms' | 'whatsapp' | 'voiceCall') {
    onUpdatePatient({
      ...patient,
      reminderConfig: {
        ...remConfig,
        channels: {
          ...remConfig.channels,
          [channel]: !remConfig.channels[channel],
        },
      },
    });
  }

  function toggleNewMedSlot(slot: MedicationSlot) {
    setNewMedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  }

  function handleAddVisualMedication() {
    if (!newMedName.trim() || newMedSlots.length === 0) return;
    const colors = ['#0F766E', '#2563EB', '#D97706', '#7C3AED', '#DC2626', '#059669'];
    const newItem: DailyMedicationItem = {
      id: `med-custom-${Date.now()}`,
      name: newMedName.trim(),
      doseLabel:
        newMedForm === 'Injection'
          ? '1 Injection'
          : newMedForm === 'Inhaler'
            ? '1–2 Puffs'
            : newMedForm === 'Syrup'
              ? '1 Spoon'
              : '1 Tablet',
      unitsPerDose: 1,
      form: newMedForm,
      mealTiming: newMedMeal,
      slots: newMedSlots,
      pillColor: colors[patient.dailyMedications.length % colors.length],
      simplePurpose: 'Daily prescribed medicine',
    };
    onUpdatePatient({
      ...patient,
      dailyMedications: [...patient.dailyMedications, newItem],
    });
    setNewMedName('');
    setShowAddMed(false);
  }

  function handleRemoveMedication(medId: string) {
    onUpdatePatient({
      ...patient,
      dailyMedications: patient.dailyMedications.filter((m) => m.id !== medId),
    });
  }

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
      <div className="pb-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Daily Tablet Picture & Voice Reminders
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Sun/Moon times, pill icons, food cues, and spoken audio designed for patients who cannot read easily
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Reminder language"
            value={alertLanguage}
            onChange={(e) => setAlertLanguage(e.target.value as SupportedLanguage)}
            className="h-9 px-3 text-xs font-medium bg-white border border-slate-300 rounded-md"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={voiceLoading}
            onClick={toggleVoice}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            {voiceLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Preparing...</span>
              </>
            ) : speaking ? (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Stop Voice</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Listen Aloud</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowAddMed((v) => !v)}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Tablet</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showAddMed && (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <input
                type="text"
                value={newMedName}
                onChange={(e) => setNewMedName(e.target.value)}
                placeholder="Medicine name (e.g., Metformin 500mg)"
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>
            <select
              value={newMedForm}
              onChange={(e) => setNewMedForm(e.target.value as MedicationForm)}
              className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="Tablet">Tablet</option>
              <option value="Injection">Injection</option>
              <option value="Inhaler">Inhaler</option>
              <option value="Syrup">Syrup</option>
            </select>
            <select
              value={newMedMeal}
              onChange={(e) => setNewMedMeal(e.target.value as MealTiming)}
              className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
            >
              <option value="After Food">After Food</option>
              <option value="Before Food">Before Food</option>
              <option value="Anytime">Anytime</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-medium text-slate-700">When:</span>
              {SLOT_META.map(({ slot }) => (
                <label key={slot} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newMedSlots.includes(slot)}
                    onChange={() => toggleNewMedSlot(slot)}
                    className="accent-teal-700 cursor-pointer"
                  />
                  <span>{slot}</span>
                </label>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddMed(false)}
                className="h-8 px-3 text-xs text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddVisualMedication}
                className="h-8 px-4 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
              >
                Save Tablet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4 Visual Time-of-Day Blocks */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {SLOT_META.map(({ slot, timeLabel, cue, Icon }) => {
          const slotMeds = patient.dailyMedications.filter((m) => m.slots.includes(slot));
          return (
            <div
              key={slot}
              className="border border-slate-200 rounded-lg bg-[#F8FAFC] flex flex-col"
            >
              <div className="p-3.5 bg-white border-b border-slate-200 rounded-t-lg flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Icon className="w-5 h-5 text-teal-700 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{slot}</div>
                    <div className="text-[11px] text-slate-500">
                      {timeLabel} · {cue}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-mono font-semibold tabular-nums text-slate-500">
                  {slotMeds.length}
                </span>
              </div>

              <div className="p-3 space-y-2.5 flex-1">
                {slotMeds.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">No tablets</div>
                ) : (
                  slotMeds.map((med) => (
                    <div
                      key={`${slot}-${med.id}`}
                      className="p-3 bg-white border border-slate-200 rounded-md space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <MedicineVisualIcon
                            form={med.form}
                            color={med.pillColor}
                            count={med.unitsPerDose}
                          />
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {med.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${med.name}`}
                          onClick={() => handleRemoveMedication(med.id)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-medium text-slate-800">
                          {med.doseLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 text-teal-800 font-medium">
                          <Utensils className="w-3 h-3" />
                          <span>{med.mealTiming}</span>
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Automated Phone Dispatch Bar */}
      <div className="pt-4 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-3">
          <div className="text-xs font-semibold text-slate-900">
            Daily Phone Delivery ({patient.phone})
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={remConfig.channels.voiceCall}
                onChange={() => toggleChannel('voiceCall')}
                className="accent-teal-700 cursor-pointer"
              />
              <PhoneCall className="w-3.5 h-3.5 text-teal-700" />
              <span>Voice Call</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={remConfig.channels.whatsapp}
                onChange={() => toggleChannel('whatsapp')}
                className="accent-teal-700 cursor-pointer"
              />
              <span>WhatsApp</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={remConfig.channels.sms}
                onChange={() => toggleChannel('sms')}
                className="accent-teal-700 cursor-pointer"
              />
              <span>SMS</span>
            </label>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleSendDailyReminders}
            className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>Send Daily Reminder ({alertLanguage})</span>
          </button>
        </div>

        <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900">
              Daily Reminder Preview ({alertLanguage})
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {remConfig.lastDispatchedAt ? `Sent ${remConfig.lastDispatchedAt}` : 'Ready'}
            </span>
          </div>
          <div className="p-3 bg-white border border-slate-200 rounded-md text-xs text-slate-800 leading-relaxed">
            {localizedDailyPreview?.key === dailySignature && localizedDailyPreview.smsText
              ? localizedDailyPreview.smsText
              : matchesSavedDaily && remConfig.dailySmsPreview
                ? remConfig.dailySmsPreview
                : defaultVoiceDailyText}
          </div>
        </div>
      </div>
    </section>
  );
}
