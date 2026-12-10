import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  ClipboardList,
  Globe,
  ListChecks,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  UserPlus,
  X,
} from 'lucide-react';
import AnalyticsView from './components/AnalyticsView.tsx';
import AppointmentRequestsView from './components/AppointmentRequestsView.tsx';
import BlueprintGuideView from './components/BlueprintGuideView.tsx';
import CareReviewView from './components/CareReviewView.tsx';
import ClinicianReviewView from './components/ClinicianReviewView.tsx';
import FeedbackHubView from './components/FeedbackHubView.tsx';
import FollowUpsView from './components/FollowUpsView.tsx';
import HexaCareLogo from './components/HexaCareLogo.tsx';
import IngestPatientView from './components/IngestPatientView.tsx';
import LandingWebsiteView from './components/LandingWebsiteView.tsx';
import PatientPortalView from './components/PatientPortalView.tsx';
import PublicFeedbackForm from './components/PublicFeedbackForm.tsx';
import StaffLoginView from './components/StaffLoginView.tsx';
import WorklistView from './components/WorklistView.tsx';
import { INITIAL_PATIENTS } from './data/patients.ts';
import { parseApiResponse } from './lib/http.ts';
import { hydratePatientRecord } from './lib/riskModel.ts';
import type { StaffProfile } from './types/auth.ts';
import type {
  AppointmentRequestRecord,
  FeedbackRequestRecord,
  PatientRecord,
} from './types/clinical.ts';

type AppView =
  | 'worklist'
  | 'review'
  | 'appointmentRequests'
  | 'careReview'
  | 'followUps'
  | 'feedback'
  | 'analytics'
  | 'ingest'
  | 'blueprint';

const STORAGE_KEY = 'hexacare_patients_v4';

