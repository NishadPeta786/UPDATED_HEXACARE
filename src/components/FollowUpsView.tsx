import { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarCheck,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FlaskConical,
  Home,
  ListChecks,
  PhoneCall,
  Plus,
  Search,
  Trash2,
  Users,
  Utensils,
  XCircle,
} from 'lucide-react';
import type {
  FollowUpTaskCategory,
  FollowUpTaskStatus,
  PatientFollowUpTask,
  PatientRecord,
  RiskTier,
} from '../types/clinical.ts';
import AssignCarePlanModal, {
  buildFollowUpDraftOptions,
  getDefaultPlanTitle,
  type SelectableFollowUpOption,
} from './AssignCarePlanModal.tsx';

interface FollowUpsViewProps {
  patients: PatientRecord[];
  staffName: string;
  onSelectPatient: (patientId: string) => void;
  onUpdatePatient: (updated: PatientRecord) => void;
}

type StatusTab = 'all' | 'Pending' | 'Scheduled' | 'Completed';

interface FlattenedTask {
  patient: PatientRecord;
  task: PatientFollowUpTask;
}

function getRiskTextClass(tier: RiskTier): string {
  if (tier === 'High') return 'text-red-700';
  if (tier === 'Moderate') return 'text-amber-700';
  return 'text-emerald-700';
}

function CategoryIcon({ category }: { category: FollowUpTaskCategory }) {
  if (category === 'Booking Appointment') {
    return <CalendarCheck className="w-4 h-4 text-teal-700 shrink-0" />;
  }
  if (category === 'Follow-Up Call') {
    return <PhoneCall className="w-4 h-4 text-sky-700 shrink-0" />;
  }
  if (category === 'Medication Reminder') {
    return <BellRing className="w-4 h-4 text-amber-700 shrink-0" />;
  }
  if (category === 'Lab Test & Vitals Check') {
    return <FlaskConical className="w-4 h-4 text-indigo-700 shrink-0" />;
  }
  if (category === 'Home Nurse Visit') {
    return <Home className="w-4 h-4 text-emerald-700 shrink-0" />;
  }
  if (category === 'Diet & Lifestyle Counseling') {
    return <Utensils className="w-4 h-4 text-orange-700 shrink-0" />;
  }
  if (category === 'Caregiver Teach-Back') {
    return <Users className="w-4 h-4 text-purple-700 shrink-0" />;
  }
  return <ClipboardCheck className="w-4 h-4 text-slate-600 shrink-0" />;
}

