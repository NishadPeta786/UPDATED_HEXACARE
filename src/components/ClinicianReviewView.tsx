import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileText,
  Globe,
  Loader2,
  Pencil,
  XCircle,
} from 'lucide-react';
import type {
  DischargeInstructionOutput,
  PatientRecord,
  ReviewStatus,
  SupportedLanguage,
} from '../types/clinical.ts';
import { parseApiResponse } from '../lib/http.ts';
import AssignCarePlanModal, { getDefaultPlanTitle } from './AssignCarePlanModal.tsx';
import CareSimulatorView from './CareSimulatorView.tsx';
import ClinicianDocumentsPanel from './ClinicianDocumentsPanel.tsx';
import EditPatientModal from './EditPatientModal.tsx';
import FeedbackHubView from './FeedbackHubView.tsx';
import {
  DailyTabletRemindersSection,
  DepartmentAppointmentSection,
  PatientHealthOverviewSection,
} from './VisualPatientCarePanel.tsx';

interface ClinicianReviewViewProps {
  patient: PatientRecord;
  staffName: string;
  staffRole?: string;
  authToken: string;
  onSessionExpired: () => void;
  onBack: () => void;
  onUpdatePatient: (updated: PatientRecord) => void;
  onOpenCareReview?: () => void;
  onOpenFollowUps?: () => void;
}

type DetailTab =
  | 'overview'
  | 'documents'
  | 'simulator'
  | 'appointment'
  | 'tablets'
  | 'feedback'
  | 'guide';

const LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Spanish',
];

