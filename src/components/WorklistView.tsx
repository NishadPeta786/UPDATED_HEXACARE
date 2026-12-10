import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Pencil,
  Search,
  XCircle,
} from 'lucide-react';
import type { Department, PatientRecord, RiskTier } from '../types/clinical.ts';
import AssignCarePlanModal from './AssignCarePlanModal.tsx';
import EditPatientModal from './EditPatientModal.tsx';

interface WorklistViewProps {
  patients: PatientRecord[];
  staffName: string;
  onSelectPatient: (patientId: string) => void;
  onUpdatePatient: (updated: PatientRecord) => void;
  onNavigateIngest: () => void;
  onOpenCareReview?: () => void;
  onOpenFollowUps?: () => void;
}

const RISK_FILTERS: Array<'All' | RiskTier> = ['All', 'High', 'Moderate', 'Low'];
const DEPARTMENTS: Array<'All' | Department> = [
  'All',
  'Endocrinology',
  'Cardiology',
  'Pulmonology',
  'Nephrology',
  'Internal Medicine',
  'Orthopedics',
];

function getRiskTextClass(tier: RiskTier): string {
  if (tier === 'High') return 'text-red-700';
  if (tier === 'Moderate') return 'text-amber-700';
  return 'text-emerald-700';
}

function getRiskBarClass(tier: RiskTier): string {
  if (tier === 'High') return 'bg-red-600';
  if (tier === 'Moderate') return 'bg-amber-500';
  return 'bg-emerald-600';
}

