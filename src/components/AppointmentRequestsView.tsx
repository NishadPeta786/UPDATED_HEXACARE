import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Hospital,
  Phone,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { parseApiResponse } from '../lib/http.ts';
import type { AppointmentRequestRecord, PatientRecord } from '../types/clinical.ts';

interface AppointmentRequestsViewProps {
  requests: AppointmentRequestRecord[];
  authToken: string;
  onSessionExpired: () => void;
  onUpdateRequest: (updated: AppointmentRequestRecord) => void;
  onPatientUpdated: (patient: PatientRecord) => void;
  onSelectPatient: (patientId: string) => void;
}

type RequestFilter = 'All' | 'Pending Staff Approval' | 'Approved & Booked' | 'Declined';

export default function AppointmentRequestsView({
  requests,
  authToken,
  onSessionExpired,
  onUpdateRequest,
  onPatientUpdated,
  onSelectPatient,
}: AppointmentRequestsViewProps) {
  const [filter, setFilter] = useState<RequestFilter>('Pending Staff Approval');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const counts = {
    All: requests.length,
    'Pending Staff Approval': requests.filter((r) => r.status === 'Pending Staff Approval').length,
    'Approved & Booked': requests.filter((r) => r.status === 'Approved & Booked').length,
    Declined: requests.filter((r) => r.status === 'Declined').length,
  };

  const filtered =
    filter === 'All' ? requests : requests.filter((r) => r.status === filter);

  async function handleDecision(requestId: string, decision: 'approve' | 'decline') {
    setErrorMsg(null);
    setBanner(null);
    setSubmittingId(requestId);
    try {
      const res = await fetch(
        `/api/appointment-requests/${encodeURIComponent(requestId)}/decision`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            decision,
            reviewNote: reviewNotes[requestId] || undefined,
          }),
        }
      );

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        request?: AppointmentRequestRecord;
        patient?: PatientRecord;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.request) {
        throw new Error(parsed.errorMessage || 'Unable to update appointment request.');
      }

      onUpdateRequest(parsed.data.request);
      if (parsed.data.patient) {
        onPatientUpdated(parsed.data.patient);
      }

      setBanner(
        decision === 'approve'
          ? `Approved & Booked appointment for ${parsed.data.request.patientName} with ${parsed.data.request.doctorName} on ${parsed.data.request.preferredDate}.`
          : `Declined appointment request for ${parsed.data.request.patientName}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Decision request failed.');
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
            Patient Appointment Requests
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review patient-submitted doctor and time-slot requests. Approving books the slot on their portal and updates their chart.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {(
          ['Pending Staff Approval', 'Approved & Booked', 'Declined', 'All'] as RequestFilter[]
        ).map((tab) => {
          const active = filter === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`h-9 px-3.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          );
        })}
      </div>

      {banner && (
        <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-md text-xs text-teal-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-2">
          <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-medium text-slate-900">
            No {filter === 'All' ? '' : filter.toLowerCase()} appointment requests
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            When a patient requests a doctor and flexible slot from their Patient Portal, it appears here immediately for Doctor or Nurse / Staff approval.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => {
            const isPending = req.status === 'Pending Staff Approval';
            const isApproved = req.status === 'Approved & Booked';
            const statusStyle = isApproved
              ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
              : isPending
                ? 'text-amber-700 bg-amber-50 border-amber-200'
                : 'text-red-700 bg-red-50 border-red-200';

            return (
              <div
                key={req.id}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectPatient(req.patientId)}
                        className="text-base font-semibold text-slate-950 hover:text-teal-700 cursor-pointer"
                      >
                        {req.patientName}
                      </button>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded border ${statusStyle}`}
                      >
                        {req.status}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-mono">{req.patientPhone}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Hospital className="w-3.5 h-3.5 text-teal-700" />
                        <span>{req.hospitalName}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Stethoscope className="w-3.5 h-3.5 text-teal-700" />
                        <span>
                          {req.doctorName} · {req.department}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 shrink-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <Calendar className="w-3.5 h-3.5 text-teal-700" />
                      <span>{req.preferredDate}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{req.preferredSlot}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {req.visitType} · Requested {req.createdAt}
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700">
                  <span className="font-medium text-slate-900">Patient Reason: </span>
                  {req.reason}
                </div>

                {isPending ? (
                  <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
                    <input
                      type="text"
                      value={reviewNotes[req.id] || ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional note to patient (e.g., bring fasting sugar report)"
                      className="flex-1 h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={submittingId === req.id}
                        onClick={() => handleDecision(req.id, 'approve')}
                        className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve & Book</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingId === req.id}
                        onClick={() => handleDecision(req.id, 'decline')}
                        className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-red-700 bg-white hover:bg-red-50 border border-red-200 disabled:opacity-60 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Decline</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <span>
                      Reviewed by <span className="font-medium text-slate-800">{req.reviewedBy || 'Care Team'}</span>
                      {req.reviewedAt ? ` on ${req.reviewedAt}` : ''}
                    </span>
                    {req.reviewNote && (
                      <span className="text-slate-700">Note: {req.reviewNote}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
