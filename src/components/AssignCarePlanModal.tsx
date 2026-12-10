import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardCheck,
  ListChecks,
  Plus,
  X,
  XCircle,
} from 'lucide-react';
import type {
  FollowUpTaskCategory,
  FollowUpTaskStatus,
  InterventionItem,
  PatientFollowUpTask,
  PatientRecord,
  ReviewStatus,
} from '../types/clinical.ts';

interface AssignCarePlanModalProps {
  patient: PatientRecord;
  staffName: string;
  initialFocus?: 'approve' | 'reject';
  onClose: () => void;
  onSavePlan: (updated: PatientRecord, outcome: ReviewStatus) => void;
}

export function getDefaultPlanTitle(patient: PatientRecord): string {
  if (patient.assignedPlanTitle?.trim()) return patient.assignedPlanTitle;
  if (patient.riskTier === 'High') {
    return `High-Risk 48-Hour Intensive ${patient.department} Care Plan`;
  }
  if (patient.riskTier === 'Moderate') {
    return `7-Day ${patient.department} Recovery & Adherence Plan`;
  }
  return `14-Day Routine ${patient.department} Home Recovery Plan`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface SelectableFollowUpOption {
  category: FollowUpTaskCategory;
  checked: boolean;
  title: string;
  dueDate: string;
  status: FollowUpTaskStatus;
  existingId?: string;
}

export function buildFollowUpDraftOptions(
  patient: PatientRecord
): SelectableFollowUpOption[] {
  const existing = patient.followUpTasks || [];

  const findByCategory = (cat: FollowUpTaskCategory) =>
    existing.find((t) => t.category === cat);

  const apptExisting = findByCategory('Booking Appointment');
  const callExisting = findByCategory('Follow-Up Call');
  const remExisting = findByCategory('Medication Reminder');
  const labExisting = findByCategory('Lab Test & Vitals Check');
  const nurseExisting = findByCategory('Home Nurse Visit');
  const dietExisting = findByCategory('Diet & Lifestyle Counseling');
  const caregiverExisting = findByCategory('Caregiver Teach-Back');

  const callOffset = patient.riskTier === 'High' ? 2 : patient.riskTier === 'Moderate' ? 5 : 7;

  return [
    {
      category: 'Booking Appointment',
      checked: Boolean(apptExisting),
      title:
        apptExisting?.title ||
        `Book ${patient.department} clinic appointment (${patient.appointment.doctorName})`,
      dueDate: apptExisting?.dueDate || patient.appointment.date || addDaysIso(2),
      status: apptExisting?.status || 'Pending',
      existingId: apptExisting?.id,
    },
    {
      category: 'Follow-Up Call',
      checked: Boolean(callExisting),
      title:
        callExisting?.title ||
        `Post-discharge nurse follow-up call (${patient.preferredLanguage})`,
      dueDate: callExisting?.dueDate || addDaysIso(callOffset),
      status: callExisting?.status || 'Pending',
      existingId: callExisting?.id,
    },
    {
      category: 'Medication Reminder',
      checked: Boolean(remExisting),
      title:
        remExisting?.title ||
        `Send daily tablet & voice reminders (${patient.preferredLanguage} · ${patient.phone})`,
      dueDate: remExisting?.dueDate || addDaysIso(1),
      status: remExisting?.status || 'Pending',
      existingId: remExisting?.id,
    },
    {
      category: 'Lab Test & Vitals Check',
      checked: Boolean(labExisting),
      title:
        labExisting?.title ||
        `Schedule ${patient.department} lab test & blood pressure check`,
      dueDate: labExisting?.dueDate || addDaysIso(4),
      status: labExisting?.status || 'Pending',
      existingId: labExisting?.id,
    },
    {
      category: 'Home Nurse Visit',
      checked: Boolean(nurseExisting),
      title:
        nurseExisting?.title ||
        `Arrange home nurse visit for vitals & recovery check`,
      dueDate: nurseExisting?.dueDate || addDaysIso(3),
      status: nurseExisting?.status || 'Pending',
      existingId: nurseExisting?.id,
    },
    {
      category: 'Diet & Lifestyle Counseling',
      checked: Boolean(dietExisting),
      title:
        dietExisting?.title ||
        `Share ${patient.preferredLanguage} diet, hydration & home activity plan`,
      dueDate: dietExisting?.dueDate || addDaysIso(2),
      status: dietExisting?.status || 'Pending',
      existingId: dietExisting?.id,
    },
    {
      category: 'Caregiver Teach-Back',
      checked: Boolean(caregiverExisting),
      title:
        caregiverExisting?.title ||
        `Confirm family caregiver understands warning signs & daily medicines`,
      dueDate: caregiverExisting?.dueDate || addDaysIso(1),
      status: caregiverExisting?.status || 'Pending',
      existingId: caregiverExisting?.id,
    },
  ];
}

function getPlanTemplates(patient: PatientRecord): Array<{
  label: string;
  title: string;
  items: InterventionItem[];
}> {
  const ts = Date.now();
  return [
    {
      label: 'High-Risk 48-Hr Intensive',
      title: `High-Risk 48-Hour Intensive ${patient.department} Care Plan`,
      items: [
        {
          id: `plan-${ts}-1`,
          title: `Urgent 48-Hour ${patient.department} Clinic Check-Up`,
          timeframe: 'Within 48 hours',
          approved: true,
        },
        {
          id: `plan-${ts}-2`,
          title: `Daily Voice & Picture Tablet Reminders (${patient.preferredLanguage})`,
          timeframe: 'Daily Morning & Night',
          approved: true,
        },
        {
          id: `plan-${ts}-3`,
          title: 'Nurse Tele-Monitoring & Caregiver Teach-Back Call',
          timeframe: 'Day 2 & Day 7',
          approved: true,
        },
      ],
    },
    {
      label: '7-Day Moderate Follow-Up',
      title: `7-Day ${patient.department} Recovery & Adherence Plan`,
      items: [
        {
          id: `plan-${ts}-4`,
          title: `7-Day ${patient.department} Follow-Up Visit`,
          timeframe: 'Within 7 days',
          approved: true,
        },
        {
          id: `plan-${ts}-5`,
          title: `Daily Phone Medicine Reminders (${patient.preferredLanguage})`,
          timeframe: 'Daily',
          approved: true,
        },
      ],
    },
    {
      label: '14-Day Routine Home Care',
      title: `14-Day Routine ${patient.department} Home Recovery Plan`,
      items: [
        {
          id: `plan-${ts}-6`,
          title: `Routine 14-Day ${patient.department} Check-In`,
          timeframe: 'Within 14 days',
          approved: true,
        },
        {
          id: `plan-${ts}-7`,
          title: `Plain-Language Home Care Sheet (${patient.preferredLanguage})`,
          timeframe: 'At discharge',
          approved: true,
        },
      ],
    },
  ];
}

const REJECT_REASON_PRESETS = [
  'Follow-up plan not needed — patient is stable',
  'Duplicate or superseded by an updated care plan',
  'Requires revised medication or specialist reassessment first',
];

export default function AssignCarePlanModal({
  patient,
  staffName,
  initialFocus = 'approve',
  onClose,
  onSavePlan,
}: AssignCarePlanModalProps) {
  const [planTitle, setPlanTitle] = useState(() => getDefaultPlanTitle(patient));
  const [coordinator, setCoordinator] = useState(
    () => patient.assignedCoordinator || patient.appointment.doctorName || staffName
  );
  const [interventions, setInterventions] = useState<InterventionItem[]>(() =>
    patient.interventions.length > 0
      ? patient.interventions.map((i) => ({ ...i }))
      : getPlanTemplates(patient)[0].items
  );
  const [followUpDrafts, setFollowUpDrafts] = useState<SelectableFollowUpOption[]>(() =>
    buildFollowUpDraftOptions(patient)
  );
  const [customFollowUpTitle, setCustomFollowUpTitle] = useState('');
  const [customFollowUpDue, setCustomFollowUpDue] = useState(() => addDaysIso(3));
  const [extraCustomTasks, setExtraCustomTasks] = useState<PatientFollowUpTask[]>(() =>
    (patient.followUpTasks || []).filter((t) => t.category === 'Other Care Task')
  );

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskTimeframe, setNewTaskTimeframe] = useState('Within 48 hours');
  const [planNotes, setPlanNotes] = useState(
    () =>
      (initialFocus === 'reject' ? patient.rejectionReason : patient.assignedPlanNotes) ||
      patient.assignedPlanNotes ||
      ''
  );
  const [clearTasksOnReject, setClearTasksOnReject] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const notesInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (initialFocus === 'reject') {
      notesInputRef.current?.focus();
    }
  }, [initialFocus]);

  const templates = getPlanTemplates(patient);

  function toggleIntervention(id: string) {
    setInterventions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, approved: !item.approved } : item))
    );
  }

  function handleAddCustomTask() {
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    setInterventions((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        title: trimmed,
        timeframe: newTaskTimeframe.trim() || 'Ongoing',
        approved: true,
      },
    ]);
    setNewTaskTitle('');
  }

  function updateDraft(
    category: FollowUpTaskCategory,
    patch: Partial<SelectableFollowUpOption>
  ) {
    setFollowUpDrafts((prev) =>
      prev.map((item) => (item.category === category ? { ...item, ...patch } : item))
    );
  }

  function handleAddExtraFollowUp() {
    const trimmed = customFollowUpTitle.trim();
    if (!trimmed) return;
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    setExtraCustomTasks((prev) => [
      ...prev,
      {
        id: `fu-custom-${Date.now()}`,
        category: 'Other Care Task',
        title: trimmed,
        dueDate: customFollowUpDue || addDaysIso(3),
        assignedTo: coordinator.trim() || staffName,
        status: 'Pending',
        createdAt: timestamp,
      },
    ]);
    setCustomFollowUpTitle('');
  }

  function handleCommit(outcome: ReviewStatus) {
    const cleanTitle = planTitle.trim() || getDefaultPlanTitle(patient);

    if (outcome === 'Approved') {
      const activeTasks = interventions.filter((i) => i.approved);
      if (activeTasks.length === 0) {
        setError('Select at least one care plan goal before approving.');
        return;
      }
    }

    const timestamp = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const resolvedCoordinator = coordinator.trim() || staffName;
    const assignedFollowUps: PatientFollowUpTask[] = [
      ...followUpDrafts
        .filter((d) => d.checked)
        .map((d, idx) => {
          const prior = (patient.followUpTasks || []).find(
            (t) => t.id === d.existingId || t.category === d.category
          );
          return {
            id: prior?.id || `fu-${patient.id}-${idx}-${Date.now()}`,
            category: d.category,
            title: d.title.trim() || d.category,
            dueDate: d.dueDate || addDaysIso(2),
            timeLabel: prior?.timeLabel,
            assignedTo: resolvedCoordinator,
            status: d.status,
            notes: prior?.notes,
            createdAt: prior?.createdAt || timestamp,
            updatedAt: timestamp,
          };
        }),
      ...extraCustomTasks,
    ];

    const finalFollowUpTasks =
      outcome === 'Rejected' && clearTasksOnReject
        ? assignedFollowUps.filter((t) => t.status === 'Completed')
        : assignedFollowUps;

    const finalRejectionReason =
      outcome === 'Rejected'
        ? planNotes.trim() || 'Follow-up plan not needed after clinical review.'
        : undefined;

    const updated: PatientRecord = {
      ...patient,
      assignedPlanTitle: cleanTitle,
      assignedCoordinator: resolvedCoordinator,
      assignedPlanNotes: outcome === 'Rejected' ? patient.assignedPlanNotes : planNotes.trim(),
      rejectionReason: finalRejectionReason,
      interventions,
      followUpTasks: finalFollowUpTasks,
      reviewStatus: outcome,
      reviewedBy:
        outcome === 'Approved' || outcome === 'Rejected'
          ? staffName
          : patient.reviewedBy,
      reviewedAt:
        outcome === 'Approved' || outcome === 'Rejected'
          ? timestamp
          : patient.reviewedAt,
    };

    onSavePlan(updated, outcome);
  }

  const riskColor =
    patient.riskTier === 'High'
      ? 'text-red-700'
      : patient.riskTier === 'Moderate'
        ? 'text-amber-700'
        : 'text-emerald-700';

  const checkedFollowUpCount =
    followUpDrafts.filter((d) => d.checked).length + extraCustomTasks.length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-plan-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-lg flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 id="assign-plan-title" className="text-base font-semibold text-slate-950">
              {initialFocus === 'reject'
                ? 'Reject or Revise Follow-Up Care Plan'
                : 'Assign & Review Care Plan'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {patient.name} · {patient.department} ·{' '}
              <span className={`font-semibold ${riskColor}`}>
                {patient.riskScore}% {patient.riskTier} Risk
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close care plan dialog"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Rejection Panel Shown Prominently at Top When Rejecting */}
          {initialFocus === 'reject' && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-3">
              <div className="flex items-start gap-2 text-xs text-red-900">
                <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Rejecting Unnecessary or Outdated Plan</div>
                  <p className="mt-0.5 text-red-800">
                    Select a quick reason or type a note below, then click <strong>Reject Plan</strong>.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {REJECT_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPlanNotes(preset)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                      planNotes === preset
                        ? 'bg-red-700 text-white border-red-700'
                        : 'bg-white text-red-800 border-red-200 hover:bg-red-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <textarea
                ref={notesInputRef}
                rows={2}
                value={planNotes}
                onChange={(e) => {
                  setPlanNotes(e.target.value);
                  setError(null);
                }}
                placeholder="Optional reason for rejecting this follow-up plan..."
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-red-200 rounded-md focus:outline-none focus:border-red-500"
              />

              <label className="flex items-center gap-2 text-xs text-red-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearTasksOnReject}
                  onChange={(e) => setClearTasksOnReject(e.target.checked)}
                  className="w-3.5 h-3.5 accent-red-700 rounded cursor-pointer"
                />
                <span>Remove uncompleted follow-up tasks linked to this rejected plan</span>
              </label>
            </div>
          )}

          {initialFocus !== 'reject' && patient.riskTier === 'High' && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">High-Risk Priority Patient:</span> Assign and
                approve an intensive 48-hour follow-up plan and manually check the follow-up tasks
                needed below.
              </div>
            </div>
          )}

          {/* Quick Templates */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-800">
              Recommended Plan Templates
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {templates.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setPlanTitle(tpl.title);
                    setInterventions(tpl.items);
                    setError(null);
                  }}
                  className="h-8 px-3 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-teal-50 hover:text-teal-900 border border-slate-200 hover:border-teal-200 rounded-md whitespace-nowrap cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Plan Title & Coordinator */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="plan-title-input"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Assigned Care Plan Name
              </label>
              <input
                id="plan-title-input"
                type="text"
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label
                htmlFor="plan-coord-input"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Assigned Doctor / Coordinator
              </label>
              <input
                id="plan-coord-input"
                type="text"
                value={coordinator}
                onChange={(e) => setCoordinator(e.target.value)}
                className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          {/* Care Plan Checklist Items */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              Care Plan Goals ({interventions.filter((i) => i.approved).length} selected)
            </div>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {interventions.map((item) => (
                <label
                  key={item.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={item.approved}
                      onChange={() => toggleIntervention(item.id)}
                      className="w-4 h-4 accent-teal-700 rounded cursor-pointer shrink-0"
                    />
                    <span
                      className={
                        item.approved ? 'font-medium text-slate-900' : 'text-slate-400 line-through'
                      }
                    >
                      {item.title}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                    {item.timeframe}
                  </span>
                </label>
              ))}
            </div>

            {/* Add Custom Care Goal */}
            <div className="pt-1 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add another care goal (e.g., Weekly blood sugar check)..."
                className="flex-1 h-8 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
              <input
                type="text"
                value={newTaskTimeframe}
                onChange={(e) => setNewTaskTimeframe(e.target.value)}
                placeholder="Timeframe"
                className="sm:w-36 h-8 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
              <button
                type="button"
                onClick={handleAddCustomTask}
                disabled={!newTaskTitle.trim()}
                className="h-8 px-3 inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Goal</span>
              </button>
            </div>
          </div>

          {/* Manual Follow-Up Task Assignment (Showcased in Follow-Ups Tab) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <ListChecks className="w-4 h-4 text-teal-700 shrink-0" />
                <span>
                  Assign Follow-Up Tasks for Follow-Ups Tab ({checkedFollowUpCount} checked)
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                Manually check tasks needed for {patient.name}
              </span>
            </div>

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
              {followUpDrafts.map((draft) => (
                <div key={draft.category} className="p-3 space-y-2.5">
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
                      <div className="text-xs font-semibold text-slate-900">
                        {draft.category}
                      </div>
                      <div className="text-[11px] text-slate-500">{draft.title}</div>
                    </div>
                  </label>

                  {draft.checked && (
                    <div className="pl-6 grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        aria-label={`${draft.category} task description`}
                        value={draft.title}
                        onChange={(e) =>
                          updateDraft(draft.category, { title: e.target.value })
                        }
                        className="sm:col-span-6 h-8 px-2.5 text-xs text-slate-900 bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                      />
                      <input
                        type="date"
                        aria-label={`${draft.category} due date`}
                        value={draft.dueDate}
                        onChange={(e) =>
                          updateDraft(draft.category, { dueDate: e.target.value })
                        }
                        className="sm:col-span-3 h-8 px-2 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                      />
                      <select
                        aria-label={`${draft.category} task status`}
                        value={draft.status}
                        onChange={(e) =>
                          updateDraft(draft.category, {
                            status: e.target.value as FollowUpTaskStatus,
                          })
                        }
                        className="sm:col-span-3 h-8 px-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded focus:outline-none focus:border-teal-600"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {extraCustomTasks.length > 0 && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {extraCustomTasks.map((ct) => (
                  <div
                    key={ct.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-medium text-slate-800">
                      {ct.title} · <span className="font-mono text-slate-500">{ct.dueDate}</span> ·{' '}
                      {ct.status}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setExtraCustomTasks((prev) => prev.filter((item) => item.id !== ct.id))
                      }
                      className="text-red-700 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customFollowUpTitle}
                onChange={(e) => setCustomFollowUpTitle(e.target.value)}
                placeholder="Optional custom follow-up task..."
                className="flex-1 h-8 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
              <input
                type="date"
                value={customFollowUpDue}
                onChange={(e) => setCustomFollowUpDue(e.target.value)}
                className="sm:w-36 h-8 px-2 font-mono text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
              <button
                type="button"
                onClick={handleAddExtraFollowUp}
                disabled={!customFollowUpTitle.trim()}
                className="h-8 px-3 inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Task</span>
              </button>
            </div>
          </div>

          {/* Review Note (when not already shown in top reject panel) */}
          {initialFocus !== 'reject' && (
            <div>
              <label
                htmlFor="plan-notes-input"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Care Plan Notes (or optional reason if rejecting)
              </label>
              <textarea
                id="plan-notes-input"
                ref={notesInputRef}
                rows={2}
                value={planNotes}
                onChange={(e) => {
                  setPlanNotes(e.target.value);
                  setError(null);
                }}
                placeholder="Optional instructions for nurses, caregivers, or the review log..."
                className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
              />
            </div>
          )}
        </div>

        {/* Error banner kept outside scroll area so it is always visible */}
        {error && (
          <div
            role="alert"
            className="mx-6 mb-2 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2 shrink-0"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => handleCommit('Rejected')}
            className={`h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
              initialFocus === 'reject'
                ? 'text-white bg-red-700 hover:bg-red-800'
                : 'text-red-700 bg-white hover:bg-red-50 border border-red-200'
            }`}
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Reject Plan</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCommit('Pending Review')}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Save to Pending Review</span>
            </button>
            <button
              type="button"
              onClick={() => handleCommit('Approved')}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Approve Plan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