export default function WorklistView({
  patients,
  staffName,
  onSelectPatient,
  onUpdatePatient,
  onNavigateIngest,
  onOpenCareReview,
  onOpenFollowUps,
}: WorklistViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskTier>('All');
  const [departmentFilter, setDepartmentFilter] = useState<'All' | Department>('All');
  const [editingPatient, setEditingPatient] = useState<PatientRecord | null>(null);
  const [planningPatient, setPlanningPatient] = useState<PatientRecord | null>(null);
  const [editNotice, setEditNotice] = useState<string | null>(null);

  const summary = useMemo(() => {
    const highRisk = patients.filter((p) => p.riskTier === 'High').length;
    const moderateRisk = patients.filter((p) => p.riskTier === 'Moderate').length;
    const booked = patients.filter((p) => p.appointment.status === 'Booked & Sent').length;
    return {
      total: patients.length,
      highRisk,
      moderateRisk,
      booked,
    };
  }, [patients]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patients
      .filter((p) => {
        if (riskFilter !== 'All' && p.riskTier !== riskFilter) return false;
        if (departmentFilter !== 'All' && p.department !== departmentFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.department.toLowerCase().includes(q) ||
          p.primaryDiagnosis.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.riskScore - a.riskScore);
  }, [patients, searchQuery, riskFilter, departmentFilter]);

  return (
    <div className="space-y-6">
      {/* Compact 4-Stat Overview */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 divide-x divide-slate-200">
        <div className="p-5 hover:bg-slate-50/80 transition-colors">
          <div className="text-xs font-bold text-slate-600">All Patients</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-950">
            {summary.total}
          </div>
        </div>
        <div className="p-5 hover:bg-rose-50/50 transition-colors">
          <div className="text-xs font-bold text-rose-700">High Return Risk</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-rose-700">
            {summary.highRisk}
          </div>
        </div>
        <div className="p-5 hover:bg-amber-50/50 transition-colors">
          <div className="text-xs font-bold text-amber-700">Moderate Risk</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {summary.moderateRisk}
          </div>
        </div>
        <div className="p-5 hover:bg-teal-50/50 transition-colors">
          <div className="text-xs font-bold text-teal-700">Appointments Booked</div>
          <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-700">
            {summary.booked}/{summary.total}
          </div>
        </div>
      </section>

      {editNotice && (
        <div className="px-4 py-3 bg-teal-50 border border-teal-200 rounded-lg text-xs font-medium text-teal-900 flex flex-wrap items-center justify-between gap-3">
          <span>{editNotice}</span>
          <div className="flex items-center gap-3 shrink-0">
            {onOpenCareReview && (
              <button
                type="button"
                onClick={onOpenCareReview}
                className="font-semibold text-teal-800 hover:text-teal-950 underline whitespace-nowrap cursor-pointer"
              >
                Open Care Review
              </button>
            )}
            {onOpenFollowUps && (
              <button
                type="button"
                onClick={onOpenFollowUps}
                className="font-semibold text-teal-800 hover:text-teal-950 underline whitespace-nowrap cursor-pointer"
              >
                Open Follow-Ups
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditNotice(null)}
              className="text-teal-700 hover:text-teal-950 whitespace-nowrap cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Clean Patient Directory */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-base font-bold text-slate-950">
              All <span className="text-teal-700">Patients</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any patient row to inspect their full health details, stay duration, return risk, and reminders
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg"
              role="group"
              aria-label="Filter by risk tier"
            >
              {RISK_FILTERS.map((tier) => {
                const active = riskFilter === tier;
                const styleClass =
                  tier === 'High'
                    ? active
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-rose-700 hover:bg-rose-100'
                    : tier === 'Moderate'
                      ? active
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-amber-700 hover:bg-amber-100'
                      : tier === 'Low'
                        ? active
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-emerald-700 hover:bg-emerald-100'
                        : active
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-200';
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setRiskFilter(tier)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer ${styleClass}`}
                  >
                    {tier}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value as 'All' | Department)}
              className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept === 'All' ? 'All Departments' : dept}
                </option>
              ))}
            </select>

            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search patient name or department..."
                className="w-full h-9 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        </div>

        {filteredPatients.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="text-sm font-medium text-slate-900">No matching patients found</p>
            <p className="mt-1 text-xs text-slate-500">
              Try a different search term or add a new patient record.
            </p>
            <button
              type="button"
              onClick={onNavigateIngest}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
            >
              Add New Patient
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-teal-50/60 text-xs font-bold text-teal-950">
                  <th className="py-3.5 pl-6 pr-4">Patient Name &amp; Condition</th>
                  <th className="py-3.5 px-4">Department</th>
                  <th className="py-3.5 px-4 text-right">Return Risk</th>
                  <th className="py-3.5 pl-4 pr-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredPatients.map((patient) => (
                  <tr
                    key={patient.id}
                    onClick={() => onSelectPatient(patient.id)}
                    className="hover:bg-teal-50/90 hover:ring-1 hover:ring-inset hover:ring-teal-300 transition-all duration-150 cursor-pointer group"
                  >
                    <td className="py-4 pl-6 pr-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectPatient(patient.id);
                        }}
                        className="font-bold text-teal-800 group-hover:text-teal-950 underline decoration-teal-700/35 group-hover:decoration-teal-800 underline-offset-4 cursor-pointer text-left"
                      >
                        {patient.name}
                      </button>
                      <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span>
                          {patient.primaryDiagnosis} · {patient.healthSeverity}
                          {patient.medicationResponse && patient.medicationResponse !== 'Baseline'
                            ? ` · ${patient.medicationResponse}`
                            : ''}
                        </span>
                        <span>·</span>
                        {patient.reviewStatus === 'Approved' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Plan Approved</span>
                          </span>
                        ) : patient.reviewStatus === 'Rejected' ? (
                          <span className="inline-flex items-center gap-1 font-medium text-red-700">
                            <XCircle className="w-3 h-3 shrink-0" />
                            <span>Plan Rejected</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>
                              {patient.reviewStatus === 'Flagged'
                                ? 'Flagged · Pending Plan'
                                : 'Pending Plan Review'}
                            </span>
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-4 px-4 text-slate-600 whitespace-nowrap">
                      {patient.department}
                    </td>

                    <td className="py-4 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-3">
                        <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden hidden sm:block">
                          <div
                            className={`h-full rounded-full ${getRiskBarClass(patient.riskTier)}`}
                            style={{ width: `${patient.riskScore}%` }}
                          />
                        </div>
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${getRiskTextClass(
                            patient.riskTier
                          )}`}
                        >
                          {patient.riskScore}%
                        </span>
                        <span
                          className={`text-xs font-medium w-16 text-left ${getRiskTextClass(
                            patient.riskTier
                          )}`}
                        >
                          {patient.riskTier}
                        </span>
                      </div>
                    </td>

                    <td className="py-4 pl-4 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPlanningPatient(patient);
                          }}
                          className={`h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            patient.riskTier === 'High' && patient.reviewStatus !== 'Approved'
                              ? 'text-white bg-teal-700 hover:bg-teal-800 border-teal-700'
                              : 'text-slate-700 bg-white hover:bg-slate-100 border-slate-200'
                          }`}
                        >
                          <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {patient.reviewStatus === 'Approved'
                              ? 'Review Plan'
                              : 'Assign Plan'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingPatient(patient);
                          }}
                          className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-slate-500" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPatient(patient.id);
                          }}
                          className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>Open</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editingPatient && (
        <EditPatientModal
          patient={editingPatient}
          staffName={staffName}
          onClose={() => setEditingPatient(null)}
          onSave={(updated) => {
            onUpdatePatient(updated);
            setEditingPatient(null);
            setEditNotice(
              `Updated ${updated.name} — Return Risk is now ${updated.riskScore}% (${updated.riskTier} Risk).`
            );
          }}
        />
      )}

      {planningPatient && (
        <AssignCarePlanModal
          patient={planningPatient}
          staffName={staffName}
          onClose={() => setPlanningPatient(null)}
          onSavePlan={(updated, outcome) => {
            onUpdatePatient(updated);
            setPlanningPatient(null);
            setEditNotice(
              outcome === 'Approved'
                ? `Assigned & approved care plan for ${updated.name} — now listed under Approved Plans in Care Review.`
                : outcome === 'Rejected'
                  ? `Care plan marked Rejected for ${updated.name} — visible in Care Review.`
                  : `Care plan saved to Pending Reviews for ${updated.name}.`
            );
          }}
        />
      )}
    </div>
  );
}
