import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Save,
  X,
} from 'lucide-react';
import {
  sanitizeIndianPhoneInput,
  validateIndianPhoneNumber,
} from '../lib/phoneValidation.ts';
import { scorePatientRisk, updatePatientFromEdit } from '../lib/riskModel.ts';
import type {
  Department,
  HealthSeverity,
  MedicationResponse,
  PatientRecord,
  RiskOverrideMode,
  RiskTier,
  SupportedLanguage,
} from '../types/clinical.ts';

interface EditPatientModalProps {
  patient: PatientRecord;
  staffName: string;
  onClose: () => void;
  onSave: (updated: PatientRecord) => void;
}

const DEPARTMENTS: Department[] = [
  'Internal Medicine',
  'Cardiology',
  'Endocrinology',
  'Pulmonology',
  'Nephrology',
  'Orthopedics',
];

const LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Spanish',
];

function getTierColorClass(tier: RiskTier): string {
  if (tier === 'High') return 'text-red-700';
  if (tier === 'Moderate') return 'text-amber-700';
  return 'text-emerald-700';
}

export default function EditPatientModal({
  patient,
  staffName,
  onClose,
  onSave,
}: EditPatientModalProps) {
  const [name, setName] = useState(patient.name);
  const [age, setAge] = useState(String(patient.age));
  const [weightKg, setWeightKg] = useState(
    patient.weightKg != null ? String(patient.weightKg) : ''
  );
  const [bloodPressure, setBloodPressure] = useState(patient.bloodPressure || '');
  const [phone, setPhone] = useState(patient.phone);
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLanguage>(
    patient.preferredLanguage
  );
  const [department, setDepartment] = useState<Department>(patient.department);
  const [primaryDiagnosis, setPrimaryDiagnosis] = useState(patient.primaryDiagnosis);
  const [timeInHospital, setTimeInHospital] = useState(String(patient.timeInHospital));
  const [numberInpatient, setNumberInpatient] = useState(String(patient.numberInpatient));
  const [healthSeverity, setHealthSeverity] = useState<HealthSeverity>(
    patient.healthSeverity
  );
  const [medicationResponse, setMedicationResponse] = useState<MedicationResponse>(
    patient.medicationResponse || 'Baseline'
  );
  const [riskOverride, setRiskOverride] = useState<RiskOverrideMode>(
    patient.riskOverride || 'Auto'
  );
  const [medicationsText, setMedicationsText] = useState(patient.medications.join('\n'));
  const [clinicianNotes, setClinicianNotes] = useState(patient.clinicianNotes);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const phoneValidation = useMemo(() => validateIndianPhoneNumber(phone), [phone]);

  const parsedMedications = useMemo(
    () =>
      medicationsText
        .split(/[\n;]+/)
        .map((m) => m.trim())
        .filter((m) => m.length > 0),
    [medicationsText]
  );

  const previewInput = useMemo(
    () => ({
      mrn: patient.mrn,
      name: name.trim() || patient.name,
      age: Math.max(1, Number(age) || patient.age),
      weightKg: weightKg.trim() ? Number(weightKg) : undefined,
      bloodPressure: bloodPressure.trim() || undefined,
      phone: phone.trim(),
      preferredLanguage,
      department,
      primaryDiagnosis: primaryDiagnosis.trim() || patient.primaryDiagnosis,
      timeInHospital: Math.max(1, Number(timeInHospital) || 1),
      numberInpatient: Math.max(0, Number(numberInpatient) || 0),
      healthSeverity,
      medications: parsedMedications,
      plannedDischargeDate: patient.plannedDischargeDate,
      medicationResponse,
      riskOverride,
    }),
    [
      patient.mrn,
      patient.name,
      patient.age,
      patient.primaryDiagnosis,
      patient.plannedDischargeDate,
      name,
      age,
      weightKg,
      bloodPressure,
      phone,
      preferredLanguage,
      department,
      primaryDiagnosis,
      timeInHospital,
      numberInpatient,
      healthSeverity,
      parsedMedications,
      medicationResponse,
      riskOverride,
    ]
  );

  const livePreview = useMemo(() => scorePatientRisk(previewInput), [previewInput]);

  const ageNum = Number(age);
  const stayNum = Number(timeInHospital);
  const visitsNum = Number(numberInpatient);
  const isValid =
    name.trim().length > 0 &&
    primaryDiagnosis.trim().length > 0 &&
    Number.isFinite(ageNum) &&
    ageNum >= 1 &&
    ageNum <= 120 &&
    Number.isFinite(stayNum) &&
    stayNum >= 1 &&
    Number.isFinite(visitsNum) &&
    visitsNum >= 0 &&
    phoneValidation.valid;

  function applyRecoveryPreset(target: 'Moderate' | 'Low') {
    if (target === 'Moderate') {
      setHealthSeverity('Needs Monitoring');
      setMedicationResponse('Improving on Medication');
      setRiskOverride('Moderate');
      if (!clinicianNotes.trim()) {
        setClinicianNotes(
          'Patient responded well to prescribed medication; symptoms stabilizing and moved to Moderate Risk.'
        );
      }
    } else {
      setHealthSeverity('Stable');
      setMedicationResponse('Recovered / Cured');
      setRiskOverride('Low');
      if (!clinicianNotes.trim()) {
        setClinicianNotes(
          'Condition stabilized after full medication course; stepped down to Low Risk routine monitoring.'
        );
      }
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!phoneValidation.valid) {
      setFormError(phoneValidation.error || 'Please enter a valid +91 10-digit phone number.');
      return;
    }
    if (!isValid) {
      setFormError('Please check required patient name, diagnosis, age, and stay fields.');
      return;
    }

    const updated = updatePatientFromEdit(patient, previewInput, {
      clinicianNotes,
      editedBy: staffName,
    });
    onSave(updated);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-patient-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-lg flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="edit-patient-title" className="text-base font-semibold text-slate-950">
              Edit Patient & Update Recovery Status
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {patient.name} · {patient.department}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit patient dialog"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Live Risk Transition Preview */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs">
              <div className="font-semibold text-slate-900">Live Risk Level Preview</div>
              <p className="mt-0.5 text-slate-500">
                Updates automatically as you adjust recovery status, vitals, or risk target
              </p>
            </div>
            <div className="flex items-center gap-2.5 font-mono text-sm font-semibold tabular-nums shrink-0">
              <span className={getTierColorClass(patient.riskTier)}>
                {patient.riskScore}% {patient.riskTier}
              </span>
              <ArrowRight className="w-4 h-4 text-slate-400" />
              <span className={getTierColorClass(livePreview.riskTier)}>
                {livePreview.riskScore}% {livePreview.riskTier}
              </span>
            </div>
          </div>

          {/* One-Click Recovery Step-Down Presets */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              Quick Post-Medication Recovery Actions
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => applyRecoveryPreset('Moderate')}
                className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md whitespace-nowrap cursor-pointer"
              >
                <span>Improving on Meds → Moderate Risk</span>
              </button>
              <button
                type="button"
                onClick={() => applyRecoveryPreset('Low')}
                className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Recovered / Cured → Low Risk</span>
              </button>
            </div>
          </div>

          {/* Recovery & Risk Zone Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label
                htmlFor="edit-severity"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Health Condition
              </label>
              <select
                id="edit-severity"
                value={healthSeverity}
                onChange={(e) => setHealthSeverity(e.target.value as HealthSeverity)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                <option value="Critical">Critical</option>
                <option value="Needs Monitoring">Needs Monitoring</option>
                <option value="Stable">Stable</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-med-response"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Medication Response
              </label>
              <select
                id="edit-med-response"
                value={medicationResponse}
                onChange={(e) => setMedicationResponse(e.target.value as MedicationResponse)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                <option value="Baseline">Initial Discharge Baseline</option>
                <option value="Improving on Medication">Improving on Medication</option>
                <option value="Recovered / Cured">Recovered / Cured</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-risk-override"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Risk Level Assignment
              </label>
              <select
                id="edit-risk-override"
                value={riskOverride}
                onChange={(e) => setRiskOverride(e.target.value as RiskOverrideMode)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                <option value="Auto">Auto-Calculate from Clinical Data</option>
                <option value="Low">Low Risk (Recovered)</option>
                <option value="Moderate">Moderate Risk (Monitor)</option>
                <option value="High">High Risk (Urgent)</option>
              </select>
            </div>
          </div>

          {/* Core Patient Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-name"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Patient Name
              </label>
              <input
                id="edit-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="edit-diagnosis"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Primary Problem / Diagnosis
              </label>
              <input
                id="edit-diagnosis"
                type="text"
                value={primaryDiagnosis}
                onChange={(e) => setPrimaryDiagnosis(e.target.value)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="edit-department"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Department
              </label>
              <select
                id="edit-department"
                value={department}
                onChange={(e) => setDepartment(e.target.value as Department)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-language"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Preferred Language
              </label>
              <select
                id="edit-language"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value as SupportedLanguage)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Vitals & Stay Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label
                htmlFor="edit-age"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Age (yrs)
              </label>
              <input
                id="edit-age"
                type="number"
                min={1}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full h-9 px-3 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="edit-weight"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Weight (kg)
              </label>
              <input
                id="edit-weight"
                type="number"
                min={1}
                max={300}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="70"
                className="w-full h-9 px-3 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="edit-bp"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Blood Pressure
              </label>
              <input
                id="edit-bp"
                type="text"
                value={bloodPressure}
                onChange={(e) => setBloodPressure(e.target.value)}
                placeholder="120/80 mmHg"
                className="w-full h-9 px-3 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="edit-stay"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Stay (Days)
              </label>
              <input
                id="edit-stay"
                type="number"
                min={1}
                max={90}
                value={timeInHospital}
                onChange={(e) => setTimeInHospital(e.target.value)}
                className="w-full h-9 px-3 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="edit-visits"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Past Visits
              </label>
              <input
                id="edit-visits"
                type="number"
                min={0}
                max={20}
                value={numberInpatient}
                onChange={(e) => setNumberInpatient(e.target.value)}
                className="w-full h-9 px-3 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          {/* Mobile Phone (+91 validation) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="edit-phone"
                className="text-xs font-medium text-slate-700"
              >
                Mobile Number (+91 followed by 10 digits)
              </label>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  phoneValidation.valid ? 'text-emerald-700 font-medium' : 'text-slate-400'
                }`}
              >
                {phoneValidation.digitCount}/10 digits
              </span>
            </div>
            <input
              id="edit-phone"
              type="tel"
              inputMode="numeric"
              maxLength={13}
              value={phone}
              onChange={(e) => setPhone(sanitizeIndianPhoneInput(e.target.value))}
              placeholder="+919876543210"
              className={`w-full h-9 px-3 font-mono text-xs bg-white border rounded-md focus:outline-none ${
                phoneValidation.valid
                  ? 'border-slate-300 text-slate-900 focus:border-teal-600'
                  : 'border-red-400 text-red-900 focus:border-red-500'
              }`}
            />
            {!phoneValidation.valid && phoneValidation.error && (
              <p role="alert" className="mt-1 text-[11px] text-red-700">
                {phoneValidation.error}
              </p>
            )}
          </div>

          {/* Medications & Clinician Recovery Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-meds"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Current Daily Medicines (one per line)
              </label>
              <textarea
                id="edit-meds"
                rows={4}
                value={medicationsText}
                onChange={(e) => setMedicationsText(e.target.value)}
                placeholder="Metformin 500mg twice daily after food"
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="edit-notes"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Doctor / Staff Recovery Notes
              </label>
              <textarea
                id="edit-notes"
                rows={4}
                value={clinicianNotes}
                onChange={(e) => setClinicianNotes(e.target.value)}
                placeholder="Record recovery progress after medication, updated vitals, or step-down rationale..."
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isValid}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-md whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Patient Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