export default function FollowUpsView({
  patients,
  staffName,
  onSelectPatient,
  onUpdatePatient,
}: FollowUpsViewProps) {
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    () => patients[0]?.id ?? ''
  );

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) ?? patients[0],
    [patients, selectedPatientId]
  );

  const [draftOptions, setDraftOptions] = useState<SelectableFollowUpOption[]>(() =>
    selectedPatient ? buildFollowUpDraftOptions(selectedPatient) : []
  );
  const [customTitle, setCustomTitle] = useState('');
  const [customDueDate, setCustomDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [customStatus, setCustomStatus] = useState<FollowUpTaskStatus>('Pending');

  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All' | FollowUpTaskCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [planModalPatient, setPlanModalPatient] = useState<{
    patient: PatientRecord;
    focus: 'approve' | 'reject';
  } | null>(null);

  function handleChangePatient(id: string) {
    setSelectedPatientId(id);
    const next = patients.find((p) => p.id === id);
    if (next) {
      setDraftOptions(buildFollowUpDraftOptions(next));
    }
  }

  function updateDraft(
    category: FollowUpTaskCategory,
    patch: Partial<SelectableFollowUpOption>
  ) {
    setDraftOptions((prev) =>
      prev.map((d) => (d.category === category ? { ...d, ...patch } : d))
    );
  }

  function handleAssignCheckedTasks(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPatient) return;

    const timestamp = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const coordinator =
      selectedPatient.assignedCoordinator ||
      selectedPatient.appointment.doctorName ||
      staffName;

    const existingCustomTasks = (selectedPatient.followUpTasks || []).filter(
      (t) => t.category === 'Other Care Task'
    );

    const newCustomTask: PatientFollowUpTask[] = customTitle.trim()
      ? [
          {
            id: `fu-custom-${Date.now()}`,
            category: 'Other Care Task',
            title: customTitle.trim(),
            dueDate: customDueDate,
            assignedTo: coordinator,
            status: customStatus,
            createdAt: timestamp,
            updatedAt: timestamp,
          },
        ]
      : [];

    const checkedStandardTasks: PatientFollowUpTask[] = draftOptions
      .filter((d) => d.checked)
      .map((d, idx) => {
        const prior = (selectedPatient.followUpTasks || []).find(
          (t) => t.id === d.existingId || t.category === d.category
        );
        return {
          id: prior?.id || `fu-${selectedPatient.id}-${idx}-${Date.now()}`,
          category: d.category,
          title: d.title.trim() || d.category,
          dueDate: d.dueDate,
          assignedTo: coordinator,
          status: d.status,
          createdAt: prior?.createdAt || timestamp,
          updatedAt: timestamp,
        };
      });

    const nextTasks = [
      ...checkedStandardTasks,
      ...existingCustomTasks,
      ...newCustomTask,
    ];

    const updatedPatient: PatientRecord = {
      ...selectedPatient,
      assignedPlanTitle: getDefaultPlanTitle(selectedPatient),
      assignedCoordinator: coordinator,
      followUpTasks: nextTasks,
    };

    onUpdatePatient(updatedPatient);
    setDraftOptions(buildFollowUpDraftOptions(updatedPatient));
    setCustomTitle('');
    setNotice(
      `Saved ${nextTasks.length} follow-up ${nextTasks.length === 1 ? 'task' : 'tasks'} for ${selectedPatient.name}.`
    );
  }

  function handleTaskStatusChange(
    patient: PatientRecord,
    taskId: string,
    newStatus: FollowUpTaskStatus
  ) {
    const timestamp = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const nextTasks = (patient.followUpTasks || []).map((t) =>
      t.id === taskId ? { ...t, status: newStatus, updatedAt: timestamp } : t
    );

    const updatedPatient: PatientRecord = {
      ...patient,
      followUpTasks: nextTasks,
    };
    onUpdatePatient(updatedPatient);
    if (selectedPatient && selectedPatient.id === patient.id) {
      setDraftOptions(buildFollowUpDraftOptions(updatedPatient));
    }
    setNotice(`Marked task as ${newStatus} for ${patient.name}.`);
  }

  function handleRemoveTask(patient: PatientRecord, taskId: string) {
    const nextTasks = (patient.followUpTasks || []).filter((t) => t.id !== taskId);
    const updatedPatient: PatientRecord = {
      ...patient,
      followUpTasks: nextTasks,
    };
    onUpdatePatient(updatedPatient);
    if (selectedPatient && selectedPatient.id === patient.id) {
      setDraftOptions(buildFollowUpDraftOptions(updatedPatient));
    }
    setNotice(`Removed follow-up task for ${patient.name}.`);
  }

  const allTasks = useMemo<FlattenedTask[]>(() => {
    const list: FlattenedTask[] = [];
    for (const patient of patients) {
      for (const task of patient.followUpTasks || []) {
        list.push({ patient, task });
      }
    }
    const statusOrder: Record<FollowUpTaskStatus, number> = {
      Pending: 0,
      Scheduled: 1,
      Completed: 2,
    };
    return list.sort((a, b) => {
      const sDiff = statusOrder[a.task.status] - statusOrder[b.task.status];
      if (sDiff !== 0) return sDiff;
      return b.patient.riskScore - a.patient.riskScore;
    });
  }, [patients]);

  const counts = useMemo(() => {
    const pending = allTasks.filter((item) => item.task.status === 'Pending').length;
    const scheduled = allTasks.filter((item) => item.task.status === 'Scheduled').length;
    const completed = allTasks.filter((item) => item.task.status === 'Completed').length;
    return {
      all: allTasks.length,
      pending,
      scheduled,
      completed,
    };
  }, [allTasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTasks.filter(({ patient, task }) => {
      if (statusTab !== 'all' && task.status !== statusTab) return false;
      if (categoryFilter !== 'All' && task.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        patient.name.toLowerCase().includes(q) ||
        task.title.toLowerCase().includes(q) ||
        task.category.toLowerCase().includes(q) ||
        task.assignedTo.toLowerCase().includes(q)
      );
    });
  }, [allTasks, statusTab, categoryFilter, searchQuery]);

  const checkedCount =
    draftOptions.filter((d) => d.checked).length + (customTitle.trim() ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-slate-950 tracking-tight">
          Patient Follow-Ups & Task Assignment
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          Manually check and assign post-discharge tasks (Appointments, Follow-Up Calls, Medication Reminders, Lab & Vitals, Home Nurse Visits, Diet Counseling, Caregiver Teach-Back) or reject plans that are not needed.
        </p>
      </div>

      {/* 4-Card Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusTab('all')}
          className={`text-left bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
            statusTab === 'all'
              ? 'border-teal-600 ring-1 ring-teal-600/20'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">All Assigned Tasks</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-950">
            {counts.all}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Across all patients</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab('Pending')}
          className={`text-left bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
            statusTab === 'Pending'
              ? 'border-amber-500 ring-1 ring-amber-500/20'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Pending Tasks</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-amber-700">
            {counts.pending}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Needs staff action</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab('Scheduled')}
          className={`text-left bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
            statusTab === 'Scheduled'
              ? 'border-teal-600 ring-1 ring-teal-600/20'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Scheduled Tasks</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-teal-700">
            {counts.scheduled}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Booked & active</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusTab('Completed')}
          className={`text-left bg-white border rounded-lg p-4 transition-colors cursor-pointer ${
            statusTab === 'Completed'
              ? 'border-emerald-600 ring-1 ring-emerald-600/20'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs font-medium text-slate-500">Completed Tasks</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {counts.completed}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Finished follow-ups</div>
        </button>
      </section>

      {notice && (
        <div className="px-4 py-3 bg-teal-50 border border-teal-200 rounded-lg text-xs font-medium text-teal-900 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-teal-700 hover:text-teal-950 whitespace-nowrap cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Two-Column Follow-Ups Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Assign Tasks to Selected Patient's Plan */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="pb-3 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-950 flex items-center gap-2">
              <ListChecks className="w-4 h-4 text-teal-700 shrink-0" />
              <span>Assign Tasks to Patient Plan</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Select a patient, review their plan, and manually check what tasks need to be assigned.
            </p>
          </div>

          <form onSubmit={handleAssignCheckedTasks} className="space-y-4">
            <div>
              <label
                htmlFor="fu-patient-select"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Select Patient
              </label>
              <select
                id="fu-patient-select"
                value={selectedPatient?.id ?? ''}
                onChange={(e) => handleChangePatient(e.target.value)}
                className="w-full h-9 px-3 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.riskScore}% {p.riskTier}
                  </option>
                ))}
              </select>
            </div>

            {selectedPatient && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Assigned Care Plan</span>
                  <span
                    className={`font-mono font-semibold ${getRiskTextClass(
                      selectedPatient.riskTier
                    )}`}
                  >
                    {selectedPatient.riskScore}% {selectedPatient.riskTier}
                  </span>
                </div>
                <div className="text-slate-700 font-medium">
                  {getDefaultPlanTitle(selectedPatient)}
                </div>
                <div className="text-[11px] text-slate-500">
                  Plan status:{' '}
                  <span
                    className={`font-semibold ${
                      selectedPatient.reviewStatus === 'Approved'
                        ? 'text-emerald-700'
                        : selectedPatient.reviewStatus === 'Rejected'
                          ? 'text-red-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {selectedPatient.reviewStatus}
                  </span>{' '}
                  · Coordinator:{' '}
                  {selectedPatient.assignedCoordinator ||
                    selectedPatient.appointment.doctorName}
                </div>
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  {selectedPatient.reviewStatus !== 'Rejected' && (
                    <button
                      type="button"
                      onClick={() =>
                        setPlanModalPatient({ patient: selectedPatient, focus: 'reject' })
                      }
                      className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-red-700 bg-white hover:bg-red-50 border border-red-200 rounded whitespace-nowrap cursor-pointer"
                    >
                      <XCircle className="w-3 h-3" />
                      <span>Reject Plan (Not Needed)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPlanModalPatient({ patient: selectedPatient, focus: 'approve' })
                    }
                    className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 bg-white hover:bg-teal-50 border border-slate-300 rounded whitespace-nowrap cursor-pointer"
                  >
                    <ClipboardCheck className="w-3 h-3" />
                    <span>Review Full Plan</span>
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                Check Tasks Needed for This Patient
              </div>

              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-[380px] overflow-y-auto">
                {draftOptions.map((draft) => (
                  <div key={draft.category} className="p-3 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.checked}
                        onChange={(e) =>
                          updateDraft(draft.category, { checked: e.target.checked })
                        }
                        className="mt-0.5 w-4 h-4 accent-teal-700 rounded cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                          <CategoryIcon category={draft.category} />
                          <span>{draft.category}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {draft.title}
                        </div>
                      </div>
                    </label>

                    {draft.checked && (
                      <div className="pl-6 space-y-2">
                        <input
                          type="text"
                          aria-label={`${draft.category} task title`}
                          value={draft.title}
                          onChange={(e) =>
                            updateDraft(draft.category, { title: e.target.value })
                          }
                          className="w-full h-8 px-2.5 text-xs text-slate-900 bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="date"
                            aria-label={`${draft.category} due date`}
                            value={draft.dueDate}
                            onChange={(e) =>
                              updateDraft(draft.category, { dueDate: e.target.value })
                            }
                            className="h-8 px-2 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                          />
                          <select
                            aria-label={`${draft.category} status`}
                            value={draft.status}
                            onChange={(e) =>
                              updateDraft(draft.category, {
                                status: e.target.value as FollowUpTaskStatus,
                              })
                            }
                            className="h-8 px-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Scheduled">Scheduled</option>
                            <option value="Completed">Completed</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Optional Custom Task */}
            <div className="space-y-2 pt-1">
              <label
                htmlFor="fu-custom-title"
                className="block text-xs font-medium text-slate-700"
              >
                Add Another Follow-Up Task (Optional)
              </label>
              <input
                id="fu-custom-title"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="e.g., Arrange physiotherapy or specialist clearance"
                className="w-full h-8 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
              {customTitle.trim() && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={customDueDate}
                    onChange={(e) => setCustomDueDate(e.target.value)}
                    className="h-8 px-2 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded"
                  />
                  <select
                    value={customStatus}
                    onChange={(e) =>
                      setCustomStatus(e.target.value as FollowUpTaskStatus)
                    }
                    className="h-8 px-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!selectedPatient}
              className="w-full h-9 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Follow-Up Tasks ({checkedCount} checked)</span>
            </button>
          </form>
        </section>

        {/* Right: Assigned Follow-Up Tasks Showcase (Pending, Scheduled, Completed) */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-950">
                  Assigned Follow-Up Tasks
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  All tasks manually checked and assigned across patients
                </p>
              </div>

              <div
                className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md"
                role="tablist"
                aria-label="Follow-up task status"
              >
                {(
                  [
                    { id: 'all', label: `All (${counts.all})` },
                    { id: 'Pending', label: `Pending (${counts.pending})` },
                    { id: 'Scheduled', label: `Scheduled (${counts.scheduled})` },
                    { id: 'Completed', label: `Completed (${counts.completed})` },
                  ] as Array<{ id: StatusTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={statusTab === tab.id}
                    onClick={() => setStatusTab(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      statusTab === tab.id
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                aria-label="Filter by task category"
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as 'All' | FollowUpTaskCategory)
                }
                className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
              >
                <option value="All">All Task Types</option>
                <option value="Booking Appointment">Booking Appointment</option>
                <option value="Follow-Up Call">Follow-Up Call</option>
                <option value="Medication Reminder">Medication Reminder</option>
                <option value="Lab Test & Vitals Check">Lab Test & Vitals Check</option>
                <option value="Home Nurse Visit">Home Nurse Visit</option>
                <option value="Diet & Lifestyle Counseling">Diet & Lifestyle Counseling</option>
                <option value="Caregiver Teach-Back">Caregiver Teach-Back</option>
                <option value="Other Care Task">Other Care Task</option>
              </select>

              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search patient name or task..."
                  className="w-full h-9 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-1.5">
              <p className="text-sm font-semibold text-slate-900">
                No follow-up tasks in this view
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Manually check any needed tasks on the left (or inside Assign Plan) and save to showcase tasks here under Pending, Scheduled, and Completed.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredTasks.map(({ patient, task }) => (
                <article key={task.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <CategoryIcon category={task.category} />
                        <span className="text-sm font-semibold text-slate-950">
                          {task.title}
                        </span>
                      </div>

                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectPatient(patient.id)}
                          className="font-semibold text-teal-800 hover:text-teal-950 hover:underline cursor-pointer"
                        >
                          {patient.name}
                        </button>
                        <span>·</span>
                        <span className={`font-semibold ${getRiskTextClass(patient.riskTier)}`}>
                          {patient.riskScore}% {patient.riskTier}
                        </span>
                        <span>·</span>
                        <span>{task.category}</span>
                      </div>

                      <div className="text-[11px] text-slate-500">
                        Plan: {getDefaultPlanTitle(patient)} ({patient.reviewStatus}) · Due{' '}
                        <span className="font-mono tabular-nums text-slate-700">
                          {task.dueDate}
                        </span>{' '}
                        · Assigned to {task.assignedTo}
                      </div>
                    </div>

                    {/* Status Indicator (Icon + Text, No Pill) */}
                    <div className="shrink-0">
                      {task.status === 'Completed' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Completed</span>
                        </span>
                      ) : task.status === 'Scheduled' ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                          <CalendarCheck className="w-3.5 h-3.5" />
                          <span>Scheduled</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Pending</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Lifecycle Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {task.status !== 'Scheduled' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleTaskStatusChange(patient, task.id, 'Scheduled')
                          }
                          className="h-7 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <CalendarCheck className="w-3 h-3" />
                          <span>Mark Scheduled</span>
                        </button>
                      )}
                      {task.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleTaskStatusChange(patient, task.id, 'Completed')
                          }
                          className="h-7 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          <span>Mark Completed</span>
                        </button>
                      )}
                      {task.status !== 'Pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleTaskStatusChange(patient, task.id, 'Pending')
                          }
                          className="h-7 px-2.5 inline-flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Clock className="w-3 h-3" />
                          <span>Move to Pending</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveTask(patient, task.id)}
                      className="h-7 px-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-700 rounded transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {planModalPatient && (
        <AssignCarePlanModal
          patient={planModalPatient.patient}
          staffName={staffName}
          initialFocus={planModalPatient.focus}
          onClose={() => setPlanModalPatient(null)}
          onSavePlan={(updated, outcome) => {
            onUpdatePatient(updated);
            if (selectedPatient && selectedPatient.id === updated.id) {
              setDraftOptions(buildFollowUpDraftOptions(updated));
            }
            setPlanModalPatient(null);
            setNotice(
              outcome === 'Rejected'
                ? `Care plan rejected for ${updated.name} — moved to Rejected Plans in Care Review.`
                : outcome === 'Approved'
                  ? `Care plan approved for ${updated.name}.`
                  : `Care plan updated for ${updated.name}.`
            );
          }}
        />
      )}
    </div>
  );
}
