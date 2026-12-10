import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Bot,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  FileAudio,
  FileSpreadsheet,
  HeartPulse,
  Home,
  ImagePlus,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  Navigation,
  PackageCheck,
  Phone,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  Sparkles,
  Square,
  Star,
  Stethoscope,
  Sun,
  Sunrise,
  Sunset,
  TrendingUp,
  User,
  UserCheck,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AVAILABLE_DOCTORS,
  HOSPITAL_MEDICINE_INVENTORY,
  NEARBY_HOSPITALS,
  RECOMMENDED_INSURANCE_POLICIES,
} from '../data/hospitalCatalog.ts';
import { parseApiResponse } from '../lib/http.ts';
import type { StaffProfile } from '../types/auth.ts';
import type {
  AppointmentRequestRecord,
  Department,
  FeedbackRequestRecord,
  HospitalDoctorOption,
  HospitalLocation,
  HospitalMedicineStock,
  HospitalRatingSummary,
  InsurancePolicyOption,
  MedicationForm,
  MedicationSlot,
  MedicineClarity,
  PatientAssistantChatMessage,
  PatientRecord,
  PublicHospitalReview,
  RecoveryFeeling,
  SupportedLanguage,
} from '../types/clinical.ts';
import HexaCareLogo from './HexaCareLogo.tsx';
import HospitalRatingsSection, { StarRow } from './HospitalRatingsSection.tsx';
import PublicFeedbackForm, { type PublicFeedbackPayload } from './PublicFeedbackForm.tsx';

interface PatientPortalViewProps {
  authToken: string;
  staffProfile: StaffProfile;
  onSessionExpired: () => void;
  onLogout: () => void;
}

type PatientTab =
  | 'monitoring'
  | 'tracking'
  | 'request_appointment'
  | 'appointments'
  | 'health_reports'
  | 'prescriptions'
  | 'feedback'
  | 'ai_assistant'
  | 'nearby_hospitals'
  | 'inventory'
  | 'insurance';

type ReportCategoryFilter = 'All' | 'Viral Fever' | 'Blood Tests' | 'Urine Tests' | 'Other';

const LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Spanish',
];

const SLOT_META: Array<{
  slot: MedicationSlot;
  timeLabel: string;
  cue: string;
  Icon: typeof Sunrise;
}> = [
  { slot: 'Morning', timeLabel: '8:00 AM', cue: 'Breakfast', Icon: Sunrise },
  { slot: 'Afternoon', timeLabel: '1:30 PM', cue: 'Lunch', Icon: Sun },
  { slot: 'Evening', timeLabel: '7:30 PM', cue: 'Dinner', Icon: Sunset },
  { slot: 'Night', timeLabel: '9:30 PM', cue: 'Bedtime', Icon: Moon },
];

function base64ToAudioUrl(base64Data: string, mimeType: string): string {
  const binaryString = window.atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

/** Self-explanatory two-tone capsule symbol */
function CapsuleSymbol({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`${className} shrink-0`}>
      <g transform="rotate(-35 12 12)">
        <rect x="4" y="8" width="16" height="8" rx="4" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.7" />
        <path d="M8 8H12V16H8C5.79086 16 4 14.2091 4 12C4 9.79086 5.79086 8 8 8Z" fill="#0F766E" />
        <line x1="12" y1="8" x2="12" y2="16" stroke="#0F766E" strokeWidth="1.4" />
      </g>
    </svg>
  );
}

