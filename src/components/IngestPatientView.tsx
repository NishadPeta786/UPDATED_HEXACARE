import { useMemo, useState } from 'react';
import { Download, Loader2, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { SAMPLE_UCI_CSV } from '../data/patients.ts';
import { parseApiResponse } from '../lib/http.ts';
import {
  sanitizeIndianPhoneInput,
  validateIndianPhoneNumber,
} from '../lib/phoneValidation.ts';
import { scorePatientRisk } from '../lib/riskModel.ts';
import type {
  DailyMedicationItem,
  Department,
  HealthSeverity,
  MealTiming,
  MedicationForm,
  MedicationSlot,
  PatientClinicalInput,
  PatientRecord,
  SupportedLanguage,
} from '../types/clinical.ts';

interface IngestPatientViewProps {
  authToken: string;
  onSessionExpired: () => void;
  onPatientsIngested: (records: PatientRecord[], selectFirst?: boolean) => void;
}

interface EssentialDraft {
  name: string;
  age: string;
  weightKg: string;
  bloodPressure: string;
  phone: string;
  preferredLanguage: '' | SupportedLanguage;
  department: '' | Department;
  selectedCondition: string;
  customCondition: string;
  timeInHospital: string;
  numberInpatient: string;
  healthSeverity: '' | HealthSeverity;
}

const OTHER_CONDITION_VALUE = '__OTHER__';

const DEPARTMENT_CONDITIONS: Record<Department, string[]> = {
  Endocrinology: [
    'High Blood Sugar (Type 2 Diabetes)',
    'Diabetic Ketoacidosis (DKA)',
    'Low Blood Sugar (Hypoglycemia)',
    'Thyroid Disorder',
    'Diabetic Foot Ulcer',
  ],
  Cardiology: [
    'Heart Failure & Swelling',
    'Heart Attack Recovery (Post-Stent)',
    'High Blood Pressure Crisis',
    'Irregular Heartbeat (Atrial Fibrillation)',
    'Chest Pain (Angina)',
  ],
  Pulmonology: [
    'Breathing Trouble (COPD Flare)',
    'Severe Asthma Attack',
    'Pneumonia / Lung Infection',
    'Fluid in Lungs (Pleural Effusion)',
  ],
  Nephrology: [
    'Chronic Kidney Disease (CKD)',
    'Acute Kidney Injury',
    'High Potassium / Electrolyte Imbalance',
    'Dialysis Access Complication',
  ],
  'Internal Medicine': [
    'Severe Infection / Sepsis Recovery',
    'High Fever & Dehydration',
    'Anemia & Weakness',
    'Liver / Gastrointestinal Infection',
  ],
  Orthopedics: [
    'Knee Replacement Recovery',
    'Hip Fracture Surgery Recovery',
    'Spine / Back Surgery Recovery',
    'Joint Infection / Swelling',
  ],
};

const EMPTY_DRAFT: EssentialDraft = {
  name: '',
  age: '',
  weightKg: '',
  bloodPressure: '',
  phone: '',
  preferredLanguage: '',
  department: '',
  selectedCondition: '',
  customCondition: '',
  timeInHospital: '',
  numberInpatient: '',
  healthSeverity: '',
};

const PILL_COLORS = ['#0F766E', '#2563EB', '#D97706', '#7C3AED', '#DC2626', '#059669'];
const ALL_SLOTS: MedicationSlot[] = ['Morning', 'Afternoon', 'Evening', 'Night'];

function resolveDiagnosis(draft: EssentialDraft): string {
  if (draft.selectedCondition === OTHER_CONDITION_VALUE) {
    return draft.customCondition.trim();
  }
  return draft.selectedCondition.trim();
}

function buildInputFromDraft(
  draft: EssentialDraft,
  dailyMeds: DailyMedicationItem[]
): PatientClinicalInput | null {
  if (
    !draft.age.trim() ||
    !draft.timeInHospital.trim() ||
    !draft.numberInpatient.trim() ||
    !draft.healthSeverity
  ) {
    return null;
  }

  const parsedWeight = draft.weightKg.trim() ? Number(draft.weightKg) : undefined;

  return {
    name: draft.name.trim(),
    age: Number(draft.age),
    weightKg: parsedWeight && !Number.isNaN(parsedWeight) ? parsedWeight : undefined,
    bloodPressure: draft.bloodPressure.trim() || undefined,
    phone: draft.phone.trim(),
    preferredLanguage: draft.preferredLanguage || 'English',
    department: draft.department || 'Internal Medicine',
    primaryDiagnosis: resolveDiagnosis(draft),
    timeInHospital: Number(draft.timeInHospital),
    numberInpatient: Number(draft.numberInpatient),
    healthSeverity: draft.healthSeverity,
    medications: dailyMeds.map(
      (m) => `${m.name} (${m.doseLabel}, ${m.slots.join('/')}, ${m.mealTiming})`
    ),
    dailyMedications: dailyMeds,
  };
}

export default function IngestPatientView({
  authToken,
  onSessionExpired,
  onPatientsIngested,
}: IngestPatientViewProps) {
  const [mode, setMode] = useState<'single' | 'csv'>('single');
  const [draft, setDraft] = useState<EssentialDraft>(EMPTY_DRAFT);
  const [dailyMeds, setDailyMeds] = useState<DailyMedicationItem[]>([]);

  // Quick tablet builder inputs
  const [medName, setMedName] = useState('');
  const [medForm, setMedForm] = useState<MedicationForm>('Tablet');
  const [medMeal, setMedMeal] = useState<MealTiming>('After Food');
  const [medSlots, setMedSlots] = useState<MedicationSlot[]>(['Morning']);

  const [phoneTouched, setPhoneTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [csvStatus, setCsvStatus] = useState<string | null>(null);

  const phoneValidation = useMemo(
    () => validateIndianPhoneNumber(draft.phone),
    [draft.phone]
  );
  const showPhoneError = (phoneTouched || draft.phone.length > 0) && !phoneValidation.valid;
  const showPhoneValid = draft.phone.length > 0 && phoneValidation.valid;

  const isFormComplete = useMemo(() => {
    const finalDiagnosis = resolveDiagnosis(draft);
    return Boolean(
      draft.name.trim() &&
        draft.age.trim() &&
        draft.weightKg.trim() &&
        draft.bloodPressure.trim() &&
        phoneValidation.valid &&
        draft.preferredLanguage &&
        draft.department &&
        finalDiagnosis &&
        draft.timeInHospital.trim() &&
        draft.numberInpatient.trim() &&
        draft.healthSeverity
    );
  }, [draft, phoneValidation.valid]);

  const livePreview = useMemo(() => {
    const input = buildInputFromDraft(draft, dailyMeds);
    if (!input) return null;
    return scorePatientRisk(input);
  }, [draft, dailyMeds]);

  const departmentConditions = draft.department
    ? DEPARTMENT_CONDITIONS[draft.department]
    : [];

  function updateField<K extends keyof EssentialDraft>(key: K, value: EssentialDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (error) setError(null);
  }

  function handleDepartmentChange(value: '' | Department) {
    setDraft((prev) => ({
      ...prev,
      department: value,
      selectedCondition: '',
      customCondition: '',
    }));
    if (error) setError(null);
  }

  function handleConditionChange(value: string) {
    setDraft((prev) => ({
      ...prev,
      selectedCondition: value,
      customCondition: value === OTHER_CONDITION_VALUE ? prev.customCondition : '',
    }));
    if (error) setError(null);
  }

  function toggleSlot(slot: MedicationSlot) {
    setMedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  }

  function handleAddTablet() {
    if (!medName.trim()) return;
    const chosenSlots: MedicationSlot[] = medSlots.length > 0 ? medSlots : ['Morning'];
    const newMed: DailyMedicationItem = {
      id: `med-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: medName.trim(),
      doseLabel:
        medForm === 'Injection'
          ? '1 Injection'
          : medForm === 'Inhaler'
            ? '1–2 Puffs'
            : medForm === 'Syrup'
              ? '1 Spoon'
              : '1 Tablet',
      unitsPerDose: 1,
      form: medForm,
      mealTiming: medMeal,
      slots: chosenSlots,
      pillColor: PILL_COLORS[dailyMeds.length % PILL_COLORS.length],
      simplePurpose: 'Prescribed daily medicine',
    };
    setDailyMeds((prev) => [...prev, newMed]);
    setMedName('');
    setMedSlots(['Morning']);
  }

  function handleClearForm() {
    setDraft(EMPTY_DRAFT);
    setDailyMeds([]);
    setMedName('');
    setPhoneTouched(false);
    setError(null);
  }

  async function handleSubmitSingle(e: React.FormEvent) {
    e.preventDefault();
    const finalDiagnosis = resolveDiagnosis(draft);

    if (
      !draft.name.trim() ||
      !draft.age.trim() ||
      !draft.weightKg.trim() ||
      !draft.bloodPressure.trim() ||
      !draft.phone.trim() ||
      !draft.preferredLanguage ||
      !draft.department ||
      !finalDiagnosis ||
      !draft.timeInHospital.trim() ||
      !draft.numberInpatient.trim() ||
      !draft.healthSeverity
    ) {
      setPhoneTouched(true);
      setError('Please complete all required patient fields.');
      return;
    }

    if (!phoneValidation.valid) {
      setPhoneTouched(true);
      setError(phoneValidation.error || 'Please enter a valid +91 phone number.');
      return;
    }

    // If user typed a medicine name in the box but forgot to click "+ Add", include it automatically
    let finalMeds = [...dailyMeds];
    if (medName.trim()) {
      finalMeds.push({
        id: `med-${Date.now()}`,
        name: medName.trim(),
        doseLabel: medForm === 'Tablet' ? '1 Tablet' : `1 ${medForm}`,
        unitsPerDose: 1,
        form: medForm,
        mealTiming: medMeal,
        slots: medSlots.length > 0 ? medSlots : ['Morning'],
        pillColor: PILL_COLORS[finalMeds.length % PILL_COLORS.length],
        simplePurpose: 'Prescribed daily medicine',
      });
    }

    const payload = buildInputFromDraft(draft, finalMeds);
    if (!payload) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/score', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ patient: payload }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{ record?: PatientRecord }>(res);
      if (!parsed.ok || !parsed.data?.record) {
        throw new Error(parsed.errorMessage || 'Failed to save patient.');
      }
      handleClearForm();
      onPatientsIngested([parsed.data.record], true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to score patient.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleDownloadSampleCsv() {
    const blob = new Blob([SAMPLE_UCI_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'patient_intake_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function parseAndScoreCsvText(csvText: string) {
    setSubmitting(true);
    setError(null);
    setCsvStatus(null);
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        throw new Error('CSV needs a header row and at least one patient row.');
      }
      const headers = lines[0].split(',').map((h) => h.trim());
      const parsedPatients: PatientClinicalInput[] = lines.slice(1).map((line, idx) => {
        const values = line.split(',').map((v) => v.trim());
        const row: Record<string, string> = {};
        headers.forEach((h, i) => {
          row[h] = values[i] ?? '';
        });

        const sev = row.healthSeverity;
        const healthSeverity: HealthSeverity =
          sev === 'Critical' || sev === 'Needs Monitoring' || sev === 'Stable'
            ? sev
            : 'Needs Monitoring';

        const rawPhone = (row.phone || '').trim();
        const csvPhoneCheck = validateIndianPhoneNumber(rawPhone);
        if (!csvPhoneCheck.valid) {
          throw new Error(
            `Row ${idx + 1} (${row.name || `Patient ${idx + 1}`}): ${csvPhoneCheck.error}`
          );
        }

        return {
          name: row.name || `Patient ${idx + 1}`,
          age: Number(row.age) || 60,
          weightKg: row.weightKg ? Number(row.weightKg) : undefined,
          bloodPressure: row.bloodPressure || undefined,
          phone: rawPhone,
          preferredLanguage: (row.preferredLanguage as SupportedLanguage) || 'English',
          department: (row.department as Department) || 'Internal Medicine',
          primaryDiagnosis: row.primaryDiagnosis || 'General Recovery',
          timeInHospital: Number(row.timeInHospital) || 4,
          numberInpatient: Number(row.numberInpatient) || 0,
          healthSeverity,
          medications: (row.medications || '')
            .split(';')
            .map((m) => m.trim())
            .filter(Boolean),
        };
      });

      const res = await fetch('/api/score', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ patients: parsedPatients }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{ records?: PatientRecord[] }>(res);
      if (!parsed.ok || !parsed.data?.records) {
        throw new Error(parsed.errorMessage || 'Batch scoring failed.');
      }
      setCsvStatus(`Added and scored ${parsed.data.records.length} patients.`);
      onPatientsIngested(parsed.data.records, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse CSV file.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCsvFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        parseAndScoreCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1.5 bg-white border border-slate-200 rounded-lg shadow-xs">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all duration-150 cursor-pointer ${
              mode === 'single'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-teal-50 hover:text-teal-950'
            }`}
          >
            Add New Patient
          </button>
          <button
            type="button"
            onClick={() => setMode('csv')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all duration-150 cursor-pointer ${
              mode === 'csv'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-700 hover:bg-teal-50 hover:text-teal-950'
            }`}
          >
            Upload CSV Batch
          </button>
        </div>

        {mode === 'single' && (
          <button
            type="button"
            onClick={handleClearForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 border border-slate-200 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Form</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
          {error}
        </div>
      )}

      {csvStatus && (
        <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-md text-xs text-teal-900">
          {csvStatus}
        </div>
      )}

      {mode === 'single' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmitSingle}
            noValidate
            className="xl:col-span-8 bg-white border border-slate-200 rounded-lg p-6 space-y-6"
          >
            <div className="pb-3 border-b border-purple-200">
              <h2 className="text-base font-bold text-purple-950">
                Essential <span className="text-purple-700">Patient Details</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Enter only the key information needed to assess risk, book the department visit, and schedule daily tablet reminders
              </p>
            </div>

            {/* Row 1: Identity & Core Vitals */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Patient Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={draft.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="e.g., Ramesh Venkat Rao"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Age *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={110}
                  value={draft.age}
                  onChange={(e) => updateField('age', e.target.value)}
                  placeholder="68"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Weight (kg) *
                </label>
                <input
                  type="number"
                  required
                  min={2}
                  max={300}
                  step="0.1"
                  value={draft.weightKg}
                  onChange={(e) => updateField('weightKg', e.target.value)}
                  placeholder="e.g., 68"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Blood Pressure (BP) *
                </label>
                <input
                  type="text"
                  required
                  value={draft.bloodPressure}
                  onChange={(e) => updateField('bloodPressure', e.target.value)}
                  placeholder="e.g., 130/85 mmHg"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            {/* Row 2: Contact & Preferred Language */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="ingest-patient-phone"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Phone Number *
                </label>
                <input
                  id="ingest-patient-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  required
                  value={draft.phone}
                  onChange={(e) => {
                    if (!phoneTouched) setPhoneTouched(true);
                    updateField('phone', sanitizeIndianPhoneInput(e.target.value));
                  }}
                  onBlur={() => setPhoneTouched(true)}
                  aria-invalid={showPhoneError}
                  aria-describedby="ingest-patient-phone-feedback"
                  placeholder="+919848012345"
                  className={`w-full h-9 px-3 text-sm font-mono bg-white border rounded-md placeholder:text-slate-400 placeholder:font-sans focus:outline-none ${
                    showPhoneError
                      ? 'border-red-500 focus:border-red-600'
                      : showPhoneValid
                        ? 'border-emerald-600 focus:border-emerald-700'
                        : 'border-slate-300 focus:border-teal-600'
                  }`}
                />
                <div id="ingest-patient-phone-feedback" className="mt-1 min-h-4">
                  {showPhoneError ? (
                    <p role="alert" className="text-xs text-red-700 font-medium">
                      {phoneValidation.error}
                    </p>
                  ) : showPhoneValid ? (
                    <p className="text-xs text-emerald-700 font-medium">
                      Valid phone number (+91 followed by 10 digits)
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Must start with +91 followed by exactly 10 numeric digits (e.g., +919848012345)
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Preferred Language *
                </label>
                <select
                  required
                  value={draft.preferredLanguage}
                  onChange={(e) =>
                    updateField('preferredLanguage', e.target.value as '' | SupportedLanguage)
                  }
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                >
                  <option value="">Select language...</option>
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Telugu">Telugu</option>
                  <option value="Tamil">Tamil</option>
                  <option value="Kannada">Kannada</option>
                  <option value="Spanish">Spanish</option>
                </select>
              </div>
            </div>

            {/* Row 3: Department & Department-Specific Main Health Condition */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hospital Department *
                </label>
                <select
                  required
                  value={draft.department}
                  onChange={(e) =>
                    handleDepartmentChange(e.target.value as '' | Department)
                  }
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                >
                  <option value="">Select department...</option>
                  <option value="Endocrinology">Endocrinology (Diabetes)</option>
                  <option value="Cardiology">Cardiology (Heart)</option>
                  <option value="Pulmonology">Pulmonology (Lungs)</option>
                  <option value="Nephrology">Nephrology (Kidney)</option>
                  <option value="Internal Medicine">Internal Medicine</option>
                  <option value="Orthopedics">Orthopedics (Bones/Joints)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Main Health Condition *
                </label>
                <select
                  required
                  disabled={!draft.department}
                  value={draft.selectedCondition}
                  onChange={(e) => handleConditionChange(e.target.value)}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                >
                  <option value="">
                    {draft.department
                      ? `Select ${draft.department} condition...`
                      : 'Select department first...'}
                  </option>
                  {departmentConditions.map((condition) => (
                    <option key={condition} value={condition}>
                      {condition}
                    </option>
                  ))}
                  {draft.department && (
                    <option value={OTHER_CONDITION_VALUE}>Other (Enter manually)</option>
                  )}
                </select>
              </div>

              {draft.selectedCondition === OTHER_CONDITION_VALUE && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Enter Patient Health Condition Manually *
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.customCondition}
                    onChange={(e) => updateField('customCondition', e.target.value)}
                    placeholder="Type the exact disease or health problem..."
                    className="w-full h-9 px-3 text-sm bg-white border border-teal-500 rounded-md placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                  />
                </div>
              )}
            </div>

            {/* Row 4: 3 Core Risk Signals */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Days Stayed in Hospital *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={60}
                  value={draft.timeInHospital}
                  onChange={(e) => updateField('timeInHospital', e.target.value)}
                  placeholder="e.g., 5"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Past Hospital Visits (Last Year) *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={20}
                  value={draft.numberInpatient}
                  onChange={(e) => updateField('numberInpatient', e.target.value)}
                  placeholder="e.g., 2"
                  className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-md placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Health Condition *
                </label>
                <select
                  required
                  value={draft.healthSeverity}
                  onChange={(e) =>
                    updateField('healthSeverity', e.target.value as '' | HealthSeverity)
                  }
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                >
                  <option value="">Select condition...</option>
                  <option value="Critical">Critical / Uncontrolled</option>
                  <option value="Needs Monitoring">Needs Monitoring</option>
                  <option value="Stable">Stable Recovery</option>
                </select>
              </div>
            </div>

            {/* Row 4: Simple Daily Tablets / Medicines */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-900">
                  Daily Tablets / Medicines (For Patient Phone Reminders)
                </label>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add each tablet, pick Morning / Afternoon / Evening / Night, and choose Before or After Food
                </p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <input
                      type="text"
                      value={medName}
                      onChange={(e) => setMedName(e.target.value)}
                      placeholder="Tablet or medicine name (e.g., Metformin 500mg)"
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-md placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      aria-label="Medicine type"
                      value={medForm}
                      onChange={(e) => setMedForm(e.target.value as MedicationForm)}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                    >
                      <option value="Tablet">Tablet</option>
                      <option value="Injection">Injection</option>
                      <option value="Inhaler">Inhaler</option>
                      <option value="Syrup">Syrup</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      aria-label="Before or after food"
                      value={medMeal}
                      onChange={(e) => setMedMeal(e.target.value as MealTiming)}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md"
                    >
                      <option value="After Food">After Food</option>
                      <option value="Before Food">Before Food</option>
                      <option value="Anytime">Anytime</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    <span className="font-medium">When:</span>
                    {ALL_SLOTS.map((slot) => (
                      <label key={slot} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={medSlots.includes(slot)}
                          onChange={() => toggleSlot(slot)}
                          className="accent-teal-700 cursor-pointer"
                        />
                        <span>{slot}</span>
                      </label>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleAddTablet}
                    className="h-8 px-3 inline-flex items-center gap-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Medicine</span>
                  </button>
                </div>
              </div>

              {dailyMeds.length > 0 && (
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
                  {dailyMeds.map((m) => (
                    <li
                      key={m.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{m.name}</span>
                        <span className="text-slate-500">
                          {' '}
                          · {m.form} · {m.slots.join(', ')} · {m.mealTiming}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${m.name}`}
                        onClick={() =>
                          setDailyMeds((prev) => prev.filter((item) => item.id !== m.id))
                        }
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={submitting || !isFormComplete}
                className="h-10 px-5 inline-flex items-center gap-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save & View Visual Care Plan</span>
              </button>
            </div>
          </form>

          {/* Clean Live Preview Sidebar */}
          <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4 sticky top-20">
            <div className="pb-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Live Health Risk Preview
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Updates as soon as you enter age, stay days, past visits, and condition
              </p>
            </div>

            {!livePreview ? (
              <div className="py-8 text-center text-xs text-slate-500 leading-relaxed">
                Fill in the patient details on the left to preview their 30-day return risk and recommended appointment timing.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-xs text-slate-500">30-Day Return Risk</div>
                    <div
                      className={`mt-1 text-3xl font-semibold font-mono tabular-nums ${
                        livePreview.riskTier === 'High'
                          ? 'text-red-700'
                          : livePreview.riskTier === 'Moderate'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {livePreview.riskScore}%
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">Status</div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {livePreview.riskTier} Risk
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                  <div className="text-slate-500">Recommended Follow-Up</div>
                  <div className="font-medium text-teal-800">
                    {livePreview.appointment.urgency} · {livePreview.appointment.department}
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      ) : (
        <section className="bg-white border border-indigo-200 rounded-lg p-6 max-w-3xl space-y-5">
          <div className="pb-4 border-b border-indigo-200">
            <h2 className="text-base font-bold text-indigo-950">
              Batch <span className="text-indigo-700">CSV Upload</span> (Essential Fields Only)
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Upload a simple CSV file with patient names, phones, languages, departments, conditions, and tablets.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label className="flex-1 flex items-center justify-between gap-3 px-4 py-3.5 text-xs font-semibold text-indigo-950 bg-indigo-50/80 hover:bg-indigo-100 border-2 border-dashed border-indigo-400 hover:border-indigo-600 hover:shadow-sm rounded-lg cursor-pointer transition-all duration-150">
              <span className="inline-flex items-center gap-2.5">
                <Upload className="w-4 h-4 text-indigo-700 shrink-0" />
                <span>Click to Upload CSV Patient Batch File</span>
              </span>
              <span className="px-2.5 py-1 text-[11px] font-bold text-white bg-indigo-700 rounded-md shrink-0">
                Browse CSV
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center justify-center gap-2 px-4 py-3.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-purple-50 hover:text-purple-900 hover:border-purple-400 rounded-lg cursor-pointer transition-all duration-150 shrink-0"
            >
              <Download className="w-4 h-4 text-purple-700" />
              <span>Download Sample CSV</span>
            </button>
          </div>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-md overflow-x-auto">
            <div className="text-xs font-medium text-slate-700 mb-2">Expected CSV Columns</div>
            <pre className="text-[11px] font-mono text-slate-600 leading-relaxed whitespace-pre">
              {SAMPLE_UCI_CSV}
            </pre>
          </div>
        </section>
      )}
    </div>
  );
}