export default function App() {
  const [patients, setPatients] = useState<PatientRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((p: PatientRecord) => hydratePatientRecord(p));
        }
      }
    } catch {
      // Fallback to seed data
    }
    return INITIAL_PATIENTS;
  });

  // In-memory hospital session (never stored in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [loggedOutNotice, setLoggedOutNotice] = useState(false);

  const [surfaceMode, setSurfaceMode] = useState<'website' | 'workspace'>('website');
  const [loginInitialMode, setLoginInitialMode] = useState<'signin' | 'register'>('signin');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('worklist');
  const [selectedPatientId, setSelectedPatientId] = useState<string>(
    () => patients[0]?.id ?? INITIAL_PATIENTS[0].id
  );
  const [appointmentRequests, setAppointmentRequests] = useState<AppointmentRequestRecord[]>([]);
  const [submittedFeedbackCount, setSubmittedFeedbackCount] = useState<number>(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [publicFeedbackToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const param = new URLSearchParams(window.location.search).get('feedback');
    return param ? param.trim() : null;
  });

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(patients));
    } catch {
      // Ignore storage quota errors
    }
  }, [patients]);

  useEffect(() => {
    if (!authToken || !staffProfile || staffProfile.role === 'Patient') return;

    let cancelled = false;
    (async () => {
      try {
        const [patientsRes, requestsRes, feedbackRes] = await Promise.all([
          fetch('/api/patients', {
            headers: { Authorization: `Bearer ${authToken}` },
            cache: 'no-store',
          }),
          fetch('/api/appointment-requests', {
            headers: { Authorization: `Bearer ${authToken}` },
            cache: 'no-store',
          }),
          fetch('/api/feedback', {
            headers: { Authorization: `Bearer ${authToken}` },
            cache: 'no-store',
          }),
        ]);
        if (patientsRes.status === 401 || requestsRes.status === 401 || feedbackRes.status === 401) {
          if (!cancelled) handleSessionExpired();
          return;
        }
        const [parsedPatients, parsedRequests, parsedFeedback] = await Promise.all([
          parseApiResponse<{ patients?: PatientRecord[] }>(patientsRes),
          parseApiResponse<{ requests?: AppointmentRequestRecord[] }>(requestsRes),
          parseApiResponse<{ feedback?: FeedbackRequestRecord[] }>(feedbackRes),
        ]);
        if (
          !cancelled &&
          parsedPatients.ok &&
          Array.isArray(parsedPatients.data?.patients) &&
          parsedPatients.data.patients.length > 0
        ) {
          const synced = parsedPatients.data.patients.map((p) => hydratePatientRecord(p));
          setPatients(synced);
          setSelectedPatientId((prev) =>
            synced.some((p) => p.id === prev) ? prev : synced[0].id
          );
        }
        if (!cancelled && parsedRequests.ok && Array.isArray(parsedRequests.data?.requests)) {
          setAppointmentRequests(parsedRequests.data.requests);
        }
        if (!cancelled && parsedFeedback.ok && Array.isArray(parsedFeedback.data?.feedback)) {
          setSubmittedFeedbackCount(
            parsedFeedback.data.feedback.filter((f) => f.status === 'Submitted').length
          );
        }
      } catch {
        // Keep current local view if transient fetch fails
      }
    })();

    const feedbackPoll = window.setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await fetch('/api/feedback', {
          headers: { Authorization: `Bearer ${authToken}` },
          cache: 'no-store',
        });
        if (res.status === 401) {
          if (!cancelled) handleSessionExpired();
          return;
        }
        const parsed = await parseApiResponse<{ feedback?: FeedbackRequestRecord[] }>(res);
        if (!cancelled && parsed.ok && Array.isArray(parsed.data?.feedback)) {
          setSubmittedFeedbackCount(
            parsed.data.feedback.filter((f) => f.status === 'Submitted').length
          );
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 8000);

    return () => {
      cancelled = true;
      window.clearInterval(feedbackPoll);
    };
  }, [authToken, staffProfile]);

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) ?? patients[0],
    [patients, selectedPatientId]
  );

  function handleOpenLogin(mode: 'signin' | 'register' = 'signin') {
    setLoginInitialMode(mode);
    setLoggedOutNotice(false);
    setSurfaceMode('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleLaunchApp(view: AppView = 'worklist', patientId?: string) {
    if (patientId) {
      setSelectedPatientId(patientId);
    }
    setActiveView(view);
    setSurfaceMode('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectPatient(patientId: string) {
    setSelectedPatientId(patientId);
    setActiveView('review');
    setMobileNavOpen(false);
  }

  function handleUpdatePatient(updated: PatientRecord) {
    const hydrated = hydratePatientRecord(updated);
    setPatients((prev) =>
      prev
        .map((p) => (p.id === hydrated.id ? hydrated : p))
        .sort((a, b) => b.riskScore - a.riskScore)
    );
    if (authToken && staffProfile?.role !== 'Patient') {
      void fetch(`/api/patients/${encodeURIComponent(hydrated.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ patient: hydrated }),
      }).catch(() => {});
    }
  }

  function handlePatientsIngested(newRecords: PatientRecord[], selectFirst = false) {
    setPatients((prev) => {
      const merged = [...newRecords, ...prev];
      return merged.sort((a, b) => b.riskScore - a.riskScore);
    });
    if (authToken && staffProfile?.role !== 'Patient' && newRecords.length > 0) {
      void fetch('/api/patients', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ patients: newRecords }),
      }).catch(() => {});
    }
    if (selectFirst && newRecords[0]) {
      setSelectedPatientId(newRecords[0].id);
      setActiveView('review');
    } else {
      setActiveView('worklist');
    }
  }

  function handleAuthenticated(token: string, staff: StaffProfile) {
    setAuthToken(token);
    setStaffProfile(staff);
    setLoggedOutNotice(false);
    setSurfaceMode('workspace');
    setActiveView('worklist');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleLogout() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const tokenToRevoke = authToken;
    setAuthToken(null);
    setStaffProfile(null);
    setAppointmentRequests([]);
    setSubmittedFeedbackCount(0);
    setMobileNavOpen(false);
    setLoggedOutNotice(true);
    setLoginInitialMode('signin');
    setActiveView('worklist');
    // Return any logged-out user (Patient, Doctor, or Nurse / Staff) cleanly to the HexaCare main website
    setSurfaceMode('website');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (tokenToRevoke) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // Session cleared locally even if network fails
      }
    }
  }

  function handleSessionExpired() {
    setAuthToken(null);
    setStaffProfile(null);
    setMobileNavOpen(false);
    setLoggedOutNotice(true);
    setLoginInitialMode('signin');
    setSurfaceMode('workspace');
  }

  function handleResetDemoData() {
    setPatients(INITIAL_PATIENTS);
    setSelectedPatientId(INITIAL_PATIENTS[0].id);
    localStorage.removeItem(STORAGE_KEY);
    if (authToken && staffProfile?.role !== 'Patient') {
      void fetch('/api/patients/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
  }

  const mapsQuotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (publicFeedbackToken) {
    return (
      <>
        {mapsQuotaBanner}
        <PublicFeedbackForm token={publicFeedbackToken} />
      </>
    );
  }

  if (surfaceMode === 'website') {
    return (
      <>
        {mapsQuotaBanner}
        <LandingWebsiteView
          patients={patients}
          isAuthenticated={Boolean(authToken && staffProfile)}
          loggedOutNotice={loggedOutNotice}
          onDismissLoggedOutNotice={() => setLoggedOutNotice(false)}
          onOpenLogin={handleOpenLogin}
          onLaunchApp={handleLaunchApp}
          onLogout={handleLogout}
        />
      </>
    );
  }

  if (!authToken || !staffProfile) {
    return (
      <>
        {mapsQuotaBanner}
        <StaffLoginView
          initialMode={loginInitialMode}
          onAuthenticated={handleAuthenticated}
          onBackToWebsite={() => {
            setSurfaceMode('website');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          loggedOutNotice={loggedOutNotice}
        />
      </>
    );
  }

  if (staffProfile.role === 'Patient') {
    return (
      <>
        {mapsQuotaBanner}
        <PatientPortalView
          authToken={authToken}
          staffProfile={staffProfile}
          onSessionExpired={handleSessionExpired}
          onLogout={handleLogout}
        />
      </>
    );
  }

  const pendingReviewCount = patients.filter(
    (p) => p.reviewStatus === 'Pending Review' || p.reviewStatus === 'Flagged'
  ).length;

  const openFollowUpCount = patients.reduce(
    (sum, p) =>
      sum +
      (p.followUpTasks || []).filter(
        (t) => t.status === 'Pending' || t.status === 'Scheduled'
      ).length,
    0
  );

  const pendingApptRequestsCount = appointmentRequests.filter(
    (r) => r.status === 'Pending Staff Approval'
  ).length;

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof Activity;
    meta?: string;
  }> = [
    {
      id: 'worklist',
      label: 'All Patients',
      icon: Activity,
      meta: String(patients.length),
    },
    {
      id: 'review',
      label: 'Patient Record',
      icon: ClipboardCheck,
    },
    {
      id: 'appointmentRequests',
      label: 'Appointment Requests',
      icon: CalendarCheck,
      meta: pendingApptRequestsCount > 0 ? String(pendingApptRequestsCount) : undefined,
    },
    {
      id: 'careReview',
      label: 'Care Review',
      icon: ClipboardList,
      meta: pendingReviewCount > 0 ? String(pendingReviewCount) : undefined,
    },
    {
      id: 'followUps',
      label: 'Follow-Ups',
      icon: ListChecks,
      meta: openFollowUpCount > 0 ? String(openFollowUpCount) : undefined,
    },
    {
      id: 'feedback',
      label: 'Patient Feedback',
      icon: MessageSquareText,
      meta: submittedFeedbackCount > 0 ? String(submittedFeedbackCount) : undefined,
    },
    {
      id: 'analytics',
      label: 'Department Trends',
      icon: BarChart3,
    },
    {
      id: 'ingest',
      label: 'Add Patient',
      icon: UserPlus,
    },
    {
      id: 'blueprint',
      label: 'Pitch & Blueprint',
      icon: BookOpen,
    },
  ];

  const activeNavMeta = navItems.find((item) => item.id === activeView) || navItems[0];
  const ActiveNavIcon = activeNavMeta.icon;

  const breadcrumbLabel: Record<AppView, string> = {
    worklist: 'All Patients',
    review: `All Patients / ${selectedPatient?.name ?? ''}`,
    appointmentRequests: 'Appointment Requests · Patient-Submitted Slot Bookings',
    careReview: 'Care Review · Pending, Approved & Rejected Plans',
    followUps: 'Follow-Ups · Pending, Scheduled & Completed Tasks',
    feedback: 'Real-Time Mobile Patient Feedback',
    analytics: 'Department Trends & Bed Capacity',
    ingest: 'Add New Patient',
    blueprint: 'Clinical Platform Blueprint',
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {mapsQuotaBanner}
      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar (256px) */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
          <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200">
            <button
              type="button"
              onClick={() => setSurfaceMode('website')}
              className="inline-flex items-center hover:opacity-90 whitespace-nowrap cursor-pointer transition-opacity"
            >
              <HexaCareLogo size="sm" showWordmark />
            </button>
            <span className="text-[11px] font-semibold text-teal-700 whitespace-nowrap">
              {staffProfile.role === 'Physician / Doctor' ? 'Doctor' : 'Staff'}
            </span>
          </div>

          <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`group w-full flex items-center justify-between px-3 py-2.5 text-sm rounded-lg border transition-all duration-150 whitespace-nowrap cursor-pointer ${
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
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.meta && (
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ml-2 ${
                        active ? 'text-teal-100' : 'text-slate-500 group-hover:text-teal-800'
                      }`}
                    >
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-4 mt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setSurfaceMode('website');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-slate-700 bg-white hover:bg-teal-50 hover:text-teal-950 border border-transparent hover:border-teal-300 rounded-lg transition-all whitespace-nowrap cursor-pointer"
              >
                <Globe className="w-4 h-4 text-slate-500 shrink-0" />
                <span>HexaCare Hospital Website</span>
              </button>
            </div>
          </nav>

          <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-3">
            <div>
              <div className="font-semibold text-slate-900 truncate">{staffProfile.name}</div>
              <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                {staffProfile.role} · <span className="font-mono">{staffProfile.staffId}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-red-600 hover:text-white border border-slate-200 hover:border-red-600 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Log Out</span>
            </button>

            <button
              type="button"
              onClick={handleResetDemoData}
              className="text-teal-700 hover:text-teal-950 font-semibold cursor-pointer"
            >
              Reset sample cohort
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
            <aside className="relative w-64 max-w-full bg-white h-full border-r border-slate-200 flex flex-col z-50">
              <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
                <HexaCareLogo size="sm" showWordmark />
                <button
                  type="button"
                  aria-label="Close navigation"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveView(item.id);
                        setMobileNavOpen(false);
                      }}
                      className={`group w-full flex items-center justify-between px-3 py-2.5 text-sm rounded-lg border transition-all duration-150 cursor-pointer ${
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
                        <span>{item.label}</span>
                      </span>
                      {item.meta && (
                        <span
                          className={`text-xs font-mono font-semibold tabular-nums ${
                            active ? 'text-teal-100' : 'text-slate-500 group-hover:text-teal-800'
                          }`}
                        >
                          {item.meta}
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setSurfaceMode('website');
                    setMobileNavOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-teal-50 hover:text-teal-950 rounded-lg cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>HexaCare Hospital Website</span>
                </button>
              </nav>

              <div className="p-4 border-t border-slate-200 space-y-3">
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 truncate">{staffProfile.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {staffProfile.role} · <span className="font-mono">{staffProfile.staffId}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full h-9 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-600 hover:text-white border border-red-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Log Out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Viewport */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          {/* Top Bar */}
          <header className="h-16 bg-white/95 border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-10 backdrop-blur-sm">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 truncate">
                <ActiveNavIcon className="w-4 h-4 shrink-0 text-teal-700" />
                <span className="truncate">{breadcrumbLabel[activeView]}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setActiveView('ingest')}
                className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md shadow-xs transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Patient</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-red-600 hover:text-white border border-slate-300 hover:border-red-600 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </header>

          {/* Page Content */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            {activeView === 'worklist' && (
              <WorklistView
                patients={patients}
                staffName={staffProfile.name}
                onSelectPatient={handleSelectPatient}
                onUpdatePatient={handleUpdatePatient}
                onNavigateIngest={() => setActiveView('ingest')}
                onOpenCareReview={() => setActiveView('careReview')}
                onOpenFollowUps={() => setActiveView('followUps')}
              />
            )}

            {activeView === 'review' && selectedPatient && (
              <ClinicianReviewView
                key={selectedPatient.id}
                patient={selectedPatient}
                staffName={staffProfile.name}
                staffRole={staffProfile.role}
                authToken={authToken}
                onSessionExpired={handleSessionExpired}
                onBack={() => setActiveView('worklist')}
                onUpdatePatient={handleUpdatePatient}
                onOpenCareReview={() => setActiveView('careReview')}
                onOpenFollowUps={() => setActiveView('followUps')}
              />
            )}

            {activeView === 'appointmentRequests' && (
              <AppointmentRequestsView
                requests={appointmentRequests}
                authToken={authToken}
                onSessionExpired={handleSessionExpired}
                onUpdateRequest={(updatedReq) =>
                  setAppointmentRequests((prev) =>
                    prev.map((r) => (r.id === updatedReq.id ? updatedReq : r))
                  )
                }
                onPatientUpdated={(updatedPatient) => {
                  const hydrated = hydratePatientRecord(updatedPatient);
                  setPatients((prev) =>
                    prev
                      .map((p) => (p.id === hydrated.id ? hydrated : p))
                      .sort((a, b) => b.riskScore - a.riskScore)
                  );
                }}
                onSelectPatient={handleSelectPatient}
              />
            )}

            {activeView === 'careReview' && (
              <CareReviewView
                patients={patients}
                staffName={staffProfile.name}
                onSelectPatient={handleSelectPatient}
                onUpdatePatient={handleUpdatePatient}
                onOpenFollowUps={() => setActiveView('followUps')}
              />
            )}

            {activeView === 'followUps' && (
              <FollowUpsView
                patients={patients}
                staffName={staffProfile.name}
                onSelectPatient={handleSelectPatient}
                onUpdatePatient={handleUpdatePatient}
              />
            )}

            {activeView === 'feedback' && (
              <FeedbackHubView
                patients={patients}
                authToken={authToken}
                onSessionExpired={handleSessionExpired}
                onSelectPatient={handleSelectPatient}
              />
            )}

            {activeView === 'analytics' && <AnalyticsView patients={patients} />}

            {activeView === 'ingest' && (
              <IngestPatientView
                authToken={authToken}
                onSessionExpired={handleSessionExpired}
                onPatientsIngested={handlePatientsIngested}
              />
            )}

            {activeView === 'blueprint' && (
              <BlueprintGuideView
                onNavigate={(target) => {
                  setActiveView(target);
                }}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