export default function ClinicianReviewView({
  patient,
  staffName,
  staffRole = 'Hospital Clinician',
  authToken,
  onSessionExpired,
  onBack,
  onUpdatePatient,
  onOpenCareReview,
  onOpenFollowUps,
}: ClinicianReviewViewProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [planModalFocus, setPlanModalFocus] = useState<'approve' | 'reject' | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>(
    patient.dischargeSummary?.language || patient.preferredLanguage
  );
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  function handleClinicianSignOff(status: ReviewStatus) {
    const timestamp = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    onUpdatePatient({
      ...patient,
      assignedPlanTitle: getDefaultPlanTitle(patient),
      assignedCoordinator:
        patient.assignedCoordinator || patient.appointment.doctorName || staffName,
      rejectionReason: status === 'Approved' ? undefined : patient.rejectionReason,
      reviewStatus: status,
      reviewedBy: staffName,
      reviewedAt: timestamp,
    });
    setActionMessage(
      status === 'Approved'
        ? `Care plan approved at ${timestamp} — added to Approved Plans in Care Review.`
        : `Patient flagged for urgent attention at ${timestamp}.`
    );
  }

  async function handleGenerateDischargeSummary() {
    setIsGeneratingSummary(true);
    setSummaryError(null);
    try {
      const response = await fetch('/api/ai/discharge-summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          patient,
          language: selectedLanguage,
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{
        dischargeSummary?: DischargeInstructionOutput;
      }>(response);
      if (!parsed.ok || !parsed.data?.dischargeSummary) {
        throw new Error(parsed.errorMessage || 'Failed to generate home care guide.');
      }
      onUpdatePatient({
        ...patient,
        dischargeSummary: parsed.data.dischargeSummary,
      });
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : 'Unable to generate patient guide.'
      );
    } finally {
      setIsGeneratingSummary(false);
    }
  }

  function handleCopyDischargeText() {
    if (!patient.dischargeSummary) return;
    const ds = patient.dischargeSummary;
    const text = [
      ds.summaryTitle,
      '',
      ds.plainLanguageOverview,
      '',
      'Daily Medicines:',
      ...ds.medicationGuide.map((m) => `- ${m}`),
      '',
      'Warning Signs (Call Hospital Immediately):',
      ...ds.warningSigns.map((w) => `- ${w}`),
    ].join('\n');
    navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  }

  const riskColor =
    patient.riskTier === 'High'
      ? 'text-red-700'
      : patient.riskTier === 'Moderate'
        ? 'text-amber-700'
        : 'text-emerald-700';

  return (
    <div className="space-y-6">
      {/* Top Back Navigation & Doctor Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-950 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to All Patients</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-xs font-medium mr-1 ${
              patient.reviewStatus === 'Approved'
                ? 'text-emerald-700'
                : patient.reviewStatus === 'Rejected' || patient.reviewStatus === 'Flagged'
                  ? 'text-red-700'
                  : 'text-amber-700'
            }`}
          >
            {patient.reviewStatus === 'Approved' ? (
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approved</span>
              </span>
            ) : patient.reviewStatus === 'Rejected' ? (
              <span className="inline-flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5" />
                <span>Rejected</span>
              </span>
            ) : (
              patient.reviewStatus
            )}
          </span>
          <button
            type="button"
            onClick={() => setIsEditModalOpen(true)}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-500" />
            <span>Edit Patient</span>
          </button>
          <button
            type="button"
            onClick={() => setPlanModalFocus('approve')}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer whitespace-nowrap"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-teal-700" />
            <span>Assign Plan</span>
          </button>
          <button
            type="button"
            onClick={() => setPlanModalFocus('reject')}
            className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md cursor-pointer whitespace-nowrap"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Reject Plan</span>
          </button>
          <button
            type="button"
            onClick={() => handleClinicianSignOff('Flagged')}
            className="h-8 px-3 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer whitespace-nowrap"
          >
            Flag High Risk
          </button>
          <button
            type="button"
            onClick={() => handleClinicianSignOff('Approved')}
            className="h-8 px-3.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer whitespace-nowrap"
          >
            Approve Plan
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="px-4 py-3 bg-teal-50 border border-teal-200 rounded-lg text-xs font-medium text-teal-900 flex flex-wrap items-center justify-between gap-3">
          <span>{actionMessage}</span>
          <div className="flex items-center gap-3 shrink-0">
            {onOpenCareReview && (
              <button
                type="button"
                onClick={onOpenCareReview}
                className="font-semibold text-teal-800 hover:text-teal-950 underline whitespace-nowrap cursor-pointer"
              >
                View in Care Review
              </button>
            )}
            {onOpenFollowUps && (
              <button
                type="button"
                onClick={onOpenFollowUps}
                className="font-semibold text-teal-800 hover:text-teal-950 underline whitespace-nowrap cursor-pointer"
              >
                View in Follow-Ups
              </button>
            )}
            <button
              type="button"
              onClick={() => setActionMessage(null)}
              className="text-teal-700 hover:text-teal-900 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Focused Patient Identity & Admission Snapshot Strip (5 Clear Essentials) */}
      <section className="bg-white border border-slate-200 rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200 grid grid-cols-1 md:grid-cols-12">
        <div className="p-5 md:col-span-4">
          <h1 className="text-xl font-semibold text-slate-950 tracking-tight">
            {patient.name}
          </h1>
          <div className="mt-1 text-xs text-slate-500">
            Age {patient.age} · {patient.preferredLanguage} ·{' '}
            <span className="font-mono text-slate-700">{patient.phone}</span>
          </div>
          {(patient.weightKg != null || patient.bloodPressure) && (
            <div className="mt-1.5 text-xs text-slate-600 font-mono tabular-nums">
              {patient.weightKg != null && <span>Weight {patient.weightKg} kg</span>}
              {patient.weightKg != null && patient.bloodPressure && (
                <span className="mx-1.5 text-slate-300">·</span>
              )}
              {patient.bloodPressure && <span>BP {patient.bloodPressure}</span>}
            </div>
          )}
        </div>

        <div className="p-5 md:col-span-4">
          <div className="text-xs font-medium text-slate-500">Admitted Problem</div>
          <div className="mt-1 text-sm font-semibold text-slate-950">
            {patient.primaryDiagnosis}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {patient.department} · {patient.healthSeverity}
          </div>
        </div>

        <div className="p-5 md:col-span-2">
          <div className="text-xs font-medium text-slate-500">Hospital Stay</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-950">
            {patient.timeInHospital}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1">
              {patient.timeInHospital === 1 ? 'day' : 'days'}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {patient.numberInpatient} past visits
          </div>
        </div>

        <div className="p-5 md:col-span-2">
          <div className="text-xs font-medium text-slate-500">Return Risk</div>
          <div className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${riskColor}`}>
            {patient.riskScore}%
          </div>
          <div className={`mt-1 text-xs font-medium ${riskColor}`}>
            {patient.riskTier} Risk
          </div>
        </div>
      </section>

      {/* Clean Single-Row Tab Bar — Only One Focused Panel Visible at a Time */}
      <div
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-md"
        role="tablist"
        aria-label="Patient record sections"
      >
        {(
          [
            { id: 'overview', label: 'Health Overview' },
            {
              id: 'documents',
              label: `Prescriptions, Reports & Mails (${
                (patient.prescriptionRecords?.length ?? 0) + (patient.labReports?.length ?? 0)
              })`,
            },
            { id: 'simulator', label: 'Recovery Simulator' },
            { id: 'appointment', label: 'Department Appointment' },
            { id: 'tablets', label: `Daily Tablets (${patient.dailyMedications.length})` },
            { id: 'feedback', label: 'Patient Feedback' },
            { id: 'guide', label: 'Home Care Sheet' },
          ] as Array<{ id: DetailTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Active Tab Content */}
      {activeTab === 'overview' && (
        <PatientHealthOverviewSection
          patient={patient}
          onEditPatient={() => setIsEditModalOpen(true)}
        />
      )}

      {activeTab === 'documents' && (
        <ClinicianDocumentsPanel
          key={`docs-${patient.id}`}
          patient={patient}
          staffName={staffName}
          staffRole={staffRole}
          onUpdatePatient={onUpdatePatient}
        />
      )}

      {activeTab === 'simulator' && (
        <CareSimulatorView
          key={`sim-${patient.id}`}
          patient={patient}
          authToken={authToken}
          onSessionExpired={onSessionExpired}
          onUpdatePatient={onUpdatePatient}
        />
      )}

      {activeTab === 'appointment' && (
        <DepartmentAppointmentSection
          key={`appt-${patient.id}`}
          patient={patient}
          authToken={authToken}
          onSessionExpired={onSessionExpired}
          onUpdatePatient={onUpdatePatient}
        />
      )}

      {activeTab === 'tablets' && (
        <DailyTabletRemindersSection
          key={`meds-${patient.id}`}
          patient={patient}
          authToken={authToken}
          onSessionExpired={onSessionExpired}
          onUpdatePatient={onUpdatePatient}
        />
      )}

      {activeTab === 'feedback' && (
        <FeedbackHubView
          key={`fb-${patient.id}`}
          patients={[patient]}
          initialPatient={patient}
          authToken={authToken}
          onSessionExpired={onSessionExpired}
        />
      )}

      {activeTab === 'guide' && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Plain-Language Home Care Sheet
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Simple take-home recovery steps and warning signs in {selectedLanguage}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1.5 border border-slate-300 rounded-md px-2.5 h-9 bg-white">
                <Globe className="w-3.5 h-3.5 text-slate-500" />
                <select
                  aria-label="Select home care guide language"
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value as SupportedLanguage)}
                  className="text-xs font-medium text-slate-800 bg-transparent focus:outline-none"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={isGeneratingSummary}
                onClick={handleGenerateDischargeSummary}
                className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isGeneratingSummary ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                <span>
                  {patient.dischargeSummary ? 'Regenerate Guide' : 'Generate Simple Guide'}
                </span>
              </button>
            </div>
          </div>

          {summaryError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{summaryError}</span>
            </div>
          )}

          {isGeneratingSummary ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
              <span>Writing plain-language care instructions in {selectedLanguage}...</span>
            </div>
          ) : patient.dischargeSummary ? (
            <div className="space-y-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-semibold text-slate-900">
                  {patient.dischargeSummary.summaryTitle}
                </h3>
                <button
                  type="button"
                  onClick={handleCopyDischargeText}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer shrink-0"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-slate-700 leading-relaxed">
                {patient.dischargeSummary.plainLanguageOverview}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 pb-2 border-b border-slate-200">
                    Daily Medicines
                  </h4>
                  <ul className="mt-2.5 space-y-2 text-xs text-slate-700 leading-relaxed">
                    {patient.dischargeSummary.medicationGuide.map((step, i) => (
                      <li key={i}>• {step}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-red-700 pb-2 border-b border-red-200">
                    When to Call Hospital Immediately
                  </h4>
                  <ul className="mt-2.5 space-y-2 text-xs text-slate-700 leading-relaxed">
                    {patient.dischargeSummary.warningSigns.map((sign, i) => (
                      <li key={i}>• {sign}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-500">
              Click <strong>Generate Simple Guide</strong> to create easy-to-follow home instructions and warning signs in {selectedLanguage}.
            </div>
          )}
        </section>
      )}

      {isEditModalOpen && (
        <EditPatientModal
          patient={patient}
          staffName={staffName}
          onClose={() => setIsEditModalOpen(false)}
          onSave={(updated) => {
            onUpdatePatient(updated);
            setIsEditModalOpen(false);
            setActionMessage(
              `Patient record updated — Return Risk is now ${updated.riskScore}% (${updated.riskTier} Risk).`
            );
          }}
        />
      )}

      {planModalFocus && (
        <AssignCarePlanModal
          patient={patient}
          staffName={staffName}
          initialFocus={planModalFocus}
          onClose={() => setPlanModalFocus(null)}
          onSavePlan={(updated, outcome) => {
            onUpdatePatient(updated);
            setPlanModalFocus(null);
            setActionMessage(
              outcome === 'Approved'
                ? `Care plan approved for ${updated.name} — added to Approved Plans in Care Review.`
                : outcome === 'Rejected'
                  ? `Care plan rejected for ${updated.name} — moved to Rejected Plans in Care Review.`
                  : `Care plan saved to Pending Reviews in Care Review.`
            );
          }}
        />
      )}
    </div>
  );
}
