import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Loader2,
  MessageSquareText,
  Phone,
  RefreshCw,
  Send,
  Smartphone,
} from 'lucide-react';
import { NEARBY_HOSPITALS } from '../data/hospitalCatalog.ts';
import { parseApiResponse } from '../lib/http.ts';
import { sanitizeIndianPhoneInput, validateIndianPhoneNumber } from '../lib/phoneValidation.ts';
import type {
  Department,
  FeedbackChannel,
  FeedbackRequestRecord,
  PatientRecord,
  SupportedLanguage,
} from '../types/clinical.ts';
import { StarRow } from './HospitalRatingsSection.tsx';
import PublicFeedbackForm, { type PublicFeedbackPayload } from './PublicFeedbackForm.tsx';

interface FeedbackHubViewProps {
  patients: PatientRecord[];
  authToken: string;
  onSessionExpired: () => void;
  initialPatient?: PatientRecord;
  onSelectPatient?: (patientId: string) => void;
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

const CHANNELS: FeedbackChannel[] = ['Patient Portal', 'WhatsApp', 'SMS'];

type FeedFilter = 'all' | 'submitted' | 'awaiting' | 'callbacks';

export default function FeedbackHubView({
  patients,
  authToken,
  onSessionExpired,
  initialPatient,
  onSelectPatient,
}: FeedbackHubViewProps) {
  const defaultPatient = initialPatient ?? patients[0];

  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    defaultPatient?.id ?? '__custom__'
  );
  const [patientName, setPatientName] = useState<string>(defaultPatient?.name ?? '');
  const [patientMrn, setPatientMrn] = useState<string>(defaultPatient?.mrn ?? '');
  const [department, setDepartment] = useState<string>(
    defaultPatient?.department ?? 'Internal Medicine'
  );
  const [hospitalId, setHospitalId] = useState<string>(
    defaultPatient?.selectedHospitalId ?? NEARBY_HOSPITALS[0].id
  );
  const [phone, setPhone] = useState<string>(defaultPatient?.phone ?? '+91');
  const [language, setLanguage] = useState<SupportedLanguage>(
    defaultPatient?.preferredLanguage ?? 'English'
  );
  const [channel, setChannel] = useState<FeedbackChannel>('Patient Portal');
  const [customPrompt, setCustomPrompt] = useState<string>('');

  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendSuccessBanner, setSendSuccessBanner] = useState<string | null>(null);
  const [activePreviewRecord, setActivePreviewRecord] =
    useState<FeedbackRequestRecord | null>(null);

  const [records, setRecords] = useState<FeedbackRequestRecord[]>([]);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');

  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [copiedMsgToken, setCopiedMsgToken] = useState<string | null>(null);

  const phoneValidation = useMemo(() => validateIndianPhoneNumber(phone), [phone]);
  const isFormValid =
    patientName.trim().length > 0 && department.trim().length > 0 && phoneValidation.valid;

  const fetchFeedbackRecords = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoadingFeed(true);
      }
      try {
        const query = initialPatient
          ? `?patientId=${encodeURIComponent(initialPatient.id)}`
          : '';
        const res = await fetch(`/api/feedback${query}`, {
          headers: { Authorization: `Bearer ${authToken}` },
          cache: 'no-store',
        });
        if (res.status === 401) {
          onSessionExpired();
          return;
        }
        const parsed = await parseApiResponse<{ feedback?: FeedbackRequestRecord[] }>(res);
        if (!parsed.ok || !Array.isArray(parsed.data?.feedback)) {
          throw new Error(parsed.errorMessage || 'Unable to load feedback feed.');
        }
        setRecords(parsed.data.feedback);
        setFeedError(null);
      } catch (err) {
        if (!silent) {
          setFeedError(
            err instanceof Error ? err.message : 'Unable to refresh feedback responses.'
          );
        }
      } finally {
        if (!silent) {
          setIsLoadingFeed(false);
        }
      }
    },
    [authToken, initialPatient, onSessionExpired]
  );

  useEffect(() => {
    fetchFeedbackRecords(false);
    const intervalId = window.setInterval(() => {
      fetchFeedbackRecords(true);
    }, 3000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [fetchFeedbackRecords]);

  function handlePatientSelection(id: string) {
    setSelectedPatientId(id);
    setSendError(null);
    setSendSuccessBanner(null);
    if (id === '__custom__') {
      setPatientName('');
      setPatientMrn('');
      setDepartment('Internal Medicine');
      setHospitalId(NEARBY_HOSPITALS[0].id);
      setPhone('+91');
      setLanguage('English');
      return;
    }
    const found = patients.find((p) => p.id === id);
    if (found) {
      setPatientName(found.name);
      setPatientMrn(found.mrn);
      setDepartment(found.department);
      setHospitalId(found.selectedHospitalId || NEARBY_HOSPITALS[0].id);
      setPhone(found.phone);
      setLanguage(found.preferredLanguage);
    }
  }

  async function handleDispatchFeedback(e: React.FormEvent) {
    e.preventDefault();
    if (!isFormValid) {
      setSendError(phoneValidation.error || 'Please complete all required patient fields.');
      return;
    }

    setIsSending(true);
    setSendError(null);
    setSendSuccessBanner(null);
    try {
      const res = await fetch('/api/feedback/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          patientId: selectedPatientId !== '__custom__' ? selectedPatientId : undefined,
          patientMrn: patientMrn || undefined,
          patientName: patientName.trim(),
          department: department.trim(),
          hospitalId,
          phone: phone.trim(),
          language,
          channel,
          customPrompt: customPrompt.trim() || undefined,
          baseUrl: window.location.origin,
        }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{
        record?: FeedbackRequestRecord;
        feedbackUrl?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.record) {
        throw new Error(parsed.errorMessage || 'Failed to send feedback form.');
      }
      const newRecord = parsed.data.record;
      setRecords((prev) => [newRecord, ...prev.filter((r) => r.token !== newRecord.token)]);
      setActivePreviewRecord(newRecord);
      setCustomPrompt('');
      setSendSuccessBanner(
        `Feedback form sent to ${newRecord.patientName}. It is now visible inside their Patient Portal under Feedback & Ratings and via mobile link.`
      );
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to send feedback form.');
    } finally {
      setIsSending(false);
    }
  }

  function handleEmbeddedSubmitted(updatedPayload: PublicFeedbackPayload) {
    setRecords((prev) =>
      prev.map((item) =>
        item.token === updatedPayload.token
          ? {
              ...item,
              status: updatedPayload.status,
              submission: updatedPayload.submission,
            }
          : item
      )
    );
    setActivePreviewRecord((prev) =>
      prev && prev.token === updatedPayload.token
        ? {
            ...prev,
            status: updatedPayload.status,
            submission: updatedPayload.submission,
          }
        : prev
    );
    fetchFeedbackRecords(true);
  }

  function buildShareLink(token: string): string {
    return `${window.location.origin}/?feedback=${encodeURIComponent(token)}`;
  }

  function handleCopyLink(token: string) {
    navigator.clipboard.writeText(buildShareLink(token));
    setCopiedToken(token);
    window.setTimeout(() => setCopiedToken(null), 2000);
  }

  function handleCopyMessage(record: FeedbackRequestRecord) {
    navigator.clipboard.writeText(record.invitationMessage);
    setCopiedMsgToken(record.token);
    window.setTimeout(() => setCopiedMsgToken(null), 2000);
  }

  const stats = useMemo(() => {
    const totalSent = records.length;
    const submitted = records.filter((r) => r.status === 'Submitted' && r.submission);
    const totalReceived = submitted.length;
    const avgNumeric =
      totalReceived > 0
        ? submitted.reduce((sum, r) => sum + (r.submission?.overallRating ?? 0), 0) /
          totalReceived
        : 0;
    const avgRating = totalReceived > 0 ? avgNumeric.toFixed(1) : '—';
    const callbacksNeeded = submitted.filter(
      (r) => r.submission?.recoveryFeeling === 'Worse' || (r.submission?.overallRating ?? 5) <= 2
    ).length;
    const publicCount = submitted.filter(
      (r) => r.submission?.publishToHospitalRatings !== false
    ).length;

    const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of submitted) {
      const rating = Math.min(5, Math.max(1, Math.round(r.submission!.overallRating))) as
        | 1
        | 2
        | 3
        | 4
        | 5;
      distribution[rating] += 1;
    }

    return {
      totalSent,
      totalReceived,
      avgNumeric,
      avgRating,
      callbacksNeeded,
      publicCount,
      distribution,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    return records.filter((item) => {
      if (feedFilter === 'submitted') return item.status === 'Submitted';
      if (feedFilter === 'awaiting') return item.status === 'Sent';
      if (feedFilter === 'callbacks') {
        return (
          item.status === 'Submitted' &&
          (item.submission?.recoveryFeeling === 'Worse' ||
            (item.submission?.overallRating ?? 5) <= 2)
        );
      }
      return true;
    });
  }, [records, feedFilter]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      {!initialPatient && (
        <div>
          <h1 className="text-xl font-semibold text-slate-950 tracking-tight">
            Patient Feedback &amp; Hospital Transparency Ratings
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Send a feedback &amp; star-rating form directly to a patient&apos;s portal and mobile phone. Responses return here live and update public hospital ratings for prospective patients.
          </p>
        </div>
      )}

      {/* 4-Metric Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Feedback Forms</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-950">
            {stats.totalSent}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Portal &amp; mobile requests</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Responses Received</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-teal-800">
            {stats.totalReceived}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {stats.publicCount} visible on public board
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Hospital Average Rating</div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="text-2xl font-semibold font-mono tabular-nums text-slate-950">
              {stats.avgRating}
            </span>
            {stats.totalReceived > 0 && <StarRow rating={stats.avgNumeric} size="sm" />}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Out of 5.0 · Transparent score
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Callbacks Needed</div>
          <div
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${
              stats.callbacksNeeded > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {stats.callbacksNeeded}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Feeling worse or rating ≤ 2 stars
          </div>
        </div>
      </section>

      {/* Main Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Send Form + Live Preview */}
        <div className="lg:col-span-5 space-y-5">
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="pb-3 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-950 flex items-center gap-2">
                <Send className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Send Feedback &amp; Rating Form</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Appears immediately in the patient&apos;s logged-in HexaCare Portal and sends a shareable mobile link.
              </p>
            </div>

            {sendSuccessBanner && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{sendSuccessBanner}</span>
              </div>
            )}

            <form onSubmit={handleDispatchFeedback} className="space-y-4">
              {!initialPatient && (
                <div>
                  <label
                    htmlFor="fb-patient-select"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Select Patient or Walk-In
                  </label>
                  <select
                    id="fb-patient-select"
                    value={selectedPatientId}
                    onChange={(e) => handlePatientSelection(e.target.value)}
                    className="w-full h-9 px-3 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.department}
                      </option>
                    ))}
                    <option value="__custom__">+ Enter Custom Recipient</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="fb-patient-name"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Patient Name
                  </label>
                  <input
                    id="fb-patient-name"
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="Full name"
                    disabled={Boolean(initialPatient)}
                    className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="fb-department"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Department
                  </label>
                  <select
                    id="fb-department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    disabled={Boolean(initialPatient)}
                    className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="fb-hospital"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Hospital Branch
                </label>
                <select
                  id="fb-hospital"
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value)}
                  className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                >
                  {NEARBY_HOSPITALS.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.area})
                    </option>
                  ))}
                </select>
              </div>

              {/* +91 Mobile Number Input with Real-Time Validation */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="fb-phone"
                    className="text-xs font-medium text-slate-700 flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-slate-500" />
                    <span>Patient Mobile Number (+91)</span>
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
                  id="fb-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={13}
                  value={phone}
                  onChange={(e) => setPhone(sanitizeIndianPhoneInput(e.target.value))}
                  placeholder="+919876543210"
                  aria-invalid={!phoneValidation.valid}
                  className={`w-full h-9 px-3 font-mono text-xs bg-white border rounded-md focus:outline-none focus:ring-2 ${
                    phoneValidation.valid
                      ? 'border-slate-300 text-slate-900 focus:ring-teal-600/20 focus:border-teal-600'
                      : 'border-red-400 text-red-900 focus:ring-red-500/20 focus:border-red-500'
                  }`}
                />
                {!phoneValidation.valid && phoneValidation.error && (
                  <p role="alert" className="mt-1.5 text-[11px] text-red-700 flex items-start gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{phoneValidation.error}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="fb-language"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Form Language
                  </label>
                  <div className="relative">
                    <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="fb-language"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                      className="w-full h-9 pl-8 pr-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1">
                    Primary Channel
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md h-9">
                    {CHANNELS.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setChannel(ch)}
                        className={`text-[11px] font-medium rounded transition-colors whitespace-nowrap px-1 cursor-pointer ${
                          channel === ch
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {ch === 'Patient Portal' ? 'Portal' : ch}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="fb-custom-prompt"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Optional Note or Question for Patient
                </label>
                <input
                  id="fb-custom-prompt"
                  type="text"
                  maxLength={240}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g., How was your discharge experience and blood sugar guidance?"
                  className="w-full h-9 px-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                />
              </div>

              {sendError && (
                <div
                  role="alert"
                  className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{sendError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!isFormValid || isSending}
                className="w-full h-9 px-4 inline-flex items-center justify-center gap-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending Feedback Form...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Feedback Form to Patient Portal &amp; Mobile</span>
                  </>
                )}
              </button>
            </form>
          </section>

          {/* Dispatched Form Preview */}
          {activePreviewRecord && (
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-sm font-semibold text-slate-950 flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>Feedback Form Live for {activePreviewRecord.patientName}</span>
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Synced to Patient Portal · {activePreviewRecord.channel} ·{' '}
                    <span className="font-mono text-slate-700">{activePreviewRecord.phone}</span> ·{' '}
                    Sent <span className="font-mono">{activePreviewRecord.sentAt}</span>
                  </p>
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                <div className="text-[11px] font-medium text-slate-500">
                  Notification Message &amp; Direct Link
                </div>
                <p className="text-xs text-slate-800 leading-relaxed break-all">
                  {activePreviewRecord.invitationMessage}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopyLink(activePreviewRecord.token)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedToken === activePreviewRecord.token ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Link Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Mobile Link</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(activePreviewRecord)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedMsgToken === activePreviewRecord.token ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Message Copied</span>
                      </>
                    ) : (
                      <>
                        <MessageSquareText className="w-3.5 h-3.5" />
                        <span>Copy Message</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-600">
                  Interactive Form Preview (Patient also sees this exact form when logged into their Patient Portal):
                </div>
                <PublicFeedbackForm
                  key={activePreviewRecord.token}
                  token={activePreviewRecord.token}
                  embedded
                  onSubmitted={handleEmbeddedSubmitted}
                />
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Star Breakdown + Real-Time Incoming Feedback Feed */}
        <div className="lg:col-span-7 space-y-5">
          {/* Star Rating Distribution Summary for Clinicians */}
          {stats.totalReceived > 0 && (
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div>
                  <h2 className="text-sm font-semibold text-slate-950">
                    Live Hospital Star Rating Breakdown
                  </h2>
                  <p className="text-xs text-slate-500">
                    Public ratings shown to prospective patients considering HexaCare hospitals
                  </p>
                </div>
                <div className="inline-flex items-center gap-2">
                  <StarRow rating={stats.avgNumeric} size="sm" />
                  <span className="font-mono text-sm font-bold tabular-nums text-slate-950">
                    {stats.avgRating} / 5.0
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                {([5, 4, 3, 2, 1] as const).map((star) => {
                  const count = stats.distribution[star];
                  const pct =
                    stats.totalReceived > 0 ? Math.round((count / stats.totalReceived) * 100) : 0;
                  return (
                    <div key={star} className="flex items-center gap-3 text-xs">
                      <span className="w-12 font-mono tabular-nums text-slate-600 shrink-0">
                        {star} star{star === 1 ? '' : 's'}
                      </span>
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            star >= 4
                              ? 'bg-teal-700'
                              : star === 3
                                ? 'bg-amber-500'
                                : 'bg-red-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-16 text-right font-mono tabular-nums text-slate-500 shrink-0">
                        {count} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Real-Time Incoming Feedback Feed */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-semibold text-slate-950">
                  Real-Time Patient Feedback Feed (Staff &amp; Doctor Portal)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Submissions from Patient Portal and mobile links · Auto-refreshes every 3 seconds
                </p>
              </div>

              <button
                type="button"
                onClick={() => fetchFeedbackRecords(false)}
                className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFeed ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {/* Filter Tabs */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  { id: 'all', label: `All (${records.length})` },
                  { id: 'submitted', label: `Received (${stats.totalReceived})` },
                  { id: 'awaiting', label: `Awaiting (${stats.totalSent - stats.totalReceived})` },
                  { id: 'callbacks', label: `Callbacks (${stats.callbacksNeeded})` },
                ] as Array<{ id: FeedFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeedFilter(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    feedFilter === tab.id
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {feedError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{feedError}</span>
              </div>
            )}

            {isLoadingFeed && records.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
                <span>Loading real-time patient feedback...</span>
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500 space-y-1">
                <p className="font-medium text-slate-700">No feedback requests in this view yet.</p>
                <p>
                  Send a feedback form on the left — it will appear immediately in the patient&apos;s portal and responses will return here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredRecords.map((item) => {
                  const sub = item.submission;
                  const needsCallback =
                    Boolean(sub) &&
                    (sub!.recoveryFeeling === 'Worse' || sub!.overallRating <= 2);

                  return (
                    <article
                      key={item.token}
                      className={`border rounded-lg p-4 space-y-3 ${
                        needsCallback
                          ? 'bg-red-50/40 border-red-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.patientId && onSelectPatient ? (
                              <button
                                type="button"
                                onClick={() => onSelectPatient(item.patientId!)}
                                className="text-sm font-semibold text-teal-800 hover:text-teal-950 hover:underline cursor-pointer text-left"
                              >
                                {item.patientName}
                              </button>
                            ) : (
                              <span className="text-sm font-semibold text-slate-950">
                                {item.patientName}
                              </span>
                            )}
                            {item.patientMrn && (
                              <span className="font-mono text-xs text-slate-500">
                                {item.patientMrn}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                            {item.hospitalName && (
                              <>
                                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                                  <Building2 className="w-3 h-3 text-teal-700" />
                                  <span>{item.hospitalName}</span>
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{item.department}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono">{item.phone}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.channel}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Sent <span className="font-mono tabular-nums">{item.sentAt}</span>
                            </span>
                          </div>
                        </div>

                        {item.status === 'Submitted' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              Submitted{' '}
                              <span className="font-mono tabular-nums">
                                {sub?.submittedDate ? `${sub.submittedDate} ` : ''}
                                {sub?.submittedAt}
                              </span>
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Pending in Patient Portal</span>
                          </span>
                        )}
                      </div>

                      {needsCallback && (
                        <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            Urgent Callback Needed — Patient reported{' '}
                            {sub?.recoveryFeeling === 'Worse'
                              ? 'feeling worse at home'
                              : `low care rating (${sub?.overallRating}/5)`}
                          </span>
                        </div>
                      )}

                      {sub ? (
                        <div className="pt-2.5 border-t border-slate-200/80 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-slate-950">
                                <StarRow rating={sub.overallRating} size="sm" />
                                <span>{sub.overallRating}/5</span>
                              </span>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span>
                                <span className="text-slate-500">Home Recovery: </span>
                                <span
                                  className={`font-semibold ${
                                    sub.recoveryFeeling === 'Worse'
                                      ? 'text-red-700'
                                      : sub.recoveryFeeling === 'Better'
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                  }`}
                                >
                                  {sub.recoveryFeeling}
                                </span>
                              </span>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span>
                                <span className="text-slate-500">Medicines Clear: </span>
                                <span className="font-semibold text-slate-900">
                                  {sub.medicinesEasyToFollow}
                                </span>
                              </span>
                            </div>

                            <span className="text-[11px] text-slate-500">
                              Via {sub.submittedVia || 'Patient Portal'} ·{' '}
                              {sub.publishToHospitalRatings !== false
                                ? 'Public on Hospital Ratings'
                                : 'Internal Staff Only'}
                            </span>
                          </div>

                          {sub.comments && (
                            <p className="text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-3.5 py-2.5 leading-relaxed">
                              “{sub.comments}”
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActivePreviewRecord(item)}
                            className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Smartphone className="w-3 h-3" />
                            <span>Preview Form</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyLink(item.token)}
                            className="h-7 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {copiedToken === item.token ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-700" />
                                <span>Copied Link</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Mobile Link</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
