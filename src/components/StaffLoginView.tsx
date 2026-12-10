import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  HeartPulse,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { NEARBY_HOSPITALS } from '../data/hospitalCatalog.ts';
import { parseApiResponse } from '../lib/http.ts';
import {
  normalizeLegacyIndianPhone,
  sanitizeIndianPhoneInput,
  validateIndianPhoneNumber,
} from '../lib/phoneValidation.ts';
import type {
  AuthStatusResponse,
  PortalRoleTab,
  StaffProfile,
  StaffRole,
} from '../types/auth.ts';
import type { Department, SupportedLanguage } from '../types/clinical.ts';
import HexaCareLogo from './HexaCareLogo.tsx';

interface StaffLoginViewProps {
  onAuthenticated: (token: string, staff: StaffProfile) => void;
  onBackToWebsite?: () => void;
  initialMode?: 'signin' | 'register';
  loggedOutNotice?: boolean;
}

type AuthMode = 'signin' | 'register';

const PORTAL_TABS: Array<{
  id: PortalRoleTab;
  label: string;
  shortDesc: string;
  Icon: typeof HeartPulse;
}> = [
  {
    id: 'patient',
    label: 'Patient',
    shortDesc: 'Health reports, medicines & reminders',
    Icon: HeartPulse,
  },
  {
    id: 'doctor',
    label: 'Doctor',
    shortDesc: 'Clinical review & care approval',
    Icon: Stethoscope,
  },
  {
    id: 'nurse_staff',
    label: 'Nurse / Staff',
    shortDesc: 'Follow-ups, reminders & discharge',
    Icon: ClipboardList,
  },
];

const NURSE_STAFF_ROLES: StaffRole[] = [
  'Discharge Nurse',
  'Care Coordinator',
  'Department Admin',
];

const HOSPITAL_DEPARTMENTS: Department[] = [
  'Internal Medicine',
  'Cardiology',
  'Endocrinology',
  'Pulmonology',
  'Nephrology',
  'Orthopedics',
];

