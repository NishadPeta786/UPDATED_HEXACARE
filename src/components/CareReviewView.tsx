import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Search,
  XCircle,
} from 'lucide-react';
import type { PatientRecord, ReviewStatus, RiskTier } from '../types/clinical.ts';
import AssignCarePlanModal, { getDefaultPlanTitle } from './AssignCarePlanModal.tsx';

interface CareReviewViewProps {
  patients: PatientRecord[];
  staffName: string;
  onSelectPatient: (patientId: string) => void;
  onUpdatePatient: (updated: PatientRecord) => void;
  onOpenFollowUps?: () => void;
}

type ReviewTab = 'all' | 'pending' | 'approved' | 'rejected';

function isPendingBucket(status: ReviewStatus): boolean {
  return status === 'Pending Review' || status === 'Flagged';
}

function getRiskTextClass(tier: RiskTier): string {
  if (tier === 'High') return 'text-red-700';
  if (tier === 'Moderate') return 'text-amber-700';
  return 'text-emerald-700';
}

export default function CareReviewView({
  patients,
  staffName,
  onSelectPatient,
  onUpdatePatient,
  onOpenFollowUps,
}: CareReviewViewProps) {
  const [activeTab, setActiveTab] = useState<ReviewTab>('all');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskTier>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalState, setModalState] = useState<{
    patient: PatientRecord;
    focus: 'approve' | 'reject';
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const counts = useMemo(() => {
    const pending = patients.filter((p) => isPendingBucket(p.reviewStatus)).length;
    const approved = patients.filter((p) => p.reviewStatus === 'Approved').length;
    const rejected = patients.filter((p) => p.reviewStatus === 'Rejected').length;
    return {
      all: patients.length,
      pending,
      approved,
      rejected,
    };
  }, [patients]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patients
      .filter((p) => {
        if (activeTab === 'pending' && !isPendingBucket(p.reviewStatus)) return false;
        if (activeTab === 'approved' && p.reviewStatus !== 'Approved') return false;
        if (activeTab === 'rejected' && p.reviewStatus !== 'Rejected') return false;
        if (riskFilter !== 'All' && p.riskTier !== riskFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.department.toLowerCase().includes(q) ||
          getDefaultPlanTitle(p).toLowerCase().includes(q) ||
          (p.assignedCoordinator || p.appointment.doctorName).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.riskScore - a.riskScore);
  }, [patients, activeTab, riskFilter, searchQuery]);

  function handleQuickApprove(patient: PatientRecord) {
    const timestamp = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const updated: PatientRecord = {
      ...patient,
      assignedPlanTitle: getDefaultPlanTitle(patient),
      assignedCoordinator: patient.assignedCoordinator || patient.appointment.doctorName || staffName,
      rejectionReason: undefined,
      reviewStatus: 'Approved',
      reviewedBy: staffName,
      reviewedAt: timestamp,
    };
    onUpdatePatient(updated);
    setNotice(
      `Approved care plan for ${patient.name} at ${timestamp}.`
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div>
        <h1 className="text-xl font-semibold text-slate-950 tracking-tight">
          Care Review & Plan Approvals
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          Track all assigned post-discharge care plans across Pending Reviews, Approved Plans, and Rejected Plans.
        </p>
      </div>

      {/* 4-Card Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`text-left bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
            activeTab === 'all' ? 'border-teal-600 ring-1 ring-teal-600/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">All Care Plans</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-950">
            {counts.all}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Total active patients</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`text-left bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
            activeTab === 'pending' ? 'border-amber-500 ring-1 ring-amber-500/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Pending Reviews</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {counts.pending}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Awaiting sign-off or flagged</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('approved')}
          className={`text-left bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
            activeTab === 'approved' ? 'border-emerald-600 ring-1 ring-emerald-600/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Approved Plans</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {counts.approved}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Cleared for discharge</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rejected')}
          className={`text-left bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
            activeTab === 'rejected' ? 'border-red-500 ring-1 ring-red-500/20' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Rejected Plans</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-red-700">
            {counts.rejected}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Needs plan revision</div>
        </button>
      </section>

      {notice && (
        <div className="px-4 py-3 bg-teal-50 border border-teal-200 rounded-lg text-xs font-medium text-teal-900 flex flex-wrap items-center justify-between gap-3">
          <span>{notice}</span>
          <div className="flex items-center gap-3 shrink-0">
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
              onClick={() => setNotice(null)}
              className="text-teal-700 hover:text-teal-950 whitespace-nowrap cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Filter Toolbar & Review List */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Status Tabs */}
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md"
            role="tablist"
            aria-label="Care review status filter"
          >
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'pending', label: `Pending Reviews (${counts.pending})` },
                { id: 'approved', label: `Approved Plans (${counts.approved})` },
                { id: 'rejected', label: `Rejected Plans (${counts.rejected})` },
              ] as Array<{ id: ReviewTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Risk Zone Filter & Search */}
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by risk zone"
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as 'All' | RiskTier)}
              className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
            >
              <option value="All">All Risk Zones</option>
              <option value="High">High Risk Only</option>
              <option value="Moderate">Moderate Risk</option>
              <option value="Low">Low Risk</option>
            </select>

            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patient, department, or plan..."
                className="w-full h-9 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        </div>

        {/* Review Items */}
        {filteredPatients.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-900">
              No care plans in this view
            </p>
            <p className="text-xs text-slate-500">
              {activeTab === 'rejected'
                ? 'No plans have been rejected. Rejected plans requiring revision will appear here.'
                : activeTab === 'approved'
                  ? 'Approve a patient care plan from Pending Reviews or All Patients to see it here.'
                  : 'Try adjusting your risk zone filter or search query.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredPatients.map((patient) => {
              const planTitle = getDefaultPlanTitle(patient);
              const activeInterventions = patient.interventions.filter((i) => i.approved);
              const coordinator =
                patient.assignedCoordinator || patient.appointment.doctorName;

              return (
                <article key={patient.id} className="p-6 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onSelectPatient(patient.id)}
                          className="text-base font-semibold text-slate-950 hover:text-teal-900 cursor-pointer text-left"
                        >
                          {patient.name}
                        </button>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${getRiskTextClass(
                            patient.riskTier
                          )}`}
                        >
                          {patient.riskScore}% {patient.riskTier} Risk
                        </span>
                      </div>

                      <div className="text-xs text-slate-500">
                        {patient.department} · {patient.primaryDiagnosis} ·{' '}
                        {patient.healthSeverity}
                        {patient.medicationResponse &&
                        patient.medicationResponse !== 'Baseline'
                          ? ` · ${patient.medicationResponse}`
                          : ''}
                      </div>
                    </div>

                    {/* Explicit Status Indicator (Icon + Text, No Pill) */}
                    <div className="flex items-center gap-3 shrink-0">
                      {patient.reviewStatus === 'Approved' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Approved Plan</span>
                        </span>
                      ) : patient.reviewStatus === 'Rejected' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                          <XCircle className="w-4 h-4 shrink-0" />
                          <span>Rejected Plan</span>
                        </span>
                      ) : patient.reviewStatus === 'Flagged' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>Flagged · Pending Review</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>Pending Review</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Assigned Plan Details */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4 text-teal-700 shrink-0" />
                        <span>{planTitle}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        Assigned to <span className="font-medium text-slate-800">{coordinator}</span>
                        {patient.reviewedBy && patient.reviewedAt && (
                          <>
                            {' '}
                            · Reviewed by{' '}
                            <span className="font-medium text-slate-800">
                              {patient.reviewedBy}
                            </span>{' '}
                            (<span className="font-mono tabular-nums">{patient.reviewedAt}</span>)
                          </>
                        )}
                      </div>
                    </div>

                    {activeInterventions.length > 0 && (
                      <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-700">
                        {activeInterventions.map((item) => (
                          <li key={item.id} className="flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                            <span>
                              {item.title}{' '}
                              <span className="text-slate-500">({item.timeframe})</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {patient.reviewStatus === 'Rejected' && patient.rejectionReason && (
                      <div className="pt-2 border-t border-red-200 text-xs text-red-700 flex items-start gap-2">
                        <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <span className="font-semibold">Rejection Reason:</span>{' '}
                          {patient.rejectionReason}
                        </span>
                      </div>
                    )}

                    {patient.assignedPlanNotes && (
                      <div className="pt-2 border-t border-slate-200 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">Plan Notes:</span>{' '}
                        {patient.assignedPlanNotes}
                      </div>
                    )}

                    {(patient.followUpTasks?.length ?? 0) > 0 && (
                      <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="text-slate-700">
                          <span className="font-semibold text-slate-900">
                            Assigned Follow-Up Tasks ({patient.followUpTasks!.length}):
                          </span>{' '}
                          {patient.followUpTasks!
                            .map((t) => `${t.category} (${t.status})`)
                            .join(' · ')}
                        </div>
                        {onOpenFollowUps && (
                          <button
                            type="button"
                            onClick={onOpenFollowUps}
                            className="font-semibold text-teal-800 hover:text-teal-950 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Manage in Follow-Ups
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {patient.reviewStatus !== 'Approved' && (
                      <button
                        type="button"
                        onClick={() => handleQuickApprove(patient)}
                        className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve Plan</span>
                      </button>
                    )}

                    {patient.reviewStatus !== 'Rejected' && (
                      <button
                        type="button"
                        onClick={() => setModalState({ patient, focus: 'reject' })}
                        className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject Plan</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setModalState({ patient, focus: 'approve' })}
                      className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5 text-slate-500" />
                      <span>Edit Assigned Plan</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectPatient(patient.id)}
                      className="h-8 px-3 inline-flex items-center gap-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Open Chart</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {modalState && (
        <AssignCarePlanModal
          patient={modalState.patient}
          staffName={staffName}
          initialFocus={modalState.focus}
          onClose={() => setModalState(null)}
          onSavePlan={(updated, outcome) => {
            onUpdatePatient(updated);
            setModalState(null);
            setNotice(
              outcome === 'Approved'
                ? `Care plan approved for ${updated.name}.`
                : outcome === 'Rejected'
                  ? `Care plan marked Rejected for ${updated.name}.`
                  : `Care plan saved to Pending Reviews for ${updated.name}.`
            );
          }}
        />
      )}
    </div>
  );
}
