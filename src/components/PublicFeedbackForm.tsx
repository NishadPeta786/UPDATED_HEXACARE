import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  HeartHandshake,
  Loader2,
  Send,
  Star,
} from 'lucide-react';
import { parseApiResponse } from '../lib/http.ts';
import type {
  FeedbackSubmission,
  HospitalRatingSummary,
  MedicineClarity,
  PublicHospitalReview,
  RecoveryFeeling,
  SupportedLanguage,
} from '../types/clinical.ts';
import { StarRow } from './HospitalRatingsSection.tsx';

export interface PublicFeedbackPayload {
  token: string;
  patientName: string;
  department: string;
  hospitalId?: string;
  hospitalName?: string;
  language: SupportedLanguage;
  customPrompt?: string;
  sentBy?: string;
  status: 'Sent' | 'Submitted';
  sentAt: string;
  submission?: FeedbackSubmission;
}

interface PublicFeedbackFormProps {
  token: string;
  authToken?: string;
  onSubmitted?: (
    payload: PublicFeedbackPayload,
    transparencyUpdate?: {
      publicReviews?: PublicHospitalReview[];
      ratingSummary?: HospitalRatingSummary;
    }
  ) => void;
  embedded?: boolean;
}

const LOCALIZED_INTRO: Record<
  SupportedLanguage,
  {
    heading: string;
    subheading: string;
    ratingLabel: string;
    feelingLabel: string;
    clarityLabel: string;
    descriptionLabel: string;
  }
> = {
  English: {
    heading: 'Share Your Hospital Experience & Recovery Check-In',
    subheading:
      'Rate your care from 1 to 5 stars and share details with your care team. Your honest review also helps prospective patients choose care transparently.',
    ratingLabel: '1. Rate your overall hospital care & discharge support (1–5 Stars)',
    feelingLabel: '2. How are you feeling at home today?',
    clarityLabel: '3. Are your daily medicines and instructions easy to follow?',
    descriptionLabel: '4. Feedback description — share your experience, symptoms, or suggestions',
  },
  Hindi: {
    heading: 'अपना अस्पताल अनुभव और स्वास्थ्य अपडेट साझा करें',
    subheading: '1 से 5 स्टार रेटिंग दें और अपनी देखभाल टीम के साथ विवरण साझा करें।',
    ratingLabel: '1. कुल देखभाल और डिस्चार्ज सहायता (1–5 स्टार)',
    feelingLabel: '2. आज आप घर पर कैसा महसूस कर रहे हैं?',
    clarityLabel: '3. क्या आपकी दैनिक दवा और निर्देश समझना आसान हैं?',
    descriptionLabel: '4. फीडबैक विवरण — अपना अनुभव या कोई प्रश्न लिखें',
  },
  Telugu: {
    heading: 'మీ ఆసుపత్రి అనుభవం మరియు ఆరోగ్య అప్‌డేట్ పంచుకోండి',
    subheading: '1 నుండి 5 స్టార్ రేటింగ్ ఇచ్చి, మీ సంరక్షణ బృందంతో వివరాలను పంచుకోండి.',
    ratingLabel: '1. మొత్తం ఆసుపత్రి సంరక్షణ మరియు డిశ్చార్జ్ సహాయం (1–5 స్టార్స్)',
    feelingLabel: '2. ఈ రోజు ఇంటి వద్ద మీకు ఎలా అనిపిస్తోంది?',
    clarityLabel: '3. మీ రోజువారీ మాత్రలు మరియు సూచనలు అర్థం చేసుకోవడం సులభమా?',
    descriptionLabel: '4. ఫీడ్‌బ్యాక్ వివరణ — మీ అనుభవం లేదా సందేహాలను వ్రాయండి',
  },
  Tamil: {
    heading: 'உங்கள் மருத்துவமனை அனுபவம் மற்றும் நலன் நிலையைப் பகிரவும்',
    subheading: '1 முதல் 5 நட்சத்திர மதிப்பீடு வழங்கி உங்கள் பராமரிப்பு குழுவுடன் விவரங்களைப் பகிரவும்.',
    ratingLabel: '1. ஒட்டுமொத்த பராமரிப்பு மற்றும் வழிகாட்டுதல் (1–5 நட்சத்திரம்)',
    feelingLabel: '2. இன்று வீட்டில் நீங்கள் எப்படி உணர்கிறீர்கள்?',
    clarityLabel: '3. தினசரி மாத்திரை வழிகாட்டுதல்கள் எளிதில் புரிகிறதா?',
    descriptionLabel: '4. கருத்து விவரம் — உங்கள் அனுபவம் அல்லது கேள்விகளை எழுதவும்',
  },
  Kannada: {
    heading: 'ನಿಮ್ಮ ಆಸ್ಪತ್ರೆ ಅನುಭವ ಮತ್ತು ಆರೋಗ್ಯ ಮಾಹಿತಿ ಹಂಚಿಕೊಳ್ಳಿ',
    subheading: '1 ರಿಂದ 5 ಸ್ಟಾರ್ ರೇಟಿಂಗ್ ನೀಡಿ ಮತ್ತು ನಿಮ್ಮ ಆರೈಕೆ ತಂಡದೊಂದಿಗೆ ವಿವರಗಳನ್ನು ಹಂಚಿಕೊಳ್ಳಿ.',
    ratingLabel: '1. ಒಟ್ಟಾರೆ ಆರೈಕೆ ಮತ್ತು ಡಿಸ್ಚಾರ್ಜ್ ಬೆಂಬಲ (1–5 ಸ್ಟಾರ್)',
    feelingLabel: '2. ಇಂದು ಮನೆಯಲ್ಲಿ ನಿಮಗೆ ಹೇಗೆ ಅನಿಸುತ್ತಿದೆ?',
    clarityLabel: '3. ನಿಮ್ಮ ದೈನಂದಿನ ಮಾತ್ರೆ ಸೂಚನೆಗಳು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ಸುಲಭವೇ?',
    descriptionLabel: '4. ಪ್ರತಿಕ್ರಿಯೆ ವಿವರಣೆ — ನಿಮ್ಮ ಅನುಭವ ಅಥವಾ ಪ್ರಶ್ನೆಗಳನ್ನು ಬರೆಯಿರಿ',
  },
  Spanish: {
    heading: 'Comparta su experiencia hospitalaria y recuperación',
    subheading: 'Califique su atención de 1 a 5 estrellas y comparta detalles con su equipo médico.',
    ratingLabel: '1. Calificación general de la atención (1–5 estrellas)',
    feelingLabel: '2. ¿Cómo se siente hoy en casa?',
    clarityLabel: '3. ¿Son fáciles de seguir sus medicamentos e instrucciones?',
    descriptionLabel: '4. Descripción de comentarios — comparta su experiencia o dudas',
  },
};