const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Spanish',
];

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export default function StaffLoginView({
  onAuthenticated,
  onBackToWebsite,
  initialMode = 'signin',
  loggedOutNotice = false,
}: StaffLoginViewProps) {
  const [portalTab, setPortalTab] = useState<PortalRoleTab>('patient');
  const [authMode, setAuthMode] = useState<AuthMode>(initialMode);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    hasRegisteredAccounts: false,
    usesEnvPasscode: false,
  });
  const [statusLoading, setStatusLoading] = useState(true);
  const [connectionWarning, setConnectionWarning] = useState<string | null>(null);

  // Shared credentials
  const [accountId, setAccountId] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Doctor / Nurse-Staff fields
  const [nurseRole, setNurseRole] = useState<StaffRole>('Discharge Nurse');
  const [department, setDepartment] = useState<Department>('Internal Medicine');
  const [hospitalPasscode, setHospitalPasscode] = useState('');

  // Patient registration fields (Age intentionally blank for manual entry; no Hospital Patient ID)
  const [patientPhone, setPatientPhone] = useState('+91');
  const [patientLanguage, setPatientLanguage] = useState<SupportedLanguage>('English');
  const [patientAge, setPatientAge] = useState('');
  const [primaryDiagnosis, setPrimaryDiagnosis] = useState('');
  const [selectedHospitalId, setSelectedHospitalId] = useState<string>(NEARBY_HOSPITALS[0].id);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    setAuthMode(initialMode);
  }, [initialMode]);

  const fetchAuthStatus = useCallback(async () => {
    setStatusLoading(true);
    setConnectionWarning(null);
    const delays = [0, 500, 1000, 1500];

    for (let attempt = 0; attempt < delays.length; attempt++) {
      if (delays[attempt] > 0) {
        await wait(delays[attempt]);
      }
      try {
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        const parsed = await parseApiResponse<AuthStatusResponse>(res);
        if (parsed.ok && parsed.data) {
          setAuthStatus(parsed.data);
          setConnectionWarning(null);
          setStatusLoading(false);
          return parsed.data;
        }
      } catch {
        // Retry transiently while server finishes restarting
      }
    }

    setConnectionWarning(
      'Unable to reach the HexaCare portal authentication service right now. Click Retry once the server is ready.'
    );
    setStatusLoading(false);
    return null;
  }, []);

  useEffect(() => {
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  function switchPortalTab(nextTab: PortalRoleTab) {
    setPortalTab(nextTab);
    setFormError(null);
    setPassword('');
    setConfirmPassword('');
    setHospitalPasscode('');
  }

  function switchMode(nextMode: AuthMode) {
    setAuthMode(nextMode);
    setFormError(null);
    setPassword('');
    setConfirmPassword('');
    setHospitalPasscode('');
  }

  const isRegister = authMode === 'register';
  const isPatientTab = portalTab === 'patient';
  const isDoctorTab = portalTab === 'doctor';
  const isNurseTab = portalTab === 'nurse_staff';

  const phoneValidation = isPatientTab && isRegister ? validateIndianPhoneNumber(patientPhone) : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!accountId.trim() || !password) {
      setFormError(
        isPatientTab
          ? 'Please enter your email, username, or +91 mobile number and password.'
          : 'Please enter your Staff ID / Work Email and password.'
      );
      return;
    }

    if (isRegister) {
      if (!fullName.trim()) {
        setFormError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setFormError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('Passwords do not match.');
        return;
      }

      if (isPatientTab) {
        const phoneCheck = validateIndianPhoneNumber(patientPhone);
        if (!phoneCheck.valid) {
          setFormError(phoneCheck.error || 'Please enter a valid +91 10-digit mobile number.');
          return;
        }
        const trimmedAge = patientAge.trim();
        const numericAge = Number(trimmedAge);
        if (!trimmedAge || !Number.isFinite(numericAge) || numericAge < 1 || numericAge > 115) {
          setFormError('Please enter your age manually (between 1 and 115).');
          return;
        }
      } else if (authStatus.usesEnvPasscode && !hospitalPasscode.trim()) {
        setFormError('Please enter the hospital access passcode.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const resolvedRole: StaffRole = isPatientTab
        ? 'Patient'
        : isDoctorTab
          ? 'Physician / Doctor'
          : nurseRole;

      const bodyPayload = isRegister
        ? {
            portalType: portalTab,
            staffId: accountId.trim(),
            name: fullName.trim(),
            role: resolvedRole,
            department,
            password,
            ...(isPatientTab
              ? {
                  phone: normalizeLegacyIndianPhone(patientPhone),
                  preferredLanguage: patientLanguage,
                  age: Math.round(Number(patientAge)),
                  primaryDiagnosis: primaryDiagnosis.trim(),
                  selectedHospitalId,
                }
              : authStatus.usesEnvPasscode
                ? { hospitalPasscode: hospitalPasscode.trim() }
                : {}),
          }
        : {
            portalType: portalTab,
            staffId: accountId.trim(),
            password,
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const parsed = await parseApiResponse<{
        token?: string;
        staff?: StaffProfile;
        error?: string;
      }>(res);

      if (!parsed.ok || !parsed.data?.token || !parsed.data?.staff) {
        throw new Error(
          parsed.errorMessage || 'Authentication failed. Please check your credentials.'
        );
      }

      setPassword('');
      setConfirmPassword('');
      setHospitalPasscode('');
      onAuthenticated(parsed.data.token, parsed.data.staff);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to complete request.');
    } finally {
      setSubmitting(false);
    }
  }

  const portalHeading = isPatientTab
    ? isRegister
      ? 'Create Patient Account'
      : 'Patient Portal Sign In'
    : isDoctorTab
      ? isRegister
        ? 'Create Doctor Account'
        : 'Doctor Portal Sign In'
      : isRegister
        ? 'Create Nurse / Staff Account'
        : 'Nurse / Staff Portal Sign In';

  const portalSubtitle = isPatientTab
    ? isRegister
      ? 'Create your HexaCare patient account to track health reports, daily medications, appointments, and AI care guidance.'
      : 'Sign in with your registered email, username, or +91 mobile number to open your HexaCare portal.'
    : isDoctorTab
      ? isRegister
        ? 'Register your physician account to review readmission alerts, approve care plans, and manage clinic visits.'
        : 'Sign in with your Doctor ID or work email to review patients and approve clinical care plans.'
      : isRegister
        ? 'Register your Discharge Nurse, Care Coordinator, or Admin account to assign follow-ups and send patient reminders.'
        : 'Sign in with your Nurse or Staff ID to manage follow-up tasks, medication alerts, and patient check-ins.';

  const solidInputClass =
    'w-full h-10 px-3 text-sm text-slate-950 bg-white border border-slate-300 hover:border-teal-500 focus:border-teal-700 focus:ring-2 focus:ring-teal-600/20 rounded-lg placeholder:text-slate-400 focus:outline-none transition-all';
  const solidSelectClass =
    'w-full h-9 px-2.5 text-xs text-slate-950 bg-white border border-slate-300 hover:border-teal-500 focus:border-teal-700 focus:ring-2 focus:ring-teal-600/20 rounded-lg focus:outline-none transition-all cursor-pointer';

  return (
    <div className="relative min-h-screen w-full bg-[#F4F7FA] text-slate-950 overflow-x-hidden">
      {/* Transparent Hospital Photo Backdrop (ONLY the photo is transparent — text remains 100% solid & crisp) */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        {!heroImgFailed ? (
          <img
            src="/src/assets/images/hexacare_exterior_facade_1796914433437.jpg"
            alt="HexaCare Multi-Specialty Hospital exterior at Siruseri Gate 1"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="w-full h-full object-cover opacity-25 scale-105"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-teal-50 via-slate-100 to-slate-200 opacity-60" />
        )}
        <div className="absolute inset-0 bg-gradient-to-br from-white/35 via-white/20 to-slate-100/35" />
      </div>

      {/* Main Content Grid with 100% Solid, Crisp, Opaque Text */}
      <div className="relative z-10 min-h-screen max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-8 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Editorial Context Panel: Colorful Logo First, Then Hospital Identity & Overview */}
        <aside className="lg:col-span-5 flex flex-col justify-between space-y-7">
          <div>
            <div className="flex items-center justify-between gap-3">
              <HexaCareLogo size="lg" showWordmark />
              {onBackToWebsite && (
                <button
                  type="button"
                  onClick={onBackToWebsite}
                  className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 bg-white hover:bg-teal-50 hover:text-teal-950 hover:border-teal-400 border border-slate-300 rounded-lg shadow-xs transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Website</span>
                </button>
              )}
            </div>

            <div className="mt-7 lg:mt-9 space-y-4">
              <p className="text-xs font-bold text-teal-800 tracking-wide">
                HexaCare Multi-Specialty Hospital · Siruseri, Gate 1 (OMR, Chennai)
              </p>
              <h1
                className="font-bold tracking-tight text-slate-950 leading-[1.1]"
                style={{ fontSize: 'clamp(1.9rem, 3vw, 2.85rem)', textWrap: 'balance' }}
              >
                Connected care for{' '}
                <span className="text-teal-800">HexaCare clinicians</span> and{' '}
                <span className="text-slate-950">patients at home</span>.
              </h1>
              <p className="text-sm font-medium text-slate-800 leading-relaxed max-w-md">
                Welcome to HexaCare Multi-Specialty Hospital. Select your role —{' '}
                <strong className="text-slate-950">Patient</strong>,{' '}
                <strong className="text-slate-950">Doctor</strong>, or{' '}
                <strong className="text-slate-950">Nurse / Staff</strong> — to sign in or create your hospital portal account.
              </p>
            </div>

            {/* Clean Hospital Care Highlights (replaces reviews on the Sign-In page) */}
            <div className="mt-8 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl divide-y divide-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 flex items-start gap-3.5 transition-colors hover:bg-teal-50/40">
                <div className="w-9 h-9 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 mt-0.5">
                  <Clock className="w-4 h-4 text-teal-700" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-950">
                    24/7 Consultation, Pharmacy &amp; Ambulance
                  </div>
                  <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                    Round-the-clock duty doctors, cold-chain hospital dispensary, and GPS-dispatched ALS emergency care at Siruseri Gate 1.
                  </p>
                </div>
              </div>

              <div className="p-4 flex items-start gap-3.5 transition-colors hover:bg-teal-50/40">
                <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0 mt-0.5">
                  <Stethoscope className="w-4 h-4 text-sky-700" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-950">
                    11 Clinical Specialties &amp; Senior Consultants
                  </div>
                  <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                    Cardiology, Pediatrics, Orthopedics, General Medicine, ENT, Pulmonology, Nephrology, Ophthalmology, and diagnostic lab support.
                  </p>
                </div>
              </div>

              <div className="p-4 flex items-start gap-3.5 transition-colors hover:bg-teal-50/40">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0 mt-0.5">
                  <Building2 className="w-4 h-4 text-emerald-700" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-950">
                    Digital Records &amp; Post-Discharge Support
                  </div>
                  <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                    Access prescriptions, lab reports, daily tablet reminders, appointment requests, and our multilingual AI Care Assistant in one portal.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-300/80 text-xs font-medium text-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Role-verified hospital portal · Encrypted session protection</span>
          </div>
        </aside>

        {/* Right Crisp Sign In & Create Account Card */}
        <main className="lg:col-span-7 flex items-center justify-center">
          <div className="w-full max-w-xl space-y-4">
            {loggedOutNotice && (
              <div className="px-4 py-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs font-medium text-emerald-950 flex items-center gap-2 shadow-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>You have been logged out securely. Sign in below anytime to return to your portal.</span>
              </div>
            )}

            {connectionWarning && (
              <div className="px-4 py-3 bg-amber-50 border border-amber-300 rounded-xl text-xs font-medium text-amber-950 flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>{connectionWarning}</span>
                </div>
                <button
                  type="button"
                  onClick={() => fetchAuthStatus()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            <div className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xl">
              {/* 1. Uniform-Color Portal Role Tabs: Patient | Doctor | Nurse / Staff */}
              <div>
                <div className="text-[11px] font-bold tracking-wider text-slate-700 uppercase mb-2">
                  Select Portal Role
                </div>
                <div
                  className="grid grid-cols-3 gap-2.5"
                  role="tablist"
                  aria-label="Portal role selector"
                >
                  {PORTAL_TABS.map((tab) => {
                    const Icon = tab.Icon;
                    const active = portalTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => switchPortalTab(tab.id)}
                        className={`p-3 text-left rounded-xl border transition-all duration-150 cursor-pointer hover:-translate-y-0.5 ${
                          active
                            ? 'bg-teal-700 border-teal-700 text-white shadow-md'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-teal-50 hover:border-teal-400 hover:text-teal-950 hover:shadow-md'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-white' : 'text-teal-700'
                            }`}
                          />
                          <span className="text-xs font-bold whitespace-nowrap">{tab.label}</span>
                        </div>
                        <div
                          className={`mt-1 text-[11px] leading-snug hidden sm:block ${
                            active ? 'text-teal-50' : 'text-slate-600'
                          }`}
                        >
                          {tab.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Sign In / Create Account Switcher */}
              <div
                className="grid grid-cols-2 p-1 bg-slate-100 border border-slate-200 rounded-xl"
                role="tablist"
                aria-label="Authentication mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isRegister}
                  onClick={() => switchMode('signin')}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    !isRegister
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'text-slate-700 hover:text-teal-950 hover:bg-teal-50'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isRegister}
                  onClick={() => switchMode('register')}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                    isRegister
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'text-slate-700 hover:text-teal-950 hover:bg-teal-50'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <div className="pb-4 border-b border-slate-200">
                <h2 className="text-2xl font-bold tracking-tight text-slate-950">
                  {portalHeading}
                </h2>
                <p className="mt-1.5 text-xs text-slate-700 leading-relaxed">{portalSubtitle}</p>
              </div>

              {formError && (
                <div className="p-3 bg-red-50 border border-red-300 rounded-lg text-xs font-medium text-red-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="portal-account-id"
                    className="block text-xs font-semibold text-slate-900 mb-1.5"
                  >
                    {isPatientTab
                      ? isRegister
                        ? 'Email or Username *'
                        : 'Email, Username, or +91 Mobile *'
                      : isDoctorTab
                        ? 'Doctor ID or Work Email *'
                        : 'Nurse / Staff ID or Work Email *'}
                  </label>
                  <input
                    id="portal-account-id"
                    type="text"
                    required
                    autoComplete="username"
                    value={accountId}
                    onChange={(e) => {
                      setAccountId(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={
                      isPatientTab
                        ? isRegister
                          ? 'e.g., ramesh.rao@email.com or ramesh_rao'
                          : 'e.g., ramesh.rao@email.com or +919848022194'
                        : isDoctorTab
                          ? 'e.g., DR-1042 or dr.smith@hexacare.org'
                          : 'e.g., RN-208 or nurse.anita@hexacare.org'
                    }
                    className={solidInputClass}
                  />
                </div>

                {isRegister && (
                  <>
                    <div>
                      <label
                        htmlFor="portal-full-name"
                        className="block text-xs font-semibold text-slate-900 mb-1.5"
                      >
                        {isPatientTab ? 'Patient Full Name *' : 'Staff Full Name *'}
                      </label>
                      <input
                        id="portal-full-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder={
                          isPatientTab
                            ? 'e.g., Ramesh Venkat Rao'
                            : isDoctorTab
                              ? 'e.g., Dr. Smith'
                              : 'e.g., Anita Sharma'
                        }
                        className={solidInputClass}
                      />
                    </div>

                    {isPatientTab ? (
                      <>
                        <div>
                          <div className="flex items-baseline justify-between mb-1.5">
                            <label
                              htmlFor="patient-phone"
                              className="block text-xs font-semibold text-slate-900"
                            >
                              Mobile Number (+91, 10 digits) *
                            </label>
                            {phoneValidation && (
                              <span
                                className={`text-[11px] font-mono tabular-nums ${
                                  phoneValidation.valid
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-slate-600'
                                }`}
                              >
                                {phoneValidation.digitCount}/10 digits
                              </span>
                            )}
                          </div>
                          <input
                            id="patient-phone"
                            type="tel"
                            inputMode="numeric"
                            maxLength={13}
                            required
                            autoComplete="tel"
                            value={patientPhone}
                            onChange={(e) => {
                              setPatientPhone(sanitizeIndianPhoneInput(e.target.value));
                              if (formError) setFormError(null);
                            }}
                            placeholder="+919876543210"
                            className={`w-full h-10 px-3 text-sm font-mono text-slate-950 bg-white border rounded-lg placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all ${
                              phoneValidation && !phoneValidation.valid && patientPhone.trim().length > 3
                                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20'
                                : phoneValidation?.valid
                                  ? 'border-emerald-500 focus:border-emerald-600 focus:ring-emerald-500/20'
                                  : 'border-slate-300 hover:border-teal-500 focus:border-teal-700 focus:ring-teal-600/20'
                            }`}
                          />
                          <p className="mt-1 text-[11px] text-slate-600">
                            Starts with +91 and accepts strictly 10 digits.
                          </p>
                        </div>

                        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                          <div className="text-[11px] font-bold text-teal-800 uppercase tracking-wide">
                            Patient Profile Details
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label
                                htmlFor="patient-age"
                                className="block text-[11px] font-semibold text-slate-800 mb-1"
                              >
                                Age *
                              </label>
                              <input
                                id="patient-age"
                                type="number"
                                required
                                min={1}
                                max={115}
                                value={patientAge}
                                onChange={(e) => {
                                  setPatientAge(e.target.value);
                                  if (formError) setFormError(null);
                                }}
                                placeholder="Enter age"
                                className="w-full h-9 px-2.5 text-xs text-slate-950 bg-white border border-slate-300 hover:border-teal-500 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="patient-language"
                                className="block text-[11px] font-semibold text-slate-800 mb-1"
                              >
                                Preferred Language
                              </label>
                              <select
                                id="patient-language"
                                value={patientLanguage}
                                onChange={(e) =>
                                  setPatientLanguage(e.target.value as SupportedLanguage)
                                }
                                className={solidSelectClass}
                              >
                                {SUPPORTED_LANGUAGES.map((lang) => (
                                  <option key={lang} value={lang}>
                                    {lang}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor="patient-dept"
                                className="block text-[11px] font-semibold text-slate-800 mb-1"
                              >
                                Care Department
                              </label>
                              <select
                                id="patient-dept"
                                value={department}
                                onChange={(e) => setDepartment(e.target.value as Department)}
                                className={solidSelectClass}
                              >
                                {HOSPITAL_DEPARTMENTS.map((dept) => (
                                  <option key={dept} value={dept}>
                                    {dept}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label
                              htmlFor="patient-hospital"
                              className="block text-[11px] font-semibold text-slate-800 mb-1"
                            >
                              Preferred HexaCare Hospital Branch
                            </label>
                            <select
                              id="patient-hospital"
                              value={selectedHospitalId}
                              onChange={(e) => setSelectedHospitalId(e.target.value)}
                              className={solidSelectClass}
                            >
                              {NEARBY_HOSPITALS.map((hosp) => (
                                <option key={hosp.id} value={hosp.id}>
                                  {hosp.name} · {hosp.area}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="patient-concern"
                              className="block text-[11px] font-semibold text-slate-800 mb-1"
                            >
                              Primary Health Condition (Optional)
                            </label>
                            <input
                              id="patient-concern"
                              type="text"
                              value={primaryDiagnosis}
                              onChange={(e) => setPrimaryDiagnosis(e.target.value)}
                              placeholder="e.g., Diabetes Follow-Up or Post-Surgery Recovery"
                              className="w-full h-9 px-2.5 text-xs text-slate-950 bg-white border border-slate-300 hover:border-teal-500 rounded-lg placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <div
                        className={`grid grid-cols-1 ${isNurseTab ? 'sm:grid-cols-2' : ''} gap-3`}
                      >
                        {isNurseTab && (
                          <div>
                            <label
                              htmlFor="staff-role"
                              className="block text-xs font-semibold text-slate-900 mb-1.5"
                            >
                              Nurse / Staff Role
                            </label>
                            <select
                              id="staff-role"
                              value={nurseRole}
                              onChange={(e) => setNurseRole(e.target.value as StaffRole)}
                              className={`${solidSelectClass} h-10`}
                            >
                              {NURSE_STAFF_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor="staff-department"
                            className="block text-xs font-semibold text-slate-900 mb-1.5"
                          >
                            Hospital Department
                          </label>
                          <select
                            id="staff-department"
                            value={department}
                            onChange={(e) => setDepartment(e.target.value as Department)}
                            className={`${solidSelectClass} h-10`}
                          >
                            {HOSPITAL_DEPARTMENTS.map((dept) => (
                              <option key={dept} value={dept}>
                                {dept}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </>
                )}

                <div>
                  <div className="flex items-baseline justify-between mb-1.5">
                    <label
                      htmlFor="portal-password"
                      className="block text-xs font-semibold text-slate-900"
                    >
                      {isRegister ? 'Create Password *' : 'Password *'}
                    </label>
                    {isRegister && (
                      <span className="text-[11px] text-slate-600">Minimum 8 characters</span>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="portal-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={isRegister ? 8 : 1}
                      autoComplete={isRegister ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder={
                        isRegister ? 'Enter at least 8 characters' : 'Enter your password'
                      }
                      className={`${solidInputClass} pr-10`}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-950 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {isRegister && (
                  <div>
                    <label
                      htmlFor="portal-confirm-password"
                      className="block text-xs font-semibold text-slate-900 mb-1.5"
                    >
                      Confirm Password *
                    </label>
                    <input
                      id="portal-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Re-enter your password"
                      className={solidInputClass}
                    />
                  </div>
                )}

                {isRegister && !isPatientTab && authStatus.usesEnvPasscode && (
                  <div>
                    <label
                      htmlFor="hospital-passcode"
                      className="block text-xs font-semibold text-slate-900 mb-1.5"
                    >
                      Hospital Staff Access Passcode *
                    </label>
                    <input
                      id="hospital-passcode"
                      type="password"
                      required
                      value={hospitalPasscode}
                      onChange={(e) => {
                        setHospitalPasscode(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Provided by hospital administration"
                      className={solidInputClass}
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || statusLoading}
                  className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-xl shadow-md hover:shadow-lg transition-all hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
                >
                  {submitting || statusLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  <span>
                    {statusLoading
                      ? 'Connecting...'
                      : isRegister
                        ? `Create ${
                            isPatientTab ? 'Patient' : isDoctorTab ? 'Doctor' : 'Staff'
                          } Account & Sign In`
                        : `Sign In to HexaCare Portal`}
                  </span>
                </button>
              </form>

              <div className="pt-4 border-t border-slate-200 text-center text-xs text-slate-700">
                {isRegister ? (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="font-semibold text-teal-800 hover:text-teal-950 underline cursor-pointer"
                    >
                      Sign In
                    </button>
                  </>
                ) : (
                  <>
                    New to HexaCare?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-semibold text-teal-800 hover:text-teal-950 underline cursor-pointer"
                    >
                      Create Account
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-slate-800">
              <span>HexaCare Multi-Specialty Hospital</span>
              <span aria-hidden="true">·</span>
              <span>Siruseri, Gate 1 (OMR, Chennai)</span>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