/** Self-explanatory diagnostic / care SVG emblems */
function DiagnosticVisualIcon({
  kind,
  className = 'w-6 h-6',
}: {
  kind: 'diabetes' | 'fever' | 'blood' | 'urine' | 'hospital' | 'cottage' | 'insurance';
  className?: string;
}) {
  if (kind === 'diabetes') {
    return (
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={`${className} shrink-0`}>
        <path
          d="M14 4C14 4 7 12.2 7 17.2C7 21.066 10.134 24.2 14 24.2C17.866 24.2 21 21.066 21 17.2C21 12.2 14 4 14 4Z"
          fill="#FEE2E2"
          stroke="#DC2626"
          strokeWidth="1.7"
        />
        <path d="M11 17.5H17M14 14.5V20.5" stroke="#DC2626" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'fever') {
    return (
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={`${className} shrink-0`}>
        <path
          d="M11 6C11 4.343 12.343 3 14 3C15.657 3 17 4.343 17 6V16.2C18.5 17.1 19.5 18.7 19.5 20.5C19.5 23.538 17.038 26 14 26C10.962 26 8.5 23.538 8.5 20.5C8.5 18.7 9.5 17.1 11 16.2V6Z"
          fill="#FEF3C7"
          stroke="#D97706"
          strokeWidth="1.7"
        />
        <circle cx="14" cy="20.5" r="2.6" fill="#D97706" />
        <line x1="14" y1="10" x2="14" y2="18" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'blood') {
    return (
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={`${className} shrink-0`}>
        <path
          d="M14 4C14 4 7.5 12 7.5 17C7.5 20.6 10.4 23.5 14 23.5C17.6 23.5 20.5 20.6 20.5 17C20.5 12 14 4 14 4Z"
          fill="#FFE4E6"
          stroke="#E11D48"
          strokeWidth="1.7"
        />
        <circle cx="11.5" cy="17.5" r="1.4" fill="#E11D48" />
        <circle cx="15.5" cy="15.5" r="1.1" fill="#E11D48" />
      </svg>
    );
  }
  if (kind === 'urine') {
    return (
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={`${className} shrink-0`}>
        <rect x="9" y="6" width="10" height="17" rx="3" fill="#FEF9C3" stroke="#CA8A04" strokeWidth="1.7" />
        <path d="M8 6H20" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
        <path d="M9.5 14H18.5" stroke="#CA8A04" strokeWidth="1.4" />
      </svg>
    );
  }
  if (kind === 'cottage') {
    return (
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={`${className} shrink-0`}>
        <path d="M4 13L14 5L24 13V23H4V13Z" fill="#CCFBF1" stroke="#0F766E" strokeWidth="1.7" strokeLinejoin="round" />
        <rect x="11" y="16" width="6" height="7" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.4" />
      </svg>
    );
  }
  if (kind === 'insurance') {
    return (
      <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={`${className} shrink-0`}>
        <path d="M14 4L22 7.5V14.2C22 19.2 18.6 22.8 14 24.5C9.4 22.8 6 19.2 6 14.2V7.5L14 4Z" fill="#ECFDF5" stroke="#059669" strokeWidth="1.7" />
        <path d="M11 14L13.2 16.2L17.5 11.8" stroke="#059669" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" fill="none" aria-hidden="true" className={`${className} shrink-0`}>
      <rect x="5" y="6" width="18" height="17" rx="2" fill="#E0F2FE" stroke="#0284C7" strokeWidth="1.7" />
      <path d="M14 10.5V17.5M10.5 14H17.5" stroke="#0284C7" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function MedicineVisualIcon({
  form,
  color,
  count,
}: {
  form: MedicationForm;
  color: string;
  count: number;
}) {
  const iconsToRender = Math.min(Math.max(count, 1), 3);

  if (form === 'Injection') {
    return (
      <svg width="32" height="16" viewBox="0 0 34 18" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="6" y="5" width="18" height="8" rx="2" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.5" />
        <line x1="2" y1="9" x2="6" y2="9" stroke={color} strokeWidth="1.8" />
        <line x1="24" y1="9" x2="32" y2="9" stroke={color} strokeWidth="1.5" />
      </svg>
    );
  }

  if (form === 'Inhaler') {
    return (
      <svg width="24" height="22" viewBox="0 0 24 22" fill="none" aria-hidden="true" className="shrink-0">
        <path d="M9 3H15V13L19 15V19H9V3Z" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.5" />
      </svg>
    );
  }

  if (form === 'Syrup') {
    return (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="6" y="6" width="8" height="11" rx="2" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="1.5" />
        <rect x="7.5" y="3" width="5" height="3" rx="0.5" fill={color} />
      </svg>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
      {Array.from({ length: iconsToRender }).map((_, idx) => (
        <svg key={idx} width="18" height="14" viewBox="0 0 22 14" fill="none">
          <rect x="1.5" y="2" width="19" height="10" rx="5" fill="#FFFFFF" stroke={color} strokeWidth="1.5" />
          <path d="M6.5 2H11V12H6.5C3.73858 12 1.5 9.76142 1.5 7C1.5 4.23858 3.73858 2 6.5 2Z" fill={color} />
        </svg>
      ))}
    </span>
  );
}

export default function PatientPortalView({
  authToken,
  staffProfile,
  onSessionExpired,
  onLogout,
}: PatientPortalViewProps) {
  const [patient, setPatient] = useState<PatientRecord | null>(null);
  const [feedbackList, setFeedbackList] = useState<FeedbackRequestRecord[]>([]);
  const [publicReviews, setPublicReviews] = useState<PublicHospitalReview[]>([]);
  const [ratingSummary, setRatingSummary] = useState<HospitalRatingSummary | null>(null);
  const [appointmentRequests, setAppointmentRequests] = useState<AppointmentRequestRecord[]>([]);
  const [hospitals, setHospitals] = useState<HospitalLocation[]>(NEARBY_HOSPITALS);
  const [doctors, setDoctors] = useState<HospitalDoctorOption[]>(AVAILABLE_DOCTORS);
  const [inventory, setInventory] = useState<HospitalMedicineStock[]>(HOSPITAL_MEDICINE_INVENTORY);
  const [insurancePolicies, setInsurancePolicies] = useState<InsurancePolicyOption[]>(
    RECOMMENDED_INSURANCE_POLICIES
  );

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PatientTab>('monitoring');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState<SupportedLanguage>('English');
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Direct Patient Feedback & Rating Form state
  const [fbHospitalId, setFbHospitalId] = useState<string>('hosp-main-jh');
  const [fbDepartment, setFbDepartment] = useState<Department>('Internal Medicine');
  const [fbRating, setFbRating] = useState<number>(5);
  const [fbFeeling, setFbFeeling] = useState<RecoveryFeeling>('Better');
  const [fbClarity, setFbClarity] = useState<MedicineClarity>('Yes');
  const [fbComments, setFbComments] = useState<string>('');
  const [fbPublishPublic, setFbPublishPublic] = useState<boolean>(true);
  const [fbSubmitting, setFbSubmitting] = useState<boolean>(false);
  const [focusedRatingsHospitalId, setFocusedRatingsHospitalId] = useState<string>('all');

  // Reports filter state
  const [reportFilter, setReportFilter] = useState<ReportCategoryFilter>('All');

  // Appointment Request Form State
  const [reqHospitalId, setReqHospitalId] = useState<string>('hosp-main-jh');
  const [reqDoctorId, setReqDoctorId] = useState<string>('doc-kavitha');
  const [reqDate, setReqDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [reqSlot, setReqSlot] = useState<string>('10:30 AM – 11:00 AM');
  const [reqCustomSlot, setReqCustomSlot] = useState<string>('');
  const [reqVisitType, setReqVisitType] =
    useState<AppointmentRequestRecord['visitType']>('In-Person Clinic');
  const [reqReason, setReqReason] = useState<string>('');
  const [reqSubmitting, setReqSubmitting] = useState(false);

  // Inventory & Hospital selection state
  const [inventoryHospitalId, setInventoryHospitalId] = useState<string>('hosp-main-jh');
  const [selectingHospitalId, setSelectingHospitalId] = useState<string | null>(null);

  // Insurance Claim Form State
  const [enrollingPolicyId, setEnrollingPolicyId] = useState<string | null>(null);
  const [claimPolicyId, setClaimPolicyId] = useState<string>('');
  const [claimAmount, setClaimAmount] = useState<string>('4500');
  const [claimReason, setClaimReason] = useState<string>('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);

  // Audio Playback State
  const [audioLoadingType, setAudioLoadingType] = useState<
    'appointment' | 'daily_meds' | 'traffic_light' | null
  >(null);
  const [playingType, setPlayingType] = useState<
    'appointment' | 'daily_meds' | 'traffic_light' | null
  >(null);
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // AI Care Assistant Chat, Voice (All Languages) & Image Upload State
  const [chatMessages, setChatMessages] = useState<PatientAssistantChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatStatusText, setChatStatusText] = useState('Thinking...');
  const [chatError, setChatError] = useState<string | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [autoSpeakVoice, setAutoSpeakVoice] = useState(true);
  const [chatAudioPlayingId, setChatAudioPlayingId] = useState<string | null>(null);
  const [chatAudioLoadingId, setChatAudioLoadingId] = useState<string | null>(null);
  const [chatImageAttachment, setChatImageAttachment] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
    fileName: string;
  } | null>(null);

  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const chatImageInputRef = useRef<HTMLInputElement | null>(null);
  const chatAudioFileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingCancelledRef = useRef<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPlayingType(null);
    setChatAudioPlayingId(null);
  }, []);

  const cleanupVoiceRecorder = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecordingVoice(false);
    setRecordingSeconds(0);
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
      cleanupVoiceRecorder();
    };
  }, [stopAudio, cleanupVoiceRecorder]);

  const loadPortalData = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setLoadError(null);
      }
      try {
        const res = await fetch('/api/patient/portal', {
          headers: { Authorization: `Bearer ${authToken}` },
          cache: 'no-store',
        });
        if (res.status === 401) {
          onSessionExpired();
          return;
        }
        const parsed = await parseApiResponse<{
          patient?: PatientRecord;
          feedbackRequests?: FeedbackRequestRecord[];
          appointmentRequests?: AppointmentRequestRecord[];
          publicReviews?: PublicHospitalReview[];
          ratingSummary?: HospitalRatingSummary;
          hospitals?: HospitalLocation[];
          doctors?: HospitalDoctorOption[];
          inventory?: HospitalMedicineStock[];
          insurancePolicies?: InsurancePolicyOption[];
          error?: string;
        }>(res);

        if (!parsed.ok || !parsed.data?.patient) {
          throw new Error(parsed.errorMessage || 'Unable to load your patient portal details.');
        }

        const loadedPatient = parsed.data.patient;
        setPatient(loadedPatient);
        setFeedbackList(parsed.data.feedbackRequests ?? []);
        setAppointmentRequests(parsed.data.appointmentRequests ?? []);
        if (Array.isArray(parsed.data.publicReviews)) {
          setPublicReviews(parsed.data.publicReviews);
        }
        if (parsed.data.ratingSummary) {
          setRatingSummary(parsed.data.ratingSummary);
        }

        if (!silent) {
          setVoiceLanguage(loadedPatient.preferredLanguage || 'English');
          setFbDepartment(loadedPatient.department);
          setFbHospitalId(loadedPatient.selectedHospitalId || 'hosp-main-jh');

          if (parsed.data.hospitals?.length) {
            setHospitals(parsed.data.hospitals);
          }
          if (parsed.data.doctors?.length) {
            setDoctors(parsed.data.doctors);
            const preferredDoc =
              parsed.data.doctors.find((d) => d.department === loadedPatient.department) ||
              parsed.data.doctors[0];
            if (preferredDoc) {
              setReqDoctorId(preferredDoc.id);
              setReqHospitalId(loadedPatient.selectedHospitalId || preferredDoc.hospitalId);
              setReqSlot(preferredDoc.availableSlots[0] || '10:30 AM – 11:00 AM');
            }
          }
          if (parsed.data.inventory?.length) setInventory(parsed.data.inventory);
          if (parsed.data.insurancePolicies?.length) {
            setInsurancePolicies(parsed.data.insurancePolicies);
          }
          if (loadedPatient.selectedHospitalId) {
            setInventoryHospitalId(loadedPatient.selectedHospitalId);
          }
          if (loadedPatient.enrolledPolicies?.length) {
            setClaimPolicyId(loadedPatient.enrolledPolicies[0].policyId);
          }
        }
      } catch (err) {
        if (!silent) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load patient portal.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [authToken, onSessionExpired]
  );

  useEffect(() => {
    loadPortalData(false);
    const intervalId = window.setInterval(() => {
      loadPortalData(true);
    }, 8000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [loadPortalData]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  const selectedDoctor = useMemo(
    () => doctors.find((d) => d.id === reqDoctorId) || doctors[0],
    [doctors, reqDoctorId]
  );

  const selectedHospital = useMemo(
    () =>
      hospitals.find((h) => h.id === (patient?.selectedHospitalId || reqHospitalId)) ||
      hospitals[0],
    [hospitals, patient?.selectedHospitalId, reqHospitalId]
  );

  async function handlePlayVoice(type: 'appointment' | 'daily_meds' | 'traffic_light') {
    if (playingType === type) {
      stopAudio();
      return;
    }

    stopAudio();
    setVoiceError(null);
    setAudioLoadingType(type);

    try {
      const res = await fetch('/api/patient/speak', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ type, language: voiceLanguage }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        audioBase64?: string;
        mimeType?: string;
        voiceScript?: string;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.audioBase64) {
        throw new Error(parsed.errorMessage || 'Voice audio could not be generated right now.');
      }

      const url = base64ToAudioUrl(parsed.data.audioBase64, parsed.data.mimeType || 'audio/wav');
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      setVoiceTranscript(parsed.data.voiceScript || null);
      setPlayingType(type);

      audio.onended = () => {
        stopAudio();
      };
      audio.onerror = () => {
        stopAudio();
        setVoiceError('Audio playback failed on this browser.');
      };

      await audio.play();
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Unable to play spoken audio.');
    } finally {
      setAudioLoadingType(null);
    }
  }

  async function handleSubmitAppointmentRequest(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionBanner(null);

    const chosenSlot = reqCustomSlot.trim() || reqSlot;
    if (!chosenSlot) {
      setActionError('Please choose a flexible appointment time slot.');
      return;
    }

    setReqSubmitting(true);
    try {
      const res = await fetch('/api/patient/appointment-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          hospitalId: reqHospitalId,
          doctorId: reqDoctorId,
          preferredDate: reqDate,
          preferredSlot: chosenSlot,
          visitType: reqVisitType,
          reason: reqReason.trim() || undefined,
        }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        request?: AppointmentRequestRecord;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.request) {
        throw new Error(parsed.errorMessage || 'Unable to submit appointment request.');
      }

      setAppointmentRequests((prev) => [parsed.data!.request!, ...prev]);
      setReqReason('');
      setReqCustomSlot('');
      setActionBanner(
        `Appointment request sent to ${parsed.data.request.hospitalName} for ${parsed.data.request.doctorName} (${parsed.data.request.preferredDate} · ${parsed.data.request.preferredSlot}). Waiting for hospital staff approval.`
      );
      setActiveTab('appointments');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Appointment request failed.');
    } finally {
      setReqSubmitting(false);
    }
  }

  async function handleSelectHospital(hospitalId: string) {
    setActionError(null);
    setActionBanner(null);
    setSelectingHospitalId(hospitalId);
    try {
      const res = await fetch('/api/patient/select-hospital', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ hospitalId }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        patient?: PatientRecord;
        selectedHospital?: HospitalLocation;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.patient) {
        throw new Error(parsed.errorMessage || 'Unable to select hospital.');
      }

      setPatient(parsed.data.patient);
      setReqHospitalId(hospitalId);
      setInventoryHospitalId(hospitalId);
      const docForHospital = doctors.find((d) => d.hospitalId === hospitalId);
      if (docForHospital) {
        setReqDoctorId(docForHospital.id);
        setReqSlot(docForHospital.availableSlots[0] || reqSlot);
      }
      setActionBanner(
        `Selected ${parsed.data.selectedHospital?.name || 'hospital'} as your preferred care location.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update selected hospital.');
    } finally {
      setSelectingHospitalId(null);
    }
  }

  async function handleEnrollPolicy(policyId: string) {
    setActionError(null);
    setActionBanner(null);
    setEnrollingPolicyId(policyId);
    try {
      const res = await fetch('/api/patient/insurance/enroll', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ policyId }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        patient?: PatientRecord;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.patient) {
        throw new Error(parsed.errorMessage || 'Unable to opt into policy.');
      }

      setPatient(parsed.data.patient);
      setClaimPolicyId(policyId);
      setActionBanner('You have opted into this optional insurance policy. You can now submit claims anytime.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Policy enrollment failed.');
    } finally {
      setEnrollingPolicyId(null);
    }
  }

  async function handleSubmitClaim(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionBanner(null);
    setClaimSubmitting(true);
    try {
      const res = await fetch('/api/patient/insurance/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          policyId: claimPolicyId,
          claimAmountInr: Number(claimAmount),
          reason: claimReason.trim(),
        }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        patient?: PatientRecord;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.patient) {
        throw new Error(parsed.errorMessage || 'Unable to submit insurance claim.');
      }

      setPatient(parsed.data.patient);
      setClaimReason('');
      setActionBanner('Insurance claim submitted successfully for hospital billing verification.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Claim submission failed.');
    } finally {
      setClaimSubmitting(false);
    }
  }

  useEffect(() => {
    if (!patient) return;
    setChatMessages((prev) => {
      if (prev.length > 0) return prev;
      return [
        {
          id: `chat-welcome-${patient.id}`,
          role: 'assistant',
          text: `Hello ${patient.name}! I'm your HexaCare AI Care Assistant. You can type a question, send a voice message in ANY language (English, Hindi, Tamil, Telugu, Kannada, Malayalam, Spanish, French, Arabic & more), or upload an image of a prescription or lab report — I'm here to help right away.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    });
  }, [patient]);

  function handleSelectChatImage(file: File | undefined) {
    if (!file) return;
    setChatError(null);
    const looksLikeImage =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
    if (!looksLikeImage) {
      setChatError('Please upload a valid image file (PNG, JPG, WEBP, or GIF).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setChatError('Image must be 12 MB or smaller.');
      return;
    }

    const fallbackReadAsDataUrl = () => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx === -1) {
          setChatError('Unable to read the selected image.');
          return;
        }
        const detectedMime =
          file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg';
        setChatImageAttachment({
          base64: dataUrl.slice(commaIdx + 1),
          mimeType: detectedMime === 'image/jpg' ? 'image/jpeg' : detectedMime,
          previewUrl: dataUrl,
          fileName: file.name,
        });
      };
      reader.onerror = () => setChatError('Unable to read the selected image.');
      reader.readAsDataURL(file);
    };

    // Normalize & downscale large/exotic photos via canvas so Gemini vision always receives a fast, clean JPEG
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1400;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDim) / width));
            width = maxDim;
          } else {
            width = Math.max(1, Math.round((width * maxDim) / height));
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          fallbackReadAsDataUrl();
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.86);
        URL.revokeObjectURL(objectUrl);
        const commaIdx = compressedUrl.indexOf(',');
        if (commaIdx === -1) {
          fallbackReadAsDataUrl();
          return;
        }
        setChatImageAttachment({
          base64: compressedUrl.slice(commaIdx + 1),
          mimeType: 'image/jpeg',
          previewUrl: compressedUrl,
          fileName: file.name,
        });
      } catch {
        URL.revokeObjectURL(objectUrl);
        fallbackReadAsDataUrl();
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      fallbackReadAsDataUrl();
    };
    img.src = objectUrl;
  }

  function handleSelectChatAudioFile(file: File | undefined) {
    if (!file || chatLoading) return;
    setChatError(null);
    const looksLikeAudio =
      file.type.startsWith('audio/') ||
      /\.(mp3|wav|webm|ogg|m4a|mp4|aac|flac)$/i.test(file.name);
    if (!looksLikeAudio) {
      setChatError('Please choose a valid audio voice file (MP3, WAV, M4A, OGG, or WEBM).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setChatError('Audio file must be 12 MB or smaller.');
      return;
    }
    if (chatAudioFileInputRef.current) {
      chatAudioFileInputRef.current.value = '';
    }
    const mime =
      file.type && file.type.startsWith('audio/')
        ? file.type
        : file.name.toLowerCase().endsWith('.mp3')
          ? 'audio/mpeg'
          : file.name.toLowerCase().endsWith('.wav')
            ? 'audio/wav'
            : file.name.toLowerCase().endsWith('.m4a') || file.name.toLowerCase().endsWith('.mp4')
              ? 'audio/mp4'
              : file.name.toLowerCase().endsWith('.ogg')
                ? 'audio/ogg'
                : 'audio/webm';
    void sendAssistantVoiceBlob(file, mime);
  }

  async function playBase64ChatAudio(messageId: string, base64Data: string, mimeType: string) {
    stopAudio();
    const url = base64ToAudioUrl(base64Data, mimeType || 'audio/wav');
    audioUrlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    setChatAudioPlayingId(messageId);
    audio.onended = () => stopAudio();
    audio.onerror = () => {
      stopAudio();
      setChatError('Unable to play audio on this browser.');
    };
    try {
      await audio.play();
    } catch {
      stopAudio();
    }
  }

  async function handlePlayChatMessageAudio(msg: PatientAssistantChatMessage) {
    if (chatAudioPlayingId === msg.id) {
      stopAudio();
      return;
    }
    if (msg.audioUrl) {
      stopAudio();
      const audio = new Audio(msg.audioUrl);
      audioRef.current = audio;
      setChatAudioPlayingId(msg.id);
      audio.onended = () => stopAudio();
      audio.onerror = () => stopAudio();
      await audio.play().catch(() => stopAudio());
      return;
    }

    setChatAudioLoadingId(msg.id);
    setChatError(null);
    try {
      const res = await fetch('/api/patient/assistant-speak', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          text: msg.text,
          language: voiceLanguage,
        }),
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.audioBase64) {
        throw new Error(parsed.errorMessage || 'Unable to generate voice audio.');
      }
      const audioUrl = base64ToAudioUrl(
        parsed.data.audioBase64,
        parsed.data.mimeType || 'audio/wav'
      );
      setChatMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, audioUrl } : m))
      );
      stopAudio();
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      setChatAudioPlayingId(msg.id);
      audio.onended = () => stopAudio();
      audio.onerror = () => stopAudio();
      await audio.play().catch(() => stopAudio());
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to play voice reply.');
    } finally {
      setChatAudioLoadingId(null);
    }
  }

  async function sendAssistantQuestion(questionText: string) {
    const clean = questionText.trim();
    const attachedImg = chatImageAttachment;
    if ((!clean && !attachedImg) || chatLoading) return;

    setChatError(null);
    const userMsg: PatientAssistantChatMessage = {
      id: `chat-u-${Date.now()}`,
      role: 'user',
      text: clean || `Uploaded image: ${attachedImg?.fileName || 'Medical photo'}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      imagePreviewUrl: attachedImg?.previewUrl,
      imageFileName: attachedImg?.fileName,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatInput('');
    setChatImageAttachment(null);
    if (chatImageInputRef.current) {
      chatImageInputRef.current.value = '';
    }
    setChatStatusText(
      attachedImg
        ? 'Analyzing your uploaded image and preparing a clear answer...'
        : 'Checking your chart and writing a clear reply...'
    );
    setChatLoading(true);

    try {
      const res = await fetch('/api/patient/assistant-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          message: clean,
          history: chatMessages.map((m) => ({ role: m.role, text: m.text })),
          language: voiceLanguage,
          ...(attachedImg
            ? {
                imageBase64: attachedImg.base64,
                imageMimeType: attachedImg.mimeType,
              }
            : {}),
        }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        reply?: string;
        timestamp?: string;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.reply) {
        throw new Error(parsed.errorMessage || 'Unable to get an answer from AI Care Assistant.');
      }

      const assistantMsg: PatientAssistantChatMessage = {
        id: `chat-a-${Date.now()}`,
        role: 'assistant',
        text: parsed.data.reply,
        timestamp:
          parsed.data.timestamp ||
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setChatMessages([...nextHistory, assistantMsg]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'AI Care Assistant request failed.');
    } finally {
      setChatLoading(false);
    }
  }

  async function sendAssistantVoiceBlob(audioBlob: Blob, mimeType: string) {
    setChatError(null);
    setChatStatusText('Listening to your voice message (any language) and replying...');
    setChatLoading(true);

    const localAudioUrl = URL.createObjectURL(audioBlob);
    const placeholderUserId = `chat-vu-${Date.now()}`;
    const placeholderUserMsg: PatientAssistantChatMessage = {
      id: placeholderUserId,
      role: 'user',
      text: 'Voice message sent — transcribing...',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isVoiceMessage: true,
      audioUrl: localAudioUrl,
    };

    const priorHistory = chatMessages.map((m) => ({ role: m.role, text: m.text }));
    setChatMessages((prev) => [...prev, placeholderUserMsg]);

    try {
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const idx = result.indexOf(',');
          if (idx === -1) {
            reject(new Error('Could not encode voice recording.'));
            return;
          }
          resolve(result.slice(idx + 1));
        };
        reader.onerror = () => reject(new Error('Could not read voice recording.'));
        reader.readAsDataURL(audioBlob);
      });

      const res = await fetch('/api/patient/assistant-voice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          audioBase64: base64Audio,
          mimeType: mimeType || 'audio/webm',
          history: priorHistory,
          language: voiceLanguage,
          autoSpeak: autoSpeakVoice,
        }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        transcript?: string;
        reply?: string;
        audioBase64?: string;
        audioMimeType?: string;
        timestamp?: string;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.reply) {
        throw new Error(parsed.errorMessage || 'Unable to process voice message right now.');
      }

      const assistantId = `chat-va-${Date.now()}`;
      const replyAudioUrl = parsed.data.audioBase64
        ? base64ToAudioUrl(parsed.data.audioBase64, parsed.data.audioMimeType || 'audio/wav')
        : undefined;

      setChatMessages((prev) => [
        ...prev.map((m) =>
          m.id === placeholderUserId
            ? {
                ...m,
                text: parsed.data?.transcript || 'Voice message',
              }
            : m
        ),
        {
          id: assistantId,
          role: 'assistant',
          text: parsed.data!.reply!,
          timestamp:
            parsed.data!.timestamp ||
            new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          audioUrl: replyAudioUrl,
        },
      ]);

      if (autoSpeakVoice && parsed.data.audioBase64) {
        await playBase64ChatAudio(
          assistantId,
          parsed.data.audioBase64,
          parsed.data.audioMimeType || 'audio/wav'
        );
      }
    } catch (err) {
      setChatMessages((prev) => prev.filter((m) => m.id !== placeholderUserId));
      setChatError(err instanceof Error ? err.message : 'Voice message failed.');
    } finally {
      setChatLoading(false);
    }
  }

  async function handleStartVoiceRecording() {
    if (isRecordingVoice || chatLoading) return;
    setChatError(null);
    stopAudio();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setChatError(
        'Live microphone recording is unavailable in this browser. Tap "Audio Clip" to upload a recorded voice message instead.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedType =
        typeof MediaRecorder !== 'undefined'
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
          : '';

      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      recordingChunksRef.current = [];
      recordingCancelledRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = recordingCancelledRef.current;
        const chunks = [...recordingChunksRef.current];
        const mime = recorder.mimeType || supportedType || 'audio/webm';
        cleanupVoiceRecorder();
        if (wasCancelled || chunks.length === 0) return;
        const blob = new Blob(chunks, { type: mime });
        if (blob.size < 80) {
          setChatError('Voice message was too short. Please tap Voice Message and speak clearly.');
          return;
        }
        void sendAssistantVoiceBlob(blob, mime);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecordingVoice(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => {
          if (s >= 59) {
            recorder.stop();
            return 60;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      cleanupVoiceRecorder();
      setChatError(
        'Microphone access was blocked or unavailable. Allow microphone permission in your browser, or tap "Audio Clip" below to send a voice file directly.'
      );
    }
  }

  function handleStopAndSendVoice() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      recordingCancelledRef.current = false;
      mediaRecorderRef.current.stop();
    }
  }

  function handleCancelVoiceRecording() {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      recordingCancelledRef.current = true;
      mediaRecorderRef.current.stop();
    } else {
      cleanupVoiceRecorder();
    }
  }

  function handleFeedbackSubmitted(
    payload: PublicFeedbackPayload,
    transparencyUpdate?: {
      publicReviews?: PublicHospitalReview[];
      ratingSummary?: HospitalRatingSummary;
    }
  ) {
    setFeedbackList((prev) =>
      prev.map((item) =>
        item.token === payload.token
          ? { ...item, status: payload.status, submission: payload.submission }
          : item
      )
    );
    if (transparencyUpdate?.publicReviews) {
      setPublicReviews(transparencyUpdate.publicReviews);
    }
    if (transparencyUpdate?.ratingSummary) {
      setRatingSummary(transparencyUpdate.ratingSummary);
    }
    setActionBanner(
      `Your ${payload.submission?.overallRating ?? ''}-star feedback has been sent directly back to the Hospital Staff & Doctor Portal${
        payload.submission?.publishToHospitalRatings !== false
          ? ' and published on the transparent Hospital Ratings board.'
          : '.'
      }`
    );
  }

  async function handleSubmitDirectFeedback(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionBanner(null);

    if (fbRating < 1 || fbRating > 5) {
      setActionError('Please select a star rating from 1 to 5.');
      return;
    }
    if (fbComments.trim().length < 5) {
      setActionError('Please enter a short feedback description (at least 5 characters).');
      return;
    }

    setFbSubmitting(true);
    try {
      const res = await fetch('/api/patient/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          hospitalId: fbHospitalId,
          department: fbDepartment,
          overallRating: fbRating,
          recoveryFeeling: fbFeeling,
          medicinesEasyToFollow: fbClarity,
          comments: fbComments.trim(),
          publishToHospitalRatings: fbPublishPublic,
        }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const parsed = await parseApiResponse<{
        record?: FeedbackRequestRecord;
        publicReviews?: PublicHospitalReview[];
        ratingSummary?: HospitalRatingSummary;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.record) {
        throw new Error(parsed.errorMessage || 'Unable to submit your feedback.');
      }

      setFeedbackList((prev) => [parsed.data!.record!, ...prev]);
      if (parsed.data.publicReviews) setPublicReviews(parsed.data.publicReviews);
      if (parsed.data.ratingSummary) setRatingSummary(parsed.data.ratingSummary);
      setFbComments('');
      setActionBanner(
        `Thank you! Your ${fbRating}-star rating and review were sent to the Hospital Staff & Doctor Portal${
          fbPublishPublic ? ' and are now live on the Hospital Ratings board.' : '.'
        }`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setFbSubmitting(false);
    }
  }

  if (loading && !patient) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg p-8 flex items-center gap-3 text-sm text-slate-700">
          <Loader2 className="w-5 h-5 text-teal-700 animate-spin" />
          <span>Loading your personal HexaCare Patient Portal...</span>
        </div>
      </div>
    );
  }

  if (loadError && !patient) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 text-red-700 text-sm font-semibold">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>Unable to Open Patient Portal</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{loadError}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadPortalData(false)}
              className="h-9 px-4 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
            >
              Log Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!patient) return null;

  const prescriptions = patient.prescriptionRecords ?? [];
  const labReports = patient.labReports ?? [];
  const trackingCheckpoints = patient.trackingCheckpoints ?? [];
  const reminderMails = patient.reminderMails ?? [];
  const followUpTasks = patient.followUpTasks ?? [];
  const enrolledPolicies = patient.enrolledPolicies ?? [];
  const insuranceClaims = patient.insuranceClaims ?? [];
  const approvedPlanItems = patient.interventions.filter((i) => i.approved);
  const riskFactorsIncreasing = patient.drivers.filter((d) => d.direction === 'increases');
  const riskFactorsProtective = patient.drivers.filter((d) => d.direction === 'decreases');

  const diagAndMedsText = `${patient.primaryDiagnosis} ${patient.medications.join(' ')} ${labReports.map((r) => `${r.title} ${r.category} ${r.summaryFindings}`).join(' ')}`.toLowerCase();
  const hasDiabetes =
    diagAndMedsText.includes('diabetes') ||
    diagAndMedsText.includes('sugar') ||
    diagAndMedsText.includes('glucose') ||
    diagAndMedsText.includes('metformin') ||
    diagAndMedsText.includes('insulin');

  const viralReport = labReports.find(
    (r) =>
      r.category === 'Viral Fever & Infection Panel' ||
      r.title.toLowerCase().includes('viral fever')
  );
  const hasViralFever =
    patient.primaryDiagnosis.toLowerCase().includes('fever') ||
    patient.primaryDiagnosis.toLowerCase().includes('viral') ||
    (viralReport ? viralReport.status !== 'Normal' : false);

  const filteredLabReports = labReports.filter((rep) => {
    if (reportFilter === 'All') return true;
    const cat = rep.category.toLowerCase();
    const title = rep.title.toLowerCase();
    if (reportFilter === 'Viral Fever') {
      return cat.includes('viral') || cat.includes('fever') || title.includes('viral') || title.includes('fever');
    }
    if (reportFilter === 'Blood Tests') {
      return cat.includes('blood') || cat.includes('diabetes') || title.includes('blood') || title.includes('cbc');
    }
    if (reportFilter === 'Urine Tests') {
      return cat.includes('urine') || title.includes('urine');
    }
    return (
      !cat.includes('viral') &&
      !cat.includes('blood') &&
      !cat.includes('urine')
    );
  });

  const inspectedHospital =
    hospitals.find((h) => h.id === inventoryHospitalId) || selectedHospital;

  const riskBadgeClass =
    patient.riskTier === 'High'
      ? 'text-red-700 bg-red-50 border-red-200'
      : patient.riskTier === 'Moderate'
        ? 'text-amber-800 bg-amber-50 border-amber-200'
        : 'text-emerald-800 bg-emerald-50 border-emerald-200';

  const pendingFeedbackForms = feedbackList.filter((item) => item.status === 'Sent');
  const submittedFeedbackForms = feedbackList.filter(
    (item) => item.status === 'Submitted' && item.submission
  );

  const navTabs: Array<{
    id: PatientTab;
    label: string;
    Icon: typeof Activity;
    count?: number;
    hasCapsuleEnd?: boolean;
  }> = [
    {
      id: 'monitoring',
      label: 'Monitoring',
      Icon: HeartPulse,
    },
    {
      id: 'tracking',
      label: 'Condition Tracking',
      Icon: TrendingUp,
      count: trackingCheckpoints.length,
    },
    {
      id: 'request_appointment',
      label: 'Request Appointment',
      Icon: CalendarPlus,
    },
    {
      id: 'appointments',
      label: 'Appointments',
      Icon: CalendarCheck,
      count: appointmentRequests.length || undefined,
    },
    {
      id: 'health_reports',
      label: 'Health Reports',
      Icon: FileSpreadsheet,
      count: labReports.length,
    },
    {
      id: 'prescriptions',
      label: 'Prescriptions',
      Icon: Activity,
      count: prescriptions.length || patient.dailyMedications.length,
      hasCapsuleEnd: true,
    },
    {
      id: 'feedback',
      label: 'Feedback & Ratings',
      Icon: Star,
      count: pendingFeedbackForms.length > 0 ? pendingFeedbackForms.length : undefined,
    },
    {
      id: 'ai_assistant',
      label: 'AI Care Assistant',
      Icon: Bot,
    },
    {
      id: 'nearby_hospitals',
      label: 'Nearby Hospitals',
      Icon: Building2,
      count: hospitals.length,
    },
    {
      id: 'inventory',
      label: 'Inventory & Beds',
      Icon: BedDouble,
    },
    {
      id: 'insurance',
      label: 'Insurance',
      Icon: ShieldPlus,
    },
  ];

  const activeNavMeta = navTabs.find((t) => t.id === activeTab) || navTabs[0];
  const ActiveNavIcon = activeNavMeta.Icon;

  const suggestedDoubts = [
    hasDiabetes
      ? 'What do my diabetes and blood sugar numbers mean today, and what food should I avoid?'
      : `Explain my ${patient.primaryDiagnosis} condition and latest vitals in simple words.`,
    'Do I have any signs of viral fever or infection in my blood and urine test reports?',
    'When and how should I take each capsule or tablet prescribed for me?',
    'Which HexaCare specialist should I consult for my next checkup?',
  ];

  function handleSafeLogout() {
    stopAudio();
    cleanupVoiceRecorder();
    onLogout();
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Desktop Left Sidebar (w-64) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
          <div className="flex items-center gap-2 min-w-0">
            <HexaCareLogo size="sm" showWordmark />
            <span className="text-[11px] font-semibold text-teal-700 whitespace-nowrap">
              · Patient
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto" aria-label="Patient Portal Tabs">
          {navTabs.map((tab) => {
            const Icon = tab.Icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`group w-full flex items-center justify-between px-3 py-2.5 text-xs rounded-lg border transition-all duration-150 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-teal-700 text-white border-teal-700 shadow-sm font-semibold translate-x-0.5'
                    : 'bg-white text-slate-700 font-medium border-transparent hover:bg-teal-50 hover:text-teal-950 hover:border-teal-300 hover:shadow-sm hover:translate-x-1'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      active ? 'text-white' : 'text-slate-500 group-hover:text-teal-700'
                    }`}
                  />
                  <span className="truncate">{tab.label}</span>
                  {tab.hasCapsuleEnd && <CapsuleSymbol className="w-4 h-4" />}
                </span>
                {tab.count !== undefined && (
                  <span
                    className={`text-[11px] font-mono font-semibold tabular-nums ml-2 ${
                      active ? 'text-teal-100' : 'text-slate-500 group-hover:text-teal-800'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          <div>
            <div className="font-semibold text-slate-950 truncate">{patient.name}</div>
            <div className="mt-0.5 text-[11px] text-slate-500 font-mono truncate">
              {patient.phone}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSafeLogout}
            className="w-full h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-red-600 hover:text-white border border-slate-200 hover:border-red-600 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-full bg-white h-full border-r border-slate-200 flex flex-col z-50">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <HexaCareLogo size="sm" showWordmark />
                <span className="text-[11px] font-semibold text-teal-700">· Patient</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-950 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
              {navTabs.map((tab) => {
                const Icon = tab.Icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setMobileNavOpen(false);
                    }}
                    className={`group w-full flex items-center justify-between px-3 py-2.5 text-xs rounded-lg border transition-all duration-150 cursor-pointer ${
                      active
                        ? 'bg-teal-700 text-white border-teal-700 shadow-sm font-semibold'
                        : 'bg-white text-slate-700 font-medium border-transparent hover:bg-teal-50 hover:text-teal-950 hover:border-teal-300 hover:shadow-sm'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-white' : 'text-slate-500 group-hover:text-teal-700'
                        }`}
                      />
                      <span>{tab.label}</span>
                      {tab.hasCapsuleEnd && <CapsuleSymbol className="w-4 h-4" />}
                    </span>
                    {tab.count !== undefined && (
                      <span
                        className={`text-[11px] font-mono font-semibold tabular-nums ${
                          active ? 'text-teal-100' : 'text-slate-500 group-hover:text-teal-800'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSafeLogout}
                className="w-full h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 rounded-md transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 bg-white/95 border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-10 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open patient navigation"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-950 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 truncate">
              <ActiveNavIcon className="w-4 h-4 shrink-0 text-teal-700" />
              <span>{activeNavMeta.label}</span>
              {activeNavMeta.hasCapsuleEnd && <CapsuleSymbol className="w-4 h-4" />}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Preferred language"
              value={voiceLanguage}
              onChange={(e) => {
                stopAudio();
                setVoiceLanguage(e.target.value as SupportedLanguage);
              }}
              className="h-9 px-2.5 text-xs font-medium bg-white border border-slate-300 hover:border-teal-500 rounded-md text-slate-800 focus:outline-none focus:border-teal-600 transition-colors cursor-pointer"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => loadPortalData(false)}
              disabled={loading}
              className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-teal-50 hover:text-teal-900 hover:border-teal-300 border border-slate-300 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleSafeLogout}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-red-600 hover:text-white border border-slate-300 hover:border-red-600 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Log Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Patient Header Overview */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                <span className="font-semibold text-teal-800">{patient.department}</span>
                <span>·</span>
                <span>{selectedHospital.name}</span>
                <span>·</span>
                <span>Signed in as {staffProfile.staffId}</span>
              </div>
              <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-950">
                Hello, {patient.name}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <div
                className={`px-3 py-1.5 border rounded-md text-xs font-medium flex items-center gap-1.5 ${riskBadgeClass}`}
              >
                {patient.riskTier === 'High' ? (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {patient.riskTier} Priority · <span className="font-mono">{patient.riskScore}%</span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('request_appointment')}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Request Doctor Visit</span>
              </button>
            </div>
          </section>

          {/* Pending Hospital Feedback Alert Strip */}
          {pendingFeedbackForms.length > 0 && activeTab !== 'feedback' && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-950">
                <MessageSquareText className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">
                    Your hospital care team sent you {pendingFeedbackForms.length} feedback{' '}
                    {pendingFeedbackForms.length === 1 ? 'form' : 'forms'}.
                  </span>{' '}
                  Share your 1–5 star rating and recovery details — your response goes directly back to your doctor and care team.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('feedback')}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Star className="w-3.5 h-3.5" />
                <span>Fill Feedback Form</span>
              </button>
            </div>
          )}

          {actionBanner && (
            <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-md text-xs text-teal-900 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span>{actionBanner}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                className="text-teal-800 font-medium underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {actionError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-red-800 font-medium underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {voiceError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
              {voiceError}
            </div>
          )}

          {voiceTranscript && playingType && (
            <div className="p-4 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-950 space-y-1">
              <div className="flex items-center justify-between font-semibold text-teal-800">
                <span>Speaking in {voiceLanguage}</span>
                <button
                  type="button"
                  onClick={stopAudio}
                  className="inline-flex items-center gap-1 text-red-700 hover:text-red-900 cursor-pointer"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Stop Audio</span>
                </button>
              </div>
              <p className="leading-relaxed">{voiceTranscript}</p>
            </div>
          )}

          {/* ==================== 1. MONITORING PAGE ==================== */}
          {activeTab === 'monitoring' && (
            <div className="space-y-6">
              {/* Self-Explanatory Awareness Cards (Diabetes, Viral Fever, General Condition) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div
                  className={`bg-white border rounded-lg p-5 space-y-3 transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md hover:-translate-y-0.5 ${
                    hasDiabetes ? 'border-amber-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <DiagnosticVisualIcon kind="diabetes" className="w-8 h-8" />
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Diabetes Monitoring
                        </div>
                        <div className="text-sm font-bold text-slate-950">
                          {hasDiabetes ? 'Diabetes Care Active' : 'No Diabetes Flagged'}
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {hasDiabetes
                      ? 'Your hospital chart shows blood sugar / diabetes management. Check fasting sugar regularly, avoid sugary drinks, and take your sugar tablets on schedule.'
                      : 'Diabetes is not listed as an active condition in your chart. Maintain balanced meals and annual blood glucose screening.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setReportFilter('Blood Tests');
                      setActiveTab('health_reports');
                    }}
                    className="text-xs font-medium text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Check Blood Sugar Reports</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div
                  className={`bg-white border rounded-lg p-5 space-y-3 transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md hover:-translate-y-0.5 ${
                    hasViralFever ? 'border-amber-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <DiagnosticVisualIcon kind="fever" className="w-8 h-8" />
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Viral Fever Status
                        </div>
                        <div className="text-sm font-bold text-slate-950">
                          {hasViralFever ? 'Fever Under Observation' : 'Afebrile (Normal Temp)'}
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {viralReport
                      ? viralReport.summaryFindings
                      : 'Check body temperature if you experience chills, fatigue, or body aches.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setReportFilter('Viral Fever');
                      setActiveTab('health_reports');
                    }}
                    className="text-xs font-medium text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>View Viral Fever Panel</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md hover:-translate-y-0.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <HeartPulse className="w-7 h-7 text-teal-700 shrink-0" />
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Primary Health Condition
                        </div>
                        <div className="text-sm font-bold text-slate-950">
                          {patient.primaryDiagnosis}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <div className="p-2 bg-slate-50 rounded border border-slate-200">
                      <div className="text-[10px] text-slate-500">Blood Pressure</div>
                      <div className="font-mono font-semibold text-slate-900">
                        {patient.bloodPressure || 'Normal'}
                      </div>
                    </div>
                    <div className="p-2 bg-slate-50 rounded border border-slate-200">
                      <div className="text-[10px] text-slate-500">Recovery Trend</div>
                      <div className="font-semibold text-slate-900 truncate">
                        {patient.medicationResponse || 'Baseline'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Care Factors & Clinician Notes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-950">
                        What Needs Your Attention at Home
                      </h2>
                      <p className="text-xs text-slate-500">
                        Why your hospital team is monitoring these risk factors closely.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePlayVoice('traffic_light')}
                      disabled={audioLoadingType === 'traffic_light'}
                      className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {audioLoadingType === 'traffic_light' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : playingType === 'traffic_light' ? (
                        <VolumeX className="w-3.5 h-3.5" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {playingType === 'traffic_light' ? 'Stop' : `Listen (${voiceLanguage})`}
                      </span>
                    </button>
                  </div>

                  {riskFactorsIncreasing.length === 0 ? (
                    <div className="p-4 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
                      No elevated risk warnings right now. Keep following your routine care plan.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {riskFactorsIncreasing.map((driver) => (
                        <div
                          key={driver.feature}
                          className="p-3.5 bg-red-50/50 border border-red-200 rounded-md space-y-1 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-950">{driver.label}</span>
                            <span className="font-mono text-red-700 font-semibold">
                              {driver.observedValue}
                            </span>
                          </div>
                          <p className="text-slate-700">{driver.clinicalRationale}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {riskFactorsProtective.length > 0 && (
                    <div className="pt-2 space-y-2">
                      <div className="text-xs font-semibold text-emerald-800">
                        Positive Health Signs Protecting You
                      </div>
                      {riskFactorsProtective.map((driver) => (
                        <div
                          key={driver.feature}
                          className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-md text-xs"
                        >
                          <div className="flex items-center justify-between font-medium text-slate-900">
                            <span>{driver.label}</span>
                            <span className="font-mono text-emerald-700">{driver.observedValue}</span>
                          </div>
                          <p className="mt-0.5 text-slate-600">{driver.clinicalRationale}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="text-sm font-semibold text-slate-950">
                      Doctor & Care Team Recovery Goals
                    </h2>
                    <p className="text-xs text-slate-500">
                      Approved plan by {patient.reviewedBy || patient.appointment.doctorName}
                    </p>
                  </div>

                  {patient.clinicianNotes && (
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed">
                      <span className="font-semibold text-slate-900">Doctor Note: </span>
                      {patient.clinicianNotes}
                    </div>
                  )}

                  <div className="space-y-2">
                    {approvedPlanItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 border border-slate-200 rounded-md flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                          <span className="font-medium text-slate-900">{item.title}</span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                          {item.timeframe}
                        </span>
                      </div>
                    ))}
                  </div>

                  {patient.symptomTrafficLight && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 text-[11px]">
                      <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded">
                        <div className="font-semibold text-emerald-800 mb-1">Safe (Green)</div>
                        <ul className="space-y-1 text-emerald-950 list-disc pl-3.5">
                          {patient.symptomTrafficLight.greenSigns.slice(0, 2).map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded">
                        <div className="font-semibold text-amber-800 mb-1">Call Today</div>
                        <ul className="space-y-1 text-amber-950 list-disc pl-3.5">
                          {patient.symptomTrafficLight.amberSigns.slice(0, 2).map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="p-2.5 bg-red-50 border border-red-200 rounded">
                        <div className="font-semibold text-red-800 mb-1">Urgent Hospital</div>
                        <ul className="space-y-1 text-red-950 list-disc pl-3.5">
                          {patient.symptomTrafficLight.redSigns.slice(0, 2).map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ==================== 2. CONDITION TRACKING PAGE ==================== */}
          {activeTab === 'tracking' && (
            <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
              <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-slate-950">
                    Health Condition Tracking Over Time
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Track your progress from discharge through your 1st doctor appointment, 2nd doctor appointment, and general recovery.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('request_appointment')}
                  className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Book Next Check-Up</span>
                </button>
              </div>

              <div className="space-y-4">
                {trackingCheckpoints.map((cp, index) => {
                  const statusColor =
                    cp.status === 'Completed'
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : cp.status === 'Needs Attention'
                        ? 'text-red-700 bg-red-50 border-red-200'
                        : 'text-amber-800 bg-amber-50 border-amber-200';
                  return (
                    <div
                      key={cp.id}
                      className="flex gap-4 items-stretch"
                    >
                      <div className="flex flex-col items-center">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-mono font-bold border ${
                            cp.status === 'Completed'
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {index + 1}
                        </div>
                        {index < trackingCheckpoints.length - 1 && (
                          <div className="w-0.5 flex-1 bg-slate-200 my-1" />
                        )}
                      </div>

                      <div className="flex-1 p-4 border border-slate-200 rounded-lg bg-slate-50/50 space-y-2 mb-1 transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/35 hover:shadow-md hover:-translate-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-slate-950">{cp.stage}</div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {cp.date} · {cp.clinicianName}
                            </div>
                          </div>
                          <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded border ${statusColor}`}>
                            {cp.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-700">
                          {cp.bloodPressure && (
                            <span className="px-2 py-0.5 bg-white border border-slate-200 rounded">
                              BP: {cp.bloodPressure}
                            </span>
                          )}
                          {cp.keyMetric && (
                            <span className="px-2 py-0.5 bg-white border border-slate-200 rounded">
                              {cp.keyMetric}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed">
                          {cp.conditionSummary}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* ==================== 3. REQUEST APPOINTMENT PAGE ==================== */}
          {activeTab === 'request_appointment' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSubmitAppointmentRequest}
                className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4"
              >
                <div className="pb-3 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-950">
                    Request a Doctor Appointment
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Choose your hospital, preferred doctor, and flexible timing. Hospital staff will review and confirm the booking.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select Hospital *
                  </label>
                  <select
                    value={reqHospitalId}
                    onChange={(e) => {
                      const nextHosp = e.target.value;
                      setReqHospitalId(nextHosp);
                      const firstDoc = doctors.find((d) => d.hospitalId === nextHosp);
                      if (firstDoc) {
                        setReqDoctorId(firstDoc.id);
                        setReqSlot(firstDoc.availableSlots[0] || reqSlot);
                      }
                    }}
                    className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  >
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.area} · {h.distanceKm} km)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select Available Doctor *
                  </label>
                  <select
                    value={reqDoctorId}
                    onChange={(e) => {
                      const docId = e.target.value;
                      setReqDoctorId(docId);
                      const doc = doctors.find((d) => d.id === docId);
                      if (doc) {
                        setReqHospitalId(doc.hospitalId);
                        setReqSlot(doc.availableSlots[0] || reqSlot);
                      }
                    }}
                    className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} — {d.department} ({d.experienceYears} yrs · {d.hospitalName})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Preferred Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={reqDate}
                      onChange={(e) => setReqDate(e.target.value)}
                      className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Visit Mode
                    </label>
                    <select
                      value={reqVisitType}
                      onChange={(e) =>
                        setReqVisitType(e.target.value as AppointmentRequestRecord['visitType'])
                      }
                      className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-md"
                    >
                      <option value="In-Person Clinic">In-Person Clinic</option>
                      <option value="Telehealth Video">Telehealth Video</option>
                      <option value="Home Nurse Visit">Home Nurse Visit</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Flexible Time Slots for {selectedDoctor?.name}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(selectedDoctor?.availableSlots || []).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => {
                          setReqSlot(slot);
                          setReqCustomSlot('');
                        }}
                        className={`px-3 py-1.5 text-xs font-mono rounded-md border cursor-pointer ${
                          reqSlot === slot && !reqCustomSlot.trim()
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={reqCustomSlot}
                    onChange={(e) => setReqCustomSlot(e.target.value)}
                    placeholder="Or enter your own flexible timing (e.g., After 4:00 PM)"
                    className="mt-2.5 w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Reason / Symptoms for Doctor
                  </label>
                  <textarea
                    rows={3}
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                    placeholder="e.g., Review fasting sugar report, check fever recovery, or adjust medicines..."
                    className="w-full p-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={reqSubmitting}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md cursor-pointer"
                >
                  {reqSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Send Appointment Request to Hospital Staff</span>
                </button>
              </form>

              <div className="lg:col-span-5 space-y-4">
                <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <Stethoscope className="w-5 h-5 text-teal-700 shrink-0" />
                    <div>
                      <div className="text-sm font-semibold text-slate-950">
                        {selectedDoctor?.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {selectedDoctor?.department} · {selectedDoctor?.experienceYears} Years Exp.
                      </div>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                    <div>
                      Hospital: <span className="font-medium text-slate-900">{selectedDoctor?.hospitalName}</span>
                    </div>
                    <div>
                      Clinic Room: <span className="font-mono text-slate-900">{selectedDoctor?.clinicRoom}</span>
                    </div>
                    <div>
                      OPD Hours: <span className="font-mono text-slate-900">{selectedDoctor?.timings}</span>
                    </div>
                  </div>
                </section>

                <section className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-2 text-xs text-slate-700">
                  <div className="font-semibold text-slate-950">How Booking Approval Works</div>
                  <p className="leading-relaxed">
                    1. Your selected doctor and flexible slot go straight to the HexaCare Hospital Staff queue.
                  </p>
                  <p className="leading-relaxed">
                    2. Once approved by a Doctor or Nurse / Staff member, your appointment status changes to{' '}
                    <span className="font-semibold text-emerald-700">Approved & Booked</span> automatically.
                  </p>
                </section>
              </div>
            </div>
          )}

          {/* ==================== 4. APPOINTMENTS TAB ==================== */}
          {activeTab === 'appointments' && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-950">
                      Confirmed Hospital Appointment
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Official appointment details booked for you by your care team.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePlayVoice('appointment')}
                    disabled={audioLoadingType === 'appointment'}
                    className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {audioLoadingType === 'appointment' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : playingType === 'appointment' ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {playingType === 'appointment'
                        ? 'Stop Voice'
                        : `Play Voice (${voiceLanguage})`}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 bg-teal-50/60 border border-teal-200 rounded-md transition-all duration-150 hover:border-teal-500 hover:shadow-md hover:-translate-y-0.5">
                    <div className="text-[11px] text-teal-800 font-medium">Doctor & Department</div>
                    <div className="mt-1 text-sm font-semibold text-slate-950">
                      {patient.appointment.doctorName}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {patient.appointment.department}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-md transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md hover:-translate-y-0.5">
                    <div className="text-[11px] text-slate-500 font-medium">Date & Time Slot</div>
                    <div className="mt-1 text-sm font-semibold font-mono text-slate-950">
                      {patient.appointment.date}
                    </div>
                    <div className="mt-0.5 text-xs font-mono text-slate-700">
                      {patient.appointment.timeSlot}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-md transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md hover:-translate-y-0.5">
                    <div className="text-[11px] text-slate-500 font-medium">Location & Visit Type</div>
                    <div className="mt-1 text-sm font-semibold text-slate-950">
                      {patient.appointment.clinicRoom}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {patient.appointment.visitType}
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-md transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md hover:-translate-y-0.5">
                    <div className="text-[11px] text-slate-500 font-medium">Booking Status</div>
                    <div className="mt-1 text-sm font-semibold text-emerald-700">
                      {patient.appointment.status}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {patient.appointment.urgency}
                    </div>
                  </div>
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-950">
                      Your Submitted Appointment Requests ({appointmentRequests.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Live status showing pending, staff-approved, and declined slot requests.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('request_appointment')}
                    className="h-8 px-3 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    + New Request
                  </button>
                </div>

                {appointmentRequests.length === 0 ? (
                  <div className="p-6 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-500 text-center">
                    No custom appointment requests submitted yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {appointmentRequests.map((req) => {
                      const badgeStyle =
                        req.status === 'Approved & Booked'
                          ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                          : req.status === 'Declined'
                            ? 'text-red-700 bg-red-50 border-red-200'
                            : 'text-amber-800 bg-amber-50 border-amber-200';
                      return (
                        <div
                          key={req.id}
                          className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/35 hover:shadow-md hover:-translate-y-0.5"
                        >
                          <div className="space-y-1">
                            <div className="font-semibold text-slate-950">
                              {req.doctorName} · {req.department}
                            </div>
                            <div className="text-slate-600">
                              {req.hospitalName} · {req.visitType}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Reason: {req.reason}
                              {req.reviewNote ? ` · Staff Note: ${req.reviewNote}` : ''}
                            </div>
                          </div>
                          <div className="sm:text-right space-y-1 shrink-0">
                            <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded border ${badgeStyle}`}>
                              {req.status}
                            </span>
                            <div className="font-mono text-slate-700">
                              {req.preferredDate} · {req.preferredSlot}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {followUpTasks.length > 0 && (
                <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-950">
                    Care Coordinator Follow-Up Tasks ({followUpTasks.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {followUpTasks.map((task) => (
                      <div
                        key={task.id}
                        className="p-3.5 border border-slate-200 rounded-md bg-slate-50 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-950">{task.title}</span>
                          <span className="font-semibold text-teal-800">{task.status}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {task.category} · Due {task.dueDate}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ==================== 5. HEALTH REPORTS TAB ==================== */}
          {activeTab === 'health_reports' && (
            <div className="space-y-6">
              {/* Visual Diagnostic Overview Strip (Viral Fever, Blood Tests, Urine Tests) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setReportFilter('Viral Fever')}
                  className={`text-left p-4 bg-white border rounded-lg flex items-center gap-3 cursor-pointer transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/35 hover:shadow-md hover:-translate-y-0.5 ${
                    reportFilter === 'Viral Fever' ? 'border-teal-600 ring-1 ring-teal-600 shadow-sm' : 'border-slate-200'
                  }`}
                >
                  <DiagnosticVisualIcon kind="fever" className="w-9 h-9" />
                  <div>
                    <div className="text-xs font-semibold text-slate-950">Viral Fever Panel</div>
                    <div className="text-[11px] text-slate-600">
                      {hasViralFever ? 'Active Observation' : 'No Active Viral Fever'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setReportFilter('Blood Tests')}
                  className={`text-left p-4 bg-white border rounded-lg flex items-center gap-3 cursor-pointer transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/35 hover:shadow-md hover:-translate-y-0.5 ${
                    reportFilter === 'Blood Tests' ? 'border-teal-600 ring-1 ring-teal-600 shadow-sm' : 'border-slate-200'
                  }`}
                >
                  <DiagnosticVisualIcon kind="blood" className="w-9 h-9" />
                  <div>
                    <div className="text-xs font-semibold text-slate-950">Blood Test Reports</div>
                    <div className="text-[11px] text-slate-600">
                      CBC, Sugar, Platelets & CRP
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setReportFilter('Urine Tests')}
                  className={`text-left p-4 bg-white border rounded-lg flex items-center gap-3 cursor-pointer transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/35 hover:shadow-md hover:-translate-y-0.5 ${
                    reportFilter === 'Urine Tests' ? 'border-teal-600 ring-1 ring-teal-600 shadow-sm' : 'border-slate-200'
                  }`}
                >
                  <DiagnosticVisualIcon kind="urine" className="w-9 h-9" />
                  <div>
                    <div className="text-xs font-semibold text-slate-950">Urine Test Reports</div>
                    <div className="text-[11px] text-slate-600">
                      Routine Examination & Microscopy
                    </div>
                  </div>
                </button>
              </div>

              <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-950">
                      Blood, Urine, Viral Fever & Health Reports ({filteredLabReports.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Uploaded and updated directly by your hospital doctor and nursing staff.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(['All', 'Viral Fever', 'Blood Tests', 'Urine Tests', 'Other'] as ReportCategoryFilter[]).map(
                      (cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setReportFilter(cat)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer ${
                            reportFilter === cat
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {cat}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {filteredLabReports.length === 0 ? (
                  <div className="p-8 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-500 text-center">
                    No reports in this category yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredLabReports.map((rep) => {
                      const statusClass =
                        rep.status === 'Critical'
                          ? 'text-red-700 bg-red-50 border-red-200'
                          : rep.status === 'Attention Needed'
                            ? 'text-amber-800 bg-amber-50 border-amber-200'
                            : 'text-emerald-800 bg-emerald-50 border-emerald-200';
                      const iconKind = rep.category.toLowerCase().includes('urine')
                        ? 'urine'
                        : rep.category.toLowerCase().includes('viral')
                          ? 'fever'
                          : rep.category.toLowerCase().includes('diabetes')
                            ? 'diabetes'
                            : 'blood';
                      return (
                        <div
                          key={rep.id}
                          className="p-5 border border-slate-200 rounded-lg bg-white space-y-3 transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md hover:-translate-y-0.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <DiagnosticVisualIcon kind={iconKind} className="w-7 h-7 mt-0.5" />
                              <div>
                                <div className="text-sm font-semibold text-slate-950">{rep.title}</div>
                                <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-2">
                                  <span>{rep.category}</span>
                                  <span>·</span>
                                  <span className="font-mono text-slate-700">
                                    {rep.reportDate} {rep.reportTime}
                                  </span>
                                  <span>·</span>
                                  <span>By {rep.uploadedBy}</span>
                                </div>
                              </div>
                            </div>

                            <span
                              className={`text-[11px] font-semibold px-2.5 py-0.5 border rounded whitespace-nowrap self-start ${statusClass}`}
                            >
                              {rep.status}
                            </span>
                          </div>

                          {rep.keyMetrics && (
                            <div className="p-3 bg-slate-50 border border-slate-200 rounded font-mono text-xs text-slate-900">
                              {rep.keyMetrics}
                            </div>
                          )}

                          <p className="text-xs text-slate-700 leading-relaxed">{rep.summaryFindings}</p>
                          {rep.notes && (
                            <div className="text-xs text-slate-500">Care Note: {rep.notes}</div>
                          )}

                          {rep.attachment && (
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                              {rep.attachment.mimeType.startsWith('image/') && (
                                <img
                                  src={rep.attachment.dataUrl}
                                  alt={rep.title}
                                  className="max-h-56 rounded border border-slate-200 object-contain"
                                />
                              )}
                              <div>
                                <a
                                  href={rep.attachment.dataUrl}
                                  download={rep.attachment.fileName}
                                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900 underline"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download {rep.attachment.fileName}</span>
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {patient.dischargeSummary && (
                <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-950">
                      {patient.dischargeSummary.summaryTitle}
                    </h3>
                    <span className="text-xs text-slate-500">{patient.dischargeSummary.language}</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {patient.dischargeSummary.plainLanguageOverview}
                  </p>
                </section>
              )}

              {pendingFeedbackForms.length > 0 && (
                <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-700">
                    <MessageSquareText className="w-4 h-4 text-teal-700 shrink-0" />
                    <span>
                      You have{' '}
                      <span className="font-semibold text-slate-950">
                        {pendingFeedbackForms.length} pending hospital feedback{' '}
                        {pendingFeedbackForms.length === 1 ? 'form' : 'forms'}
                      </span>{' '}
                      waiting in Feedback &amp; Ratings.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('feedback')}
                    className="h-8 px-3 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Feedback &amp; Ratings
                  </button>
                </section>
              )}
            </div>
          )}

          {/* ==================== 6. PRESCRIPTIONS TAB (with Capsule symbol) ==================== */}
          {activeTab === 'prescriptions' && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                  <div className="flex items-center gap-2.5">
                    <CapsuleSymbol className="w-6 h-6" />
                    <div>
                      <h2 className="text-base font-bold text-slate-950 flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 rounded-md bg-teal-100/90 text-teal-950 border border-teal-200">
                          Prescription Reports &amp; Medicine Schedule
                        </span>
                        <CapsuleSymbol className="w-5 h-5" />
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Dated prescriptions uploaded by your doctor or nursing team with capsule/tablet timings.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePlayVoice('daily_meds')}
                    disabled={audioLoadingType === 'daily_meds'}
                    className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 transition-all hover:shadow-sm cursor-pointer"
                  >
                    {audioLoadingType === 'daily_meds' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : playingType === 'daily_meds' ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {playingType === 'daily_meds'
                        ? 'Stop Voice'
                        : `Play Medicine Voice (${voiceLanguage})`}
                    </span>
                  </button>
                </div>

                {prescriptions.length === 0 ? (
                  <div className="p-6 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-500 text-center">
                    No dated prescriptions uploaded yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {prescriptions.map((rx) => (
                      <div
                        key={rx.id}
                        className="p-4 border border-slate-200 rounded-lg bg-white space-y-2 text-xs transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/35 hover:shadow-md hover:-translate-y-0.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <MedicineVisualIcon form={rx.form} color="#0F766E" count={1} />
                            <div className="text-sm font-semibold text-slate-950 flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-900 font-bold">
                                {rx.medicineName}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="font-normal text-slate-700">{rx.dosage}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] font-mono text-teal-800 font-medium">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {rx.prescribedDate}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {rx.prescribedTime}
                            </span>
                          </div>
                        </div>

                        <div className="text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-medium text-slate-900">
                            Take: {rx.slots.join(' & ')}
                          </span>
                          <span>·</span>
                          <span>{rx.mealTiming}</span>
                          {rx.durationDays && (
                            <>
                              <span>·</span>
                              <span>Duration: {rx.durationDays}</span>
                            </>
                          )}
                          <span>·</span>
                          <span className="text-slate-500">
                            Prescribed by {rx.prescribedBy}
                          </span>
                        </div>

                        {rx.instructions && <p className="text-slate-600">{rx.instructions}</p>}

                        {rx.attachment && (
                          <div className="pt-1">
                            <a
                              href={rx.attachment.dataUrl}
                              download={rx.attachment.fileName}
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-700 hover:text-teal-900 underline"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download {rx.attachment.fileName}</span>
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                  {SLOT_META.map(({ slot, timeLabel, cue, Icon }) => {
                    const slotMeds = patient.dailyMedications.filter((m) => m.slots.includes(slot));
                    return (
                      <div
                        key={slot}
                        className="p-4 border border-slate-200 rounded-lg bg-slate-50/70 space-y-2.5 transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/30 hover:shadow-md hover:-translate-y-0.5"
                      >
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                            <Icon className="w-4 h-4 text-teal-700" />
                            <span>{slot}</span>
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            {timeLabel} ({cue})
                          </span>
                        </div>
                        {slotMeds.length === 0 ? (
                          <div className="text-[11px] text-slate-400">No medicines</div>
                        ) : (
                          <div className="space-y-2">
                            {slotMeds.map((med) => (
                              <div
                                key={med.id}
                                className="p-2.5 bg-white border border-slate-200 rounded-md text-xs space-y-1 transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/40 hover:shadow-sm"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-900 font-bold">
                                    {med.name}
                                  </span>
                                  <MedicineVisualIcon form={med.form} color={med.pillColor} count={med.unitsPerDose} />
                                </div>
                                <div className="text-[11px] text-slate-600 inline-flex items-center gap-1">
                                  <Utensils className="w-3 h-3 text-slate-400" />
                                  <span>{med.mealTiming}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
                  <Mail className="w-4 h-4 text-amber-700" />
                  <span className="px-2.5 py-1 rounded-md bg-amber-100/90 text-amber-950 border border-amber-200">
                    Daily Reminder Mails ({reminderMails.length})
                  </span>
                </div>
                {reminderMails.length === 0 ? (
                  <div className="text-xs text-slate-500">No reminder mails scheduled yet.</div>
                ) : (
                  <div className="space-y-2.5">
                    {reminderMails.map((mail) => (
                      <div
                        key={mail.id}
                        className="p-4 border border-slate-200 rounded-lg bg-slate-50/70 space-y-1.5 text-xs transition-all duration-150 hover:border-amber-400 hover:bg-amber-50/35 hover:shadow-md hover:-translate-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-950">{mail.subject}</span>
                          <span className="font-mono text-[11px] text-teal-800 font-semibold">
                            {mail.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {mail.sentDate} {mail.sentTime} · {mail.scheduleLabel} · By {mail.sentBy}
                        </div>
                        <p className="text-slate-700 whitespace-pre-line">{mail.messageBody}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== 6B. FEEDBACK & HOSPITAL RATINGS TAB ==================== */}
          {activeTab === 'feedback' && (
            <div className="space-y-6">
              {/* Pending Forms Sent by Hospital Staff / Doctors */}
              {pendingFeedbackForms.length > 0 && (
                <section className="bg-white border border-teal-200 rounded-lg p-6 space-y-4">
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="text-base font-semibold text-slate-950">
                      Feedback Forms Sent by Your Hospital Team ({pendingFeedbackForms.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Complete the form below with your star rating and feedback description. Once submitted, your details go straight back to your doctor and hospital staff portal.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {pendingFeedbackForms.map((req) => (
                      <PublicFeedbackForm
                        key={req.token}
                        token={req.token}
                        authToken={authToken}
                        embedded
                        onSubmitted={handleFeedbackSubmitted}
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Direct Patient Feedback & Star Rating Form + Your Submitted History */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleSubmitDirectFeedback}
                  className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <div className="pb-3 border-b border-slate-200">
                    <h2 className="text-base font-semibold text-slate-950">
                      Rate Your Care &amp; Share Feedback
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Submit a star rating and description anytime. Your feedback is sent directly to the Doctor &amp; Staff portal and helps new patients see transparent hospital ratings.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="portal-fb-hospital"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Hospital Branch
                      </label>
                      <select
                        id="portal-fb-hospital"
                        value={fbHospitalId}
                        onChange={(e) => setFbHospitalId(e.target.value)}
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                      >
                        {hospitals.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="portal-fb-dept"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Department
                      </label>
                      <select
                        id="portal-fb-dept"
                        value={fbDepartment}
                        onChange={(e) => setFbDepartment(e.target.value as Department)}
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                      >
                        {(
                          [
                            'Internal Medicine',
                            'Cardiology',
                            'Endocrinology',
                            'Pulmonology',
                            'Nephrology',
                            'Orthopedics',
                          ] as Department[]
                        ).map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Interactive 1-5 Star Selector */}
                  <div>
                    <div className="text-xs font-medium text-slate-700 mb-1.5">
                      Hospital &amp; Doctor Rating (1–5 Stars) *
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= fbRating;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setFbRating(star)}
                            aria-label={`Rate ${star} out of 5 stars`}
                            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                              active
                                ? 'bg-amber-50 border-amber-300 text-amber-500'
                                : 'bg-white border-slate-200 text-slate-300 hover:border-slate-300'
                            }`}
                          >
                            <Star
                              className={`w-5 h-5 ${active ? 'fill-amber-400 text-amber-500' : ''}`}
                            />
                          </button>
                        );
                      })}
                      <span className="ml-2 text-xs font-semibold text-slate-800 font-mono tabular-nums">
                        {fbRating}/5{' '}
                        {fbRating === 5
                          ? '· Excellent'
                          : fbRating === 4
                            ? '· Good'
                            : fbRating === 3
                              ? '· Okay'
                              : fbRating === 2
                                ? '· Needs Improvement'
                                : '· Very Poor'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-1">
                        How are you feeling at home?
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['Better', 'Same', 'Worse'] as RecoveryFeeling[]).map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setFbFeeling(val)}
                            className={`h-8 text-xs font-medium rounded-md border cursor-pointer ${
                              fbFeeling === val
                                ? val === 'Worse'
                                  ? 'bg-red-50 border-red-400 text-red-800'
                                  : 'bg-teal-50 border-teal-600 text-teal-950'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {val}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-1">
                        Medicine instructions clear?
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['Yes', 'Somewhat', 'No'] as MedicineClarity[]).map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setFbClarity(val)}
                            className={`h-8 text-xs font-medium rounded-md border cursor-pointer ${
                              fbClarity === val
                                ? 'bg-teal-50 border-teal-600 text-teal-950'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {val}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="portal-fb-comments"
                        className="text-xs font-medium text-slate-700"
                      >
                        Feedback Description *
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {fbComments.length}/600
                      </span>
                    </div>
                    <textarea
                      id="portal-fb-comments"
                      rows={3}
                      maxLength={600}
                      required
                      value={fbComments}
                      onChange={(e) => setFbComments(e.target.value)}
                      placeholder="Share your experience with the doctors, nurses, hospital facilities, discharge support, or recovery..."
                      className="w-full p-3 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-md cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fbPublishPublic}
                      onChange={(e) => setFbPublishPublic(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-teal-700"
                    />
                    <span className="text-xs text-slate-700 leading-relaxed">
                      Display my star rating &amp; review on the{' '}
                      <span className="font-semibold text-slate-900">
                        Public Hospital Ratings Board
                      </span>{' '}
                      (first name + initial only) so prospective patients can join with transparency.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={fbSubmitting || fbComments.trim().length < 5}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-md cursor-pointer disabled:cursor-not-allowed"
                  >
                    {fbSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>Submit Rating &amp; Send to Hospital Team</span>
                  </button>
                </form>

                {/* Patient's Submitted Feedback History */}
                <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                  <div className="pb-3 border-b border-slate-200">
                    <h3 className="text-base font-semibold text-slate-950">
                      Your Submitted Feedback ({submittedFeedbackForms.length})
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      All completed feedback forms are synced live with your hospital doctor and care team.
                    </p>
                  </div>

                  {submittedFeedbackForms.length === 0 ? (
                    <div className="p-8 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-500 text-center">
                      You have not submitted any hospital feedback yet. Complete a pending hospital form or submit a review on the left.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {submittedFeedbackForms.map((item) => {
                        const sub = item.submission!;
                        return (
                          <div key={item.token} className="py-3.5 first:pt-0 last:pb-0 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <StarRow rating={sub.overallRating} size="sm" />
                                <span className="font-mono font-semibold tabular-nums text-slate-950">
                                  {sub.overallRating}.0 / 5
                                </span>
                              </div>
                              <span className="font-mono text-[11px] tabular-nums text-slate-500">
                                {sub.submittedDate ? `${sub.submittedDate} · ` : ''}
                                {sub.submittedAt}
                              </span>
                            </div>

                            {sub.comments && (
                              <p className="text-slate-700 leading-relaxed">“{sub.comments}”</p>
                            )}

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                              <span className="font-medium text-slate-700">
                                {item.hospitalName || selectedHospital.name}
                              </span>
                              <span>·</span>
                              <span>{item.department}</span>
                              <span>·</span>
                              <span className="text-emerald-700 font-medium">
                                Delivered to Staff &amp; Doctor Portal
                              </span>
                              {sub.publishToHospitalRatings !== false && (
                                <>
                                  <span>·</span>
                                  <span className="text-teal-700 font-medium">
                                    Live on Public Ratings
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>

              {/* Public Transparent Hospital Ratings & Reviews */}
              <HospitalRatingsSection
                key={focusedRatingsHospitalId}
                reviews={publicReviews}
                summary={ratingSummary}
                initialHospitalId={focusedRatingsHospitalId}
                heading="Hospital Transparency Ratings & Patient Reviews"
                subheading="Every star rating and description submitted by HexaCare patients is reflected here so patients can evaluate hospital care quality transparently."
              />
            </div>
          )}

          {/* ==================== 7. AI CARE ASSISTANT CHATBOT (ALL LANGUAGES + VOICE + IMAGE) ==================== */}
          {activeTab === 'ai_assistant' && (
            <section className="bg-white border border-purple-200 rounded-xl shadow-xs overflow-hidden">
              {/* Highlighted Chatbot Header */}
              <div className="px-6 py-4 bg-gradient-to-r from-purple-50 via-indigo-50/70 to-teal-50/60 border-b border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-purple-700 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-purple-950 flex items-center gap-2">
                      <span>HexaCare AI Care Assistant</span>
                    </h2>
                    <p className="text-xs text-slate-700">
                      Type, send a <strong className="font-semibold text-purple-800">Voice Message in any language</strong>, or{' '}
                      <strong className="font-semibold text-indigo-800">Upload a Prescription / Report Image</strong> for instant guidance.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setAutoSpeakVoice((v) => !v)}
                    className={`h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold rounded-md border transition-all cursor-pointer whitespace-nowrap ${
                      autoSpeakVoice
                        ? 'bg-purple-700 text-white border-purple-700 hover:bg-purple-800'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-purple-50 hover:border-purple-300 hover:text-purple-900'
                    }`}
                  >
                    {autoSpeakVoice ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                    <span>{autoSpeakVoice ? 'Voice Reply: ON' : 'Voice Reply: OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopAudio();
                      setChatError(null);
                      setChatMessages([
                        {
                          id: `chat-welcome-reset-${Date.now()}`,
                          role: 'assistant',
                          text: `Fresh conversation started, ${patient.name}. Ask me anything by typing, speaking a voice message in any language, or uploading an image.`,
                          timestamp: new Date().toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          }),
                        },
                      ]);
                    }}
                    className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-purple-50 hover:text-purple-900 hover:border-purple-300 border border-slate-300 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>New Chat</span>
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                {/* Quick Starter Prompts */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-purple-900">
                    Quick Questions (Click to Ask Immediately)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {suggestedDoubts.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={chatLoading || isRecordingVoice}
                        onClick={() => sendAssistantQuestion(q)}
                        className="px-3 py-1.5 text-xs font-medium text-purple-900 bg-purple-50/80 hover:bg-purple-700 hover:text-white border border-purple-200 hover:border-purple-700 rounded-md text-left transition-all duration-150 cursor-pointer disabled:opacity-60 hover:shadow-xs"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Chat Conversation Thread */}
                <div className="border border-purple-200/80 rounded-xl bg-gradient-to-b from-slate-50 to-purple-50/20 p-4 h-[410px] overflow-y-auto space-y-4">
                  {chatMessages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const isPlayingThis = chatAudioPlayingId === msg.id;
                    const isLoadingAudio = chatAudioLoadingId === msg.id;

                    return (
                      <div
                        key={msg.id}
                        className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isUser && (
                          <div className="w-7 h-7 rounded-full bg-purple-700 text-white flex items-center justify-center shrink-0 mb-1">
                            <Bot className="w-3.5 h-3.5" />
                          </div>
                        )}

                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-3 text-xs leading-relaxed space-y-2 shadow-xs ${
                            isUser
                              ? 'bg-teal-700 text-white rounded-br-sm'
                              : 'bg-white border border-purple-200/80 text-slate-800 rounded-bl-sm'
                          }`}
                        >
                          {msg.imagePreviewUrl && (
                            <div className="overflow-hidden rounded-lg border border-white/25 bg-black/10">
                              <img
                                src={msg.imagePreviewUrl}
                                alt={msg.imageFileName || 'Uploaded medical image'}
                                className="max-h-48 w-auto object-contain"
                              />
                            </div>
                          )}

                          {msg.isVoiceMessage && (
                            <div className="flex items-center gap-2 text-[11px] font-semibold text-teal-100">
                              <Mic className="w-3.5 h-3.5 shrink-0" />
                              <span>Voice Message</span>
                            </div>
                          )}

                          {msg.isVoiceMessage && msg.audioUrl && (
                            <audio
                              controls
                              src={msg.audioUrl}
                              className="h-8 w-52 max-w-full"
                            />
                          )}

                          <div className="whitespace-pre-line">{msg.text}</div>

                          <div className="flex items-center justify-between gap-3 pt-1">
                            <span
                              className={`text-[10px] font-mono ${
                                isUser ? 'text-teal-100' : 'text-slate-400'
                              }`}
                            >
                              {msg.timestamp}
                            </span>

                            {!isUser && (
                              <button
                                type="button"
                                disabled={isLoadingAudio}
                                onClick={() => handlePlayChatMessageAudio(msg)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                  isPlayingThis
                                    ? 'bg-purple-700 text-white'
                                    : 'text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200'
                                }`}
                              >
                                {isLoadingAudio ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : isPlayingThis ? (
                                  <VolumeX className="w-3 h-3" />
                                ) : (
                                  <Volume2 className="w-3 h-3" />
                                )}
                                <span>
                                  {isLoadingAudio
                                    ? 'Loading...'
                                    : isPlayingThis
                                      ? 'Stop'
                                      : 'Listen'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>

                        {isUser && (
                          <div className="w-7 h-7 rounded-full bg-teal-800 text-white flex items-center justify-center shrink-0 mb-1">
                            <User className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {chatLoading && (
                    <div className="flex items-end gap-2.5 justify-start">
                      <div className="w-7 h-7 rounded-full bg-purple-700 text-white flex items-center justify-center shrink-0">
                        <Bot className="w-3.5 h-3.5" />
                      </div>
                      <div className="bg-white border border-purple-200 rounded-2xl rounded-bl-sm px-4 py-3 text-xs text-purple-900 inline-flex items-center gap-2.5 shadow-xs">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-700 shrink-0" />
                        <span>{chatStatusText}</span>
                      </div>
                    </div>
                  )}
                  <div ref={chatBottomRef} />
                </div>

                {chatError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{chatError}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setChatError(null)}
                      className="text-red-700 hover:text-red-950 font-semibold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Uploaded Image Preview Chip with 1-Click Send & Analyze */}
                {chatImageAttachment && (
                  <div className="p-3 bg-indigo-50 border border-indigo-300 rounded-lg flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={chatImageAttachment.previewUrl}
                        alt={chatImageAttachment.fileName}
                        className="w-12 h-12 rounded-md object-cover border border-indigo-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-indigo-950 truncate">
                          {chatImageAttachment.fileName}
                        </div>
                        <div className="text-[11px] text-indigo-700">
                          Image ready — type a question or tap Analyze &amp; Send Image now
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={chatLoading}
                        onClick={() => sendAssistantQuestion(chatInput)}
                        className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-md shadow-xs cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Analyze &amp; Send Image</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setChatImageAttachment(null);
                          if (chatImageInputRef.current) chatImageInputRef.current.value = '';
                        }}
                        className="p-1.5 text-indigo-700 hover:text-red-700 hover:bg-white rounded-md cursor-pointer"
                        aria-label="Remove uploaded image"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Hidden File Inputs for Reliable Image & Voice Clip Upload */}
                <input
                  ref={chatImageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    handleSelectChatImage(selected);
                    e.target.value = '';
                  }}
                  className="sr-only"
                  aria-label="Upload medical image"
                />
                <input
                  ref={chatAudioFileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={(e) => {
                    const selected = e.target.files?.[0];
                    handleSelectChatAudioFile(selected);
                    e.target.value = '';
                  }}
                  className="sr-only"
                  aria-label="Upload voice audio clip"
                />

                {/* Active Voice Recording Bar (All Languages) */}
                {isRecordingVoice ? (
                  <div className="p-3.5 bg-rose-50 border-2 border-rose-400 rounded-xl flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0">
                        <Mic className="w-4 h-4 animate-pulse" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-rose-950">
                          Recording Voice Message (Speak in Any Language)
                        </div>
                        <div className="text-[11px] text-rose-700 font-mono tabular-nums">
                          0:{String(recordingSeconds).padStart(2, '0')} · English, Hindi, Tamil, Telugu, Kannada, Malayalam, Spanish, French, Arabic &amp; more
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCancelVoiceRecording}
                        className="h-9 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleStopAndSendVoice}
                        className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md shadow-xs cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop &amp; Send Voice</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendAssistantQuestion(chatInput);
                    }}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                  >
                    {/* Explicit Highlighted Upload Image Button */}
                    <button
                      type="button"
                      disabled={chatLoading}
                      onClick={() => chatImageInputRef.current?.click()}
                      title="Upload prescription, lab report, or symptom photo"
                      className="h-11 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-900 bg-indigo-50 hover:bg-indigo-600 hover:text-white border-2 border-indigo-300 hover:border-indigo-600 disabled:opacity-60 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer hover:shadow-sm"
                    >
                      <ImagePlus className="w-4 h-4 shrink-0" />
                      <span>Upload Image</span>
                    </button>

                    {/* Highlighted Multilingual Voice Message Button */}
                    <button
                      type="button"
                      disabled={chatLoading}
                      onClick={handleStartVoiceRecording}
                      title="Record a live voice message in any language"
                      className="h-11 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-900 bg-rose-50 hover:bg-rose-600 hover:text-white border-2 border-rose-300 hover:border-rose-600 disabled:opacity-60 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer hover:shadow-sm"
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>Voice Message</span>
                    </button>

                    {/* Audio Clip Upload Fallback Button */}
                    <button
                      type="button"
                      disabled={chatLoading}
                      onClick={() => chatAudioFileInputRef.current?.click()}
                      title="Upload a voice recording file in any language"
                      className="h-11 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-700 hover:text-white border-2 border-teal-300 hover:border-teal-700 disabled:opacity-60 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer hover:shadow-sm"
                    >
                      <FileAudio className="w-4 h-4 shrink-0" />
                      <span className="hidden md:inline">Audio Clip</span>
                    </button>

                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Type your health question in any language (English, Hindi, Tamil, Telugu, Spanish...)..."
                      className="flex-1 min-w-[200px] h-11 px-3.5 text-sm bg-white border-2 border-slate-200 hover:border-purple-300 focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 rounded-lg focus:outline-none transition-colors"
                    />

                    <button
                      type="submit"
                      disabled={chatLoading || (!chatInput.trim() && !chatImageAttachment)}
                      className="h-11 px-5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-purple-700 hover:bg-purple-800 disabled:opacity-50 rounded-lg shadow-xs hover:shadow-md transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </form>
                )}
              </div>
            </section>
          )}

          {/* ==================== 8. NEARBY HOSPITALS TAB ==================== */}
          {activeTab === 'nearby_hospitals' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-5">
                <h2 className="text-base font-semibold text-slate-950">
                  Nearby Hospitals, Distance, Timings & Direct Contact
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Compare hospital distances, outpatient timings, emergency support, call directly, open directions, or select your preferred hospital.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {hospitals.map((h) => {
                  const isSelected = patient.selectedHospitalId === h.id;
                  const hospRating = ratingSummary?.byHospital.find(
                    (b) => b.hospitalId === h.id
                  );
                  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    h.mapsQuery
                  )}`;
                  return (
                    <div
                      key={h.id}
                      className={`bg-white border rounded-lg p-5 space-y-4 transition-all duration-150 hover:border-teal-400 hover:bg-teal-50/25 hover:shadow-md hover:-translate-y-0.5 ${
                        isSelected ? 'border-teal-600 ring-1 ring-teal-600 shadow-sm' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <DiagnosticVisualIcon kind="hospital" className="w-8 h-8 mt-0.5" />
                          <div>
                            <div className="text-sm font-semibold text-slate-950">{h.name}</div>
                            <div className="text-xs text-slate-500 mt-0.5">{h.address}</div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                              {hospRating && hospRating.totalReviews > 0 ? (
                                <>
                                  <StarRow rating={hospRating.averageRating} size="xs" />
                                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                                    {hospRating.averageRating.toFixed(1)} / 5
                                  </span>
                                  <span className="text-slate-500 font-mono tabular-nums">
                                    ({hospRating.totalReviews}{' '}
                                    {hospRating.totalReviews === 1 ? 'review' : 'reviews'})
                                  </span>
                                </>
                              ) : (
                                <span className="text-slate-500">No patient ratings yet</span>
                              )}
                            </div>
                          </div>
                        </div>
                        {isSelected && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 rounded whitespace-nowrap">
                            Selected
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                          <div className="text-[10px] text-slate-500 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-teal-700" />
                            <span>Distance & Travel</span>
                          </div>
                          <div className="mt-0.5 font-mono font-semibold text-slate-900">
                            {h.distanceKm} km · ~{h.driveMinutes} min
                          </div>
                        </div>
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                          <div className="text-[10px] text-slate-500 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-teal-700" />
                            <span>OPD Timings</span>
                          </div>
                          <div className="mt-0.5 font-medium text-slate-900">{h.opdTimings}</div>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <div>
                          <span className="font-medium text-emerald-700">{h.emergencyHours}</span>
                        </div>
                        <div>
                          Specialties: {h.specialties.join(', ')}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                        <a
                          href={`tel:${h.phone}`}
                          className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                        >
                          <Phone className="w-3.5 h-3.5 text-teal-700" />
                          <span>Call {h.phone}</span>
                        </a>
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                        >
                          <Navigation className="w-3.5 h-3.5 text-teal-700" />
                          <span>Directions</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setFocusedRatingsHospitalId(h.id);
                            setActiveTab('feedback');
                          }}
                          className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 text-amber-500" />
                          <span>Reviews</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectingHospitalId === h.id || isSelected}
                          onClick={() => handleSelectHospital(h.id)}
                          className={`h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-teal-700 hover:bg-teal-800 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isSelected ? 'Selected Hospital' : 'Select Hospital'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== 9. INVENTORY & BEDS TRANSPARENCY TAB ==================== */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                  <div>
                    <h2 className="text-base font-semibold text-slate-950">
                      Live Hospital Inventory, Staff, Beds & Cottages Availability
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Full transparency before booking your appointment — inspect doctors, nurses, pharmacy medicines, beds, and recovery cottages.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label="Inspect hospital inventory"
                      value={inspectedHospital.id}
                      onChange={(e) => setInventoryHospitalId(e.target.value)}
                      className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
                    >
                      {hospitals.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        setReqHospitalId(inspectedHospital.id);
                        setActiveTab('request_appointment');
                      }}
                      className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Book Appointment</span>
                    </button>
                  </div>
                </div>

                {/* Staff, General Beds, ICU Beds, Recovery Cottages */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Doctors & Staff On Duty</span>
                      <UserCheck className="w-4 h-4 text-teal-700" />
                    </div>
                    <div className="text-lg font-bold font-mono text-slate-950">
                      {inspectedHospital.doctorsAvailable} Doctors
                    </div>
                    <div className="text-xs text-slate-600 font-mono">
                      {inspectedHospital.nursesOnDuty} Nurses & Care Staff active
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>General Ward Beds</span>
                      <BedDouble className="w-4 h-4 text-teal-700" />
                    </div>
                    <div className="text-lg font-bold font-mono text-slate-950">
                      {inspectedHospital.bedsAvailable}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        / {inspectedHospital.bedsTotal} Free
                      </span>
                    </div>
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-700"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((inspectedHospital.bedsAvailable / inspectedHospital.bedsTotal) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>ICU & Critical Beds</span>
                      <Activity className="w-4 h-4 text-amber-700" />
                    </div>
                    <div className="text-lg font-bold font-mono text-slate-950">
                      {inspectedHospital.icuAvailable}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        / {inspectedHospital.icuTotal} Free
                      </span>
                    </div>
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-600"
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round((inspectedHospital.icuAvailable / inspectedHospital.icuTotal) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="p-4 bg-teal-50/60 border border-teal-200 rounded-lg space-y-2">
                    <div className="flex items-center justify-between text-xs text-teal-800">
                      <span>Private Recovery Cottages</span>
                      <DiagnosticVisualIcon kind="cottage" className="w-5 h-5" />
                    </div>
                    <div className="text-lg font-bold font-mono text-slate-950">
                      {inspectedHospital.cottagesAvailable}{' '}
                      <span className="text-xs font-normal text-slate-600">
                        / {inspectedHospital.cottagesTotal} Available
                      </span>
                    </div>
                    <div className="text-[11px] text-teal-800 inline-flex items-center gap-1">
                      <Home className="w-3 h-3" />
                      <span>Quiet family recovery cottages ready</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Pharmacy Medicines Availability */}
              <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PackageCheck className="w-5 h-5 text-teal-700" />
                    <h3 className="text-sm font-semibold text-slate-950 flex items-center gap-2">
                      <span>Pharmacy Medicines Stock Availability</span>
                      <CapsuleSymbol className="w-4 h-4" />
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500 font-mono">
                    {inventory.length} Essential Medicines Tracked
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {inventory.map((item) => {
                    const statusClass =
                      item.status === 'In Stock'
                        ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                        : item.status === 'Limited Stock'
                          ? 'text-amber-800 bg-amber-50 border-amber-200'
                          : 'text-red-700 bg-red-50 border-red-200';
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 border border-slate-200 rounded-md flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <MedicineVisualIcon form={item.form} color="#0F766E" count={1} />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-950 truncate">{item.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {item.category} · {item.form}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 space-y-1">
                          <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 border rounded ${statusClass}`}>
                            {item.status}
                          </span>
                          <div className="font-mono text-[11px] text-slate-600">
                            {item.unitsAvailable} units
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* ==================== 10. OPTIONAL INSURANCE TAB ==================== */}
          {activeTab === 'insurance' && (
            <div className="space-y-6">
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-5 flex items-start gap-3">
                <DiagnosticVisualIcon kind="insurance" className="w-8 h-8 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-950">
                    Recommended Health Insurance Policies (Strictly Optional)
                  </h2>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    HexaCare recommends these health protection plans purely for your convenience — they are never mandatory or forced. If you are interested, you can opt in and submit claims directly from this page.
                  </p>
                </div>
              </div>

              {/* Active Enrolled Policies + Claim Submission */}
              {enrolledPolicies.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleSubmitClaim}
                    className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
                  >
                    <div className="text-sm font-semibold text-slate-950">
                      Submit an Insurance Claim
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Select Enrolled Policy
                      </label>
                      <select
                        value={claimPolicyId}
                        onChange={(e) => setClaimPolicyId(e.target.value)}
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
                      >
                        {enrolledPolicies.map((ep) => (
                          <option key={ep.policyId} value={ep.policyId}>
                            {ep.policyName} (Cover ₹{ep.coverageAmountInr.toLocaleString('en-IN')})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Claim Amount (INR ₹) *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={claimAmount}
                        onChange={(e) => setClaimAmount(e.target.value)}
                        className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Bill / Treatment Reason *
                      </label>
                      <input
                        type="text"
                        required
                        value={claimReason}
                        onChange={(e) => setClaimReason(e.target.value)}
                        placeholder="e.g., Diabetes Blood Test Panel & OPD Medicine Bill"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-md"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={claimSubmitting}
                      className="w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md cursor-pointer"
                    >
                      {claimSubmitting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Submit Insurance Claim</span>
                    </button>
                  </form>

                  <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                    <div className="text-sm font-semibold text-slate-950">
                      Your Submitted Claims ({insuranceClaims.length})
                    </div>
                    {insuranceClaims.length === 0 ? (
                      <div className="p-6 bg-slate-50 border border-slate-200 rounded text-xs text-slate-500 text-center">
                        No insurance claims submitted yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {insuranceClaims.map((clm) => (
                          <div key={clm.id} className="p-3.5 border border-slate-200 rounded-md text-xs space-y-1">
                            <div className="flex items-center justify-between font-semibold text-slate-950">
                              <span>{clm.policyName}</span>
                              <span className="font-mono text-teal-800">
                                ₹{clm.claimAmountInr.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="text-slate-600">{clm.reason}</div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono pt-1">
                              <span>Submitted {clm.submittedAt}</span>
                              <span className="font-semibold text-amber-700">{clm.status}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Policy Recommendation Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {insurancePolicies.map((pol) => {
                  const isEnrolled = enrolledPolicies.some((e) => e.policyId === pol.id);
                  return (
                    <div
                      key={pol.id}
                      className={`bg-white border rounded-lg p-5 flex flex-col justify-between space-y-4 ${
                        isEnrolled ? 'border-teal-600 ring-1 ring-teal-600' : 'border-slate-200'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-medium text-teal-700">
                              {pol.provider}
                            </div>
                            <h3 className="text-sm font-bold text-slate-950 mt-0.5">
                              {pol.name}
                            </h3>
                          </div>
                          {isEnrolled && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded">
                              Enrolled
                            </span>
                          )}
                        </div>

                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-md flex items-baseline justify-between">
                          <div>
                            <div className="text-[10px] text-slate-500">Coverage</div>
                            <div className="text-base font-bold font-mono text-slate-950">
                              ₹{pol.coverageAmountInr.toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] text-slate-500">Optional Plan</div>
                            <div className="text-xs font-mono font-semibold text-teal-800">
                              ₹{pol.monthlyInr}/mo
                            </div>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-600">
                          Recommended for: <span className="font-medium text-slate-900">{pol.recommendedFor}</span>
                        </div>

                        <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                          {pol.benefits.map((b, idx) => (
                            <li key={idx}>{b}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <div className="text-[11px] text-slate-500">{pol.recommendedNote}</div>
                        <button
                          type="button"
                          disabled={isEnrolled || enrollingPolicyId === pol.id}
                          onClick={() => handleEnrollPolicy(pol.id)}
                          className={`w-full h-9 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-md cursor-pointer ${
                            isEnrolled
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-teal-700 hover:bg-teal-800 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {isEnrolled
                              ? 'Opted In (Active)'
                              : enrollingPolicyId === pol.id
                                ? 'Activating...'
                                : 'Opt Into Policy'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