const RATING_TEXT: Record<number, string> = {
  1: '1 Star · Very Poor',
  2: '2 Stars · Needs Improvement',
  3: '3 Stars · Okay',
  4: '4 Stars · Good',
  5: '5 Stars · Excellent',
};

const FEELING_OPTIONS: Array<{
  value: RecoveryFeeling;
  label: string;
  hint: string;
}> = [
  { value: 'Better', label: 'Feeling Better', hint: 'Recovering smoothly' },
  { value: 'Same', label: 'About the Same', hint: 'No major change' },
  { value: 'Worse', label: 'Feeling Worse', hint: 'Request nurse callback' },
];

const CLARITY_OPTIONS: Array<{ value: MedicineClarity; label: string }> = [
  { value: 'Yes', label: 'Yes, very clear' },
  { value: 'Somewhat', label: 'Somewhat clear' },
  { value: 'No', label: 'Need help understanding' },
];

export default function PublicFeedbackForm({
  token,
  authToken,
  onSubmitted,
  embedded = false,
}: PublicFeedbackFormProps) {
  const [record, setRecord] = useState<PublicFeedbackPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [overallRating, setOverallRating] = useState<number>(0);
  const [recoveryFeeling, setRecoveryFeeling] = useState<RecoveryFeeling | ''>('');
  const [medicinesEasyToFollow, setMedicinesEasyToFollow] = useState<MedicineClarity | ''>('');
  const [comments, setComments] = useState('');
  const [publishToHospitalRatings, setPublishToHospitalRatings] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchFeedbackForm() {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(`/api/feedback/public/${encodeURIComponent(token)}`);
        const parsed = await parseApiResponse<{ feedback?: PublicFeedbackPayload }>(res);
        if (!parsed.ok || !parsed.data?.feedback) {
          throw new Error(parsed.errorMessage || 'Unable to load feedback form.');
        }
        if (!cancelled) {
          setRecord(parsed.data.feedback);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Unable to load this feedback form.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchFeedbackForm();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!record || record.status === 'Submitted') return;
    if (overallRating < 1 || !recoveryFeeling || !medicinesEasyToFollow) {
      setSubmitError('Please select your star rating, recovery status, and medicine clarity.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const endpoint = authToken
        ? `/api/patient/feedback/${encodeURIComponent(token)}/submit`
        : `/api/feedback/public/${encodeURIComponent(token)}`;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          overallRating,
          recoveryFeeling,
          medicinesEasyToFollow,
          comments: comments.trim(),
          publishToHospitalRatings,
        }),
      });
      const parsed = await parseApiResponse<{
        feedback?: PublicFeedbackPayload;
        publicReviews?: PublicHospitalReview[];
        ratingSummary?: HospitalRatingSummary;
      }>(res);
      if (!parsed.ok || !parsed.data?.feedback) {
        throw new Error(parsed.errorMessage || 'Could not submit your feedback.');
      }
      setRecord(parsed.data.feedback);
      onSubmitted?.(parsed.data.feedback, {
        publicReviews: parsed.data.publicReviews,
        ratingSummary: parsed.data.ratingSummary,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit feedback right now.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const copy = LOCALIZED_INTRO[record?.language || 'English'];
  const canSubmit =
    overallRating >= 1 &&
    overallRating <= 5 &&
    recoveryFeeling !== '' &&
    medicinesEasyToFollow !== '' &&
    !isSubmitting;

  const formContent = (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Check-In Header */}
      <div className="px-5 py-4 bg-teal-800 text-white">
        <div className="flex items-center justify-between gap-2 text-xs text-teal-100">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
            <span>HexaCare Hospital Feedback Form</span>
          </span>
          {record && <span className="font-mono text-[11px]">{record.language}</span>}
        </div>
        {record && (
          <div className="mt-2 space-y-1">
            <h2 className="text-base font-semibold tracking-tight text-white">
              {copy.heading}
            </h2>
            <p className="text-xs text-teal-100 flex flex-wrap items-center gap-1.5">
              <span>{record.patientName}</span>
              <span aria-hidden="true">·</span>
              <span>{record.department}</span>
              {record.hospitalName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3 h-3 shrink-0" />
                    <span>{record.hospitalName}</span>
                  </span>
                </>
              )}
            </p>
            {record.sentBy && (
              <p className="text-[11px] text-teal-200">
                Requested by {record.sentBy} · Sent {record.sentAt}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="p-5">
        {loading ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
            <span>Loading hospital feedback form...</span>
          </div>
        ) : loadError || !record ? (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Feedback Form Unavailable</div>
              <p className="mt-0.5 text-red-600">
                {loadError || 'This feedback link could not be found.'}
              </p>
            </div>
          </div>
        ) : record.status === 'Submitted' && record.submission ? (
          <div className="space-y-4">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-emerald-950">
                  Thank you, {record.patientName}
                </div>
                <p className="mt-0.5 text-xs text-emerald-800 leading-relaxed">
                  Your feedback and {record.submission.overallRating}-star rating were sent back to the{' '}
                  {record.department} care team at{' '}
                  <span className="font-mono tabular-nums">{record.submission.submittedAt}</span>
                  {record.submission.publishToHospitalRatings !== false
                    ? ' and published to the transparent Hospital Ratings board.'
                    : '.'}
                </p>
              </div>
            </div>

            {(record.submission.recoveryFeeling === 'Worse' ||
              record.submission.overallRating <= 2) && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>
                  Our care coordinator has been alerted immediately to call your mobile number for support.
                </span>
              </div>
            )}

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 text-xs">
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500">Star Rating</span>
                <span className="inline-flex items-center gap-2 font-mono font-semibold tabular-nums text-slate-900">
                  <StarRow rating={record.submission.overallRating} size="sm" />
                  <span>{RATING_TEXT[record.submission.overallRating]}</span>
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500">Recovery Today</span>
                <span
                  className={`font-semibold ${
                    record.submission.recoveryFeeling === 'Worse'
                      ? 'text-red-700'
                      : record.submission.recoveryFeeling === 'Better'
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                  }`}
                >
                  {record.submission.recoveryFeeling}
                </span>
              </div>
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-slate-500">Medicine Instructions Clear</span>
                <span className="font-semibold text-slate-900">
                  {record.submission.medicinesEasyToFollow}
                </span>
              </div>
              {record.submission.comments && (
                <div className="px-3.5 py-2.5 space-y-1">
                  <div className="text-slate-500">Feedback Description</div>
                  <p className="text-slate-800 leading-relaxed">{record.submission.comments}</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {record.customPrompt ? (
              <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-lg text-xs text-teal-950 leading-relaxed">
                <span className="font-semibold">Note from {record.sentBy || 'Care Team'}: </span>
                {record.customPrompt}
              </div>
            ) : (
              <p className="text-xs text-slate-600 leading-relaxed">{copy.subheading}</p>
            )}

            {/* 1. Star Rating */}
            <div>
              <div className="text-xs font-semibold text-slate-900">{copy.ratingLabel}</div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= overallRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setOverallRating(star)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-50 border-amber-300 text-amber-500'
                          : 'bg-white border-slate-200 text-slate-300 hover:border-slate-300 hover:text-slate-400'
                      }`}
                    >
                      <Star className={`w-5 h-5 ${active ? 'fill-amber-400 text-amber-500' : ''}`} />
                    </button>
                  );
                })}
                {overallRating > 0 && (
                  <span className="ml-2 text-xs font-semibold text-slate-800 tabular-nums">
                    {RATING_TEXT[overallRating]}
                  </span>
                )}
              </div>
            </div>

            {/* 2. Recovery Feeling */}
            <div>
              <div className="text-xs font-semibold text-slate-900">{copy.feelingLabel}</div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                {FEELING_OPTIONS.map((option) => {
                  const selected = recoveryFeeling === option.value;
                  const isWorse = option.value === 'Worse';
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setRecoveryFeeling(option.value)}
                      className={`p-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? isWorse
                            ? 'bg-red-50 border-red-400 text-red-900'
                            : 'bg-teal-50 border-teal-600 text-teal-950'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{option.label}</div>
                      <div
                        className={`mt-0.5 text-[11px] ${
                          selected && isWorse ? 'text-red-700' : 'text-slate-500'
                        }`}
                      >
                        {option.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Tablet Clarity */}
            <div>
              <div className="text-xs font-semibold text-slate-900">{copy.clarityLabel}</div>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                {CLARITY_OPTIONS.map((option) => {
                  const selected = medicinesEasyToFollow === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setMedicinesEasyToFollow(option.value)}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-teal-50 border-teal-600 text-teal-950'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Feedback Description */}
            <div>
              <div className="flex items-center justify-between text-xs gap-2">
                <label htmlFor={`fb-comments-${token}`} className="font-semibold text-slate-900">
                  {copy.descriptionLabel}
                </label>
                <span className="font-mono text-[11px] tabular-nums text-slate-400 shrink-0">
                  {comments.length}/600
                </span>
              </div>
              <textarea
                id={`fb-comments-${token}`}
                rows={3}
                maxLength={600}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Describe your doctor care, nursing support, discharge clarity, or any symptoms..."
                className="mt-1.5 w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>

            {/* Public Transparency Consent */}
            <label className="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={publishToHospitalRatings}
                onChange={(e) => setPublishToHospitalRatings(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                Reflect my star rating and feedback description on the{' '}
                <span className="font-semibold text-slate-900">Hospital Ratings Board</span> (shows first name &amp; initial only, never phone or medical ID) to help new patients choose care transparently.
              </span>
            </label>

            {submitError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending to Care Team...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit Rating &amp; Feedback</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return formContent;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] py-8 px-4 flex flex-col items-center justify-center">
      <div className="w-full max-w-md space-y-4">
        {formContent}
        <p className="text-center text-[11px] text-slate-500">
          HexaCare Hospital · Verified Patient Feedback &amp; Transparency Check-In
        </p>
      </div>
    </div>
  );
}
