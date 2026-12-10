import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Ambulance,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  FlaskConical,
  Home,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Phone,
  Pill,
  Stethoscope,
  X,
} from 'lucide-react';
import {
  CLINICAL_SPECIALTIES,
  HEXACARE_CONSULTANTS,
  HEXACARE_EMERGENCY_LINE,
  HEXACARE_HELPLINE,
  HEXACARE_HOME_LAB_LINE,
  type HospitalConsultantProfile,
} from '../data/hospitalCatalog.ts';
import { parseApiResponse } from '../lib/http.ts';
import type {
  HospitalRatingSummary,
  PatientRecord,
  PublicHospitalReview,
} from '../types/clinical.ts';
import HexaCareLocationMap from './HexaCareLocationMap.tsx';
import HexaCareLogo from './HexaCareLogo.tsx';
import HospitalRatingsSection, { StarRow } from './HospitalRatingsSection.tsx';

type WorkspaceView = 'worklist' | 'review' | 'analytics' | 'ingest' | 'blueprint';

interface LandingWebsiteViewProps {
  patients: PatientRecord[];
  isAuthenticated?: boolean;
  loggedOutNotice?: boolean;
  onDismissLoggedOutNotice?: () => void;
  onOpenLogin: (mode?: 'signin' | 'register') => void;
  onLaunchApp: (view?: WorkspaceView, patientId?: string) => void;
  onLogout?: () => void;
}

interface HospitalServiceItem {
  id: string;
  index: string;
  title: string;
  shortTag: string;
  availability: string;
  responseTime: string;
  summary: string;
  details: string[];
  image: string;
  imageAlt: string;
  helpline: string;
  Icon: typeof Stethoscope;
}

const HOSPITAL_IMAGES = {
  exterior: '/src/assets/images/hexacare_exterior_facade_1796914433437.jpg',
  lobby: '/src/assets/images/hexacare_reception_lobby_1796914434789.jpg',
  specialties: '/src/assets/images/hexacare_consultation_suite_1796914434984.jpg',
  pharmacy: '/src/assets/images/hexacare_pharmacy_diagnostics_1796914454728.jpg',
  emergency: '/src/assets/images/hexacare_emergency_ambulance_1796914435867.jpg',
};

const HOSPITAL_SERVICES: HospitalServiceItem[] = [
  {
    id: 'consultation',
    index: '01',
    title: '24/7 Medical Consultation',
    shortTag: 'Round-the-Clock Physicians',
    availability: 'Open 24 Hours · 365 Days',
    responseTime: 'Under 10 min triage',
    summary:
      'Walk-in and scheduled consultations with duty physicians and senior specialists across General Medicine, Cardiology, Pediatrics, Orthopedics, and emergency acute care—day or night.',
    details: [
      'Immediate vitals triage, ECG evaluation, and fever/acute symptom management around the clock',
      'Direct referral continuity with HexaCare’s 11 clinical specialty departments and digital patient records',
      'Multilingual discharge and home recovery guidance synced directly to your HexaCare Patient Portal',
    ],
    image: HOSPITAL_IMAGES.specialties,
    imageAlt: 'HexaCare Clinical Specialties consultation wing and specialist suites',
    helpline: HEXACARE_HELPLINE,
    Icon: Stethoscope,
  },
  {
    id: 'pharmacy',
    index: '02',
    title: '24/7 Pharmacy',
    shortTag: 'In-House Accredited Dispensary',
    availability: 'Open 24 Hours · Ground Floor',
    responseTime: 'Instant prescription fill',
    summary:
      'Fully stocked hospital pharmacy dispensing genuine acute, chronic, insulin cold-chain, pediatric, and post-operative prescriptions with pharmacist dosage counseling.',
    details: [
      'Temperature-controlled storage for insulin pens, vaccines, and critical cardiac medications',
      'Zero-error pharmacist verification linked directly to your consultant’s digital prescription',
      'Clear morning, afternoon, evening, and night meal-timing counseling for patients and caregivers',
    ],
    image: HOSPITAL_IMAGES.pharmacy,
    imageAlt: 'HexaCare 24/7 Pharmacy dispensary counter and diagnostic wing',
    helpline: HEXACARE_HELPLINE,
    Icon: Pill,
  },
  {
    id: 'home-sample',
    index: '03',
    title: 'Home Sample Collection',
    shortTag: 'Doorstep Phlebotomy Across OMR',
    availability: 'Daily · 06:00 AM – 08:00 PM',
    responseTime: '60 min doorstep arrival',
    summary:
      'Certified HexaCare phlebotomists visit your home or office near Siruseri, Navalur, Padur, and Kelambakkam for sterile fasting blood, HbA1c, lipid, thyroid, and urine collection.',
    details: [
      'Barcoded vacuum-sealed collection kits transported in cold-chain carriers straight to HexaCare Lab',
      'Same-day digital reports uploaded directly to your HexaCare Patient Portal and shared with your doctor',
      'Ideal for senior citizens, post-discharge recovery tracking, and routine preventive checkups',
    ],
    image: HOSPITAL_IMAGES.lobby,
    imageAlt: 'HexaCare reception and home diagnostics coordination desk',
    helpline: HEXACARE_HOME_LAB_LINE,
    Icon: Home,
  },
  {
    id: 'ambulance',
    index: '04',
    title: 'Ambulance Services',
    shortTag: 'Advanced Cardiac Life Support',
    availability: '24/7 GPS-Dispatched Fleet',
    responseTime: '8–12 min Siruseri dispatch',
    summary:
      'Dedicated 24/7 ALS and BLS ambulances stationed at Hexaware Siruseri Gate 1 equipped with defibrillators, oxygen support, multipara monitors, and trained EMT paramedics.',
    details: [
      'Direct radio handoff to HexaCare Emergency Bay physicians before the patient arrives at the gate',
      'Equipped for cardiac emergencies, trauma stabilization, pediatric urgent transport, and inter-facility transfers',
      'Dedicated emergency hotline with live dispatch coordination along the OMR–Siruseri corridor',
    ],
    image: HOSPITAL_IMAGES.emergency,
    imageAlt: 'HexaCare 24/7 Emergency advanced life-support ambulance at hospital bay',
    helpline: HEXACARE_EMERGENCY_LINE,
    Icon: Ambulance,
  },
  {
    id: 'diagnostics',
    index: '05',
    title: 'Diagnostic Support',
    shortTag: 'Automated Pathology & Imaging',
    availability: '24/7 Lab · Digital Imaging',
    responseTime: 'Same-day verified results',
    summary:
      'Integrated clinical pathology, biochemistry, microbiology, digital X-ray, 12-lead ECG, ultrasound, and spirometry under one roof for rapid physician decision-making.',
    details: [
      'Complete blood panels (CBC, HbA1c, LFT, KFT, Thyroid, Viral Fever Panels) with dual-level QC',
      'On-site 12-lead ECG, echocardiography, pulmonary function testing, and preventive health packages',
      'Trend-tracked lab reports accessible anytime inside the HexaCare Patient Portal with AI explanation',
    ],
    image: HOSPITAL_IMAGES.pharmacy,
    imageAlt: 'HexaCare diagnostic sample collection and automated lab services',
    helpline: HEXACARE_HOME_LAB_LINE,
    Icon: FlaskConical,
  },
];

const VIRTUAL_TOUR_ZONES = [
  {
    id: 'campus',
    floor: 'Main Campus',
    title: 'HexaCare Hospital Exterior · Siruseri Gate 1',
    subtitle: 'Grand arrival portico, drop-off bay, and landscaped patient entrance on OMR',
    image: HOSPITAL_IMAGES.exterior,
    highlights: ['Wheelchair-accessible portico', 'Dedicated valet & visitor parking', 'Direct SIPCOT Gate 1 access'],
  },
  {
    id: 'ground-lobby',
    floor: 'Ground Floor',
    title: 'HexaCare Reception & Patient Lounge',
    subtitle: 'Paperless registration desk, sunlit atrium waiting lounge, and helpdesk',
    image: HOSPITAL_IMAGES.lobby,
    highlights: ['Express digital check-in', 'Multilingual care coordinators', 'Calm skylight waiting lounge'],
  },
  {
    id: 'first-floor',
    floor: 'First Floor',
    title: 'HexaCare Clinical Specialties Wing',
    subtitle: '11 dedicated outpatient consultation suites with private acoustic glass doors',
    image: HOSPITAL_IMAGES.specialties,
    highlights: ['Cardiology, Ortho & ENT suites', 'Integrated digital nurse stations', 'Minimal wait-time flow'],
  },
  {
    id: 'pharmacy-lab',
    floor: 'Ground Floor · East',
    title: 'HexaCare 24/7 Pharmacy & Diagnostic Lab',
    subtitle: 'Round-the-clock prescription dispensary paired with private sample collection bays',
    image: HOSPITAL_IMAGES.pharmacy,
    highlights: ['24/7 cold-chain pharmacy', 'Private phlebotomy booths', 'Same-day digital reports'],
  },
  {
    id: 'emergency-bay',
    floor: 'Emergency Wing',
    title: 'HexaCare 24/7 Emergency & Ambulance Bay',
    subtitle: 'Direct ambulance portico with ALS fleet and immediate trauma & cardiac triage',
    image: HOSPITAL_IMAGES.emergency,
    highlights: ['24/7 ALS ambulance dock', 'Rapid cardiac & trauma bay', 'Direct OMR emergency entry'],
  },
];

const CARE_JOURNEY_STEPS = [
  { step: '01', title: 'Quick Registration', desc: 'Express check-in at HexaCare Reception or online portal.' },
  { step: '02', title: 'Specialist Consult', desc: 'Meet experienced consultants across 11 specialties.' },
  { step: '03', title: 'Diagnostics', desc: 'On-site lab, ECG, imaging, or home sample pickup.' },
  { step: '04', title: '24/7 Pharmacy', desc: 'Verified prescriptions with clear meal-timing guidance.' },
  { step: '05', title: 'Home Recovery', desc: 'Digital reports, reminders, and AI Care Assistant.' },
];

export default function LandingWebsiteView({
  isAuthenticated = false,
  loggedOutNotice = false,
  onDismissLoggedOutNotice,
  onOpenLogin,
  onLaunchApp,
  onLogout,
}: LandingWebsiteViewProps) {
  const [activeServiceId, setActiveServiceId] = useState<string>(HOSPITAL_SERVICES[0].id);
  const [selectedSpecialtyName, setSelectedSpecialtyName] = useState<string>(
    CLINICAL_SPECIALTIES[0].name
  );
  const [consultantFilter, setConsultantFilter] = useState<string>('All');
  const [profileModalDoctor, setProfileModalDoctor] =
    useState<HospitalConsultantProfile | null>(null);
  const [activeTourId, setActiveTourId] = useState<string>(VIRTUAL_TOUR_ZONES[0].id);
  const [tourZoomed, setTourZoomed] = useState(false);

  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [publicReviews, setPublicReviews] = useState<PublicHospitalReview[]>([]);
  const [ratingSummary, setRatingSummary] = useState<HospitalRatingSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/reviews/public', { cache: 'no-store' });
        const parsed = await parseApiResponse<{
          reviews?: PublicHospitalReview[];
          summary?: HospitalRatingSummary;
        }>(res);
        if (!cancelled && parsed.ok && parsed.data) {
          if (Array.isArray(parsed.data.reviews)) setPublicReviews(parsed.data.reviews);
          if (parsed.data.summary) setRatingSummary(parsed.data.summary);
        }
      } catch {
        // Keep graceful fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeService =
    HOSPITAL_SERVICES.find((s) => s.id === activeServiceId) ?? HOSPITAL_SERVICES[0];
  const activeSpecialty =
    CLINICAL_SPECIALTIES.find((s) => s.name === selectedSpecialtyName) ??
    CLINICAL_SPECIALTIES[0];
  const activeTourZone =
    VIRTUAL_TOUR_ZONES.find((z) => z.id === activeTourId) ?? VIRTUAL_TOUR_ZONES[0];

  const consultantSpecialtyTabs = useMemo(() => {
    const unique = Array.from(new Set(HEXACARE_CONSULTANTS.map((c) => c.specialty)));
    return ['All', ...unique];
  }, []);

  const filteredConsultants = useMemo(() => {
    if (consultantFilter === 'All') return HEXACARE_CONSULTANTS;
    return HEXACARE_CONSULTANTS.filter((c) => c.specialty === consultantFilter);
  }, [consultantFilter]);

  function markImageFailed(key: string) {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  }

  function handleCopyPhone(phone: string) {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      window.setTimeout(() => setCopiedPhone(null), 2000);
    }
  }

  function scrollToSection(id: string) {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleJumpToConsultantSpecialty(specialtyName: string) {
    const normalized = specialtyName.startsWith('ENT') ? 'ENT' : specialtyName;
    const hasDoctor = HEXACARE_CONSULTANTS.some((c) => c.specialty === normalized);
    setConsultantFilter(hasDoctor ? normalized : 'All');
    scrollToSection('consultants');
  }

  function handleBookAppointmentClick() {
    setProfileModalDoctor(null);
    if (isAuthenticated) {
      onLaunchApp('worklist');
    } else {
      onOpenLogin('signin');
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Sticky Top Header: Brand | About Services Specialties Consultants Reviews | Call & Support + Login */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Colorful HexaCare Logo + Brand Wordmark */}
          <a
            href="#about"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('about');
            }}
            className="inline-flex items-center whitespace-nowrap shrink-0 hover:opacity-95 transition-opacity"
          >
            <HexaCareLogo size="md" showWordmark />
          </a>

          {/* Zone 2: Uniform Horizontal Navigation Links with Clear Hover Highlights */}
          <nav
            className="hidden lg:flex items-center gap-2 text-sm font-semibold"
            aria-label="Primary hospital navigation"
          >
            {[
              { id: 'about', label: 'About' },
              { id: 'services', label: 'Services' },
              { id: 'specialties', label: 'Specialties' },
              { id: 'consultants', label: 'Consultants' },
              { id: 'reviews', label: 'Reviews' },
            ].map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.id);
                }}
                className="px-3 py-1.5 rounded-md border-b-2 border-transparent text-slate-800 hover:bg-teal-50 hover:text-teal-950 hover:border-teal-600 hover:shadow-xs transition-all duration-150 whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: Top-Right Call & Support + Login / Portal + Log Out */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSupportModalOpen(true)}
              className="h-9 px-3 sm:px-3.5 inline-flex items-center gap-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 hover:border-teal-400 border border-teal-200 rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span className="hidden sm:inline font-mono tabular-nums">{HEXACARE_HELPLINE}</span>
              <span className="sm:hidden">Call</span>
              <span className="hidden xl:inline text-teal-700 font-medium">· Support</span>
            </button>

            <button
              type="button"
              onClick={() => (isAuthenticated ? onLaunchApp('worklist') : onOpenLogin('signin'))}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 hover:shadow-sm rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>{isAuthenticated ? 'Open Portal' : 'Login'}</span>
            </button>

            {isAuthenticated && onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white border border-rose-200 hover:border-rose-600 rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Log Out</span>
              </button>
            )}

            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-950 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Nav */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center gap-2 text-sm font-semibold">
            {[
              { id: 'about', label: 'About' },
              { id: 'services', label: 'Services' },
              { id: 'specialties', label: 'Specialties' },
              { id: 'consultants', label: 'Consultants' },
              { id: 'reviews', label: 'Reviews' },
              { id: 'location-virtual', label: 'Location & Virtual View' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="px-3 py-1.5 rounded-md text-slate-800 bg-slate-100 hover:bg-teal-50 hover:text-teal-950 border border-transparent hover:border-teal-300 transition-all cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Clean Universal Log-Out Confirmation Banner */}
      {loggedOutNotice && (
        <div className="bg-emerald-50 border-b border-emerald-200">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                You have been <strong className="font-semibold text-emerald-900">logged out securely</strong> from your HexaCare portal session.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onDismissLoggedOutNotice?.();
                  onOpenLogin('signin');
                }}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In Again</span>
              </button>
              <button
                type="button"
                onClick={() => onDismissLoggedOutNotice?.()}
                aria-label="Dismiss logout notice"
                className="p-1.5 text-emerald-800 hover:text-emerald-950 hover:bg-emerald-100 rounded-md transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main>
        {/* 1. HERO + ABOUT HOSPITAL OVERVIEW (with HexaCare Architectural Images) */}
        <section id="about" className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-10 pb-16 lg:pt-14 lg:pb-20 scroll-mt-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* First (Left / Top): Hero Architectural Visual */}
            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[320px] lg:min-h-[430px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {!failedImages['hero-exterior'] ? (
                  <img
                    src={HOSPITAL_IMAGES.exterior}
                    alt="HexaCare Multi-Specialty Hospital exterior campus at Siruseri, Chennai"
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed('hero-exterior')}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-800 to-teal-900 flex items-center justify-center p-8 text-white">
                    <span className="text-sm font-medium">HexaCare Multi-Specialty Hospital</span>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-6">
                  <p className="text-sm font-semibold text-white">
                    HexaCare Multi-Specialty Hospital · Siruseri, OMR
                  </p>
                  <p className="mt-1 text-xs text-slate-200">
                    Located at Hexaware, Siruseri, Gate 1 · 24/7 Emergency, Pharmacy, Diagnostics &amp; Specialist OPD
                  </p>
                </div>
              </div>
            </div>

            {/* Second (Right / Below): Colorful Logo & Hospital Narrative Text */}
            <div className="lg:col-span-6 flex flex-col justify-between py-1">
              <div>
                <div className="flex items-center gap-4">
                  <HexaCareLogo size="lg" />
                  <div className="min-w-0">
                    <div
                      className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 leading-tight"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Hexa<span className="text-teal-700">Care</span> Multi-Specialty Hospital
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-teal-800">
                      Hexaware, Siruseri, Gate 1 · OMR, Chennai
                    </p>
                  </div>
                </div>

                <h1
                  className="mt-6 font-bold tracking-tight text-slate-950 leading-[1.08]"
                  style={{
                    fontSize: 'clamp(2.15rem, 3.7vw, 3.35rem)',
                    textWrap: 'balance',
                  }}
                >
                  Trusted multi-specialty healthcare right at Siruseri, around the clock.
                </h1>

                <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  HexaCare brings 24/7 physician consultations, experienced super-specialists across 11 departments, in-house pharmacy, rapid diagnostics, and doorstep sample collection together with a connected digital Patient Portal for seamless recovery at home.
                </p>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenLogin('signin')}
                    className="h-11 px-6 inline-flex items-center gap-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Book Appointment / Portal Login</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('location-virtual')}
                    className="h-11 px-5 inline-flex items-center gap-2 text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Compass className="w-4 h-4 text-teal-700" />
                    <span>Explore Virtual View &amp; Map</span>
                  </button>
                </div>
              </div>

              {/* Compact Trust & Live Rating Footer inside Hero */}
              <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <StarRow rating={ratingSummary?.averageRating ?? 4.8} size="sm" />
                  <div className="text-xs text-slate-700">
                    <span className="font-mono font-bold tabular-nums text-slate-950">
                      {ratingSummary && ratingSummary.totalReviews > 0
                        ? `${ratingSummary.averageRating.toFixed(1)}/5.0`
                        : '4.8/5.0'}
                    </span>{' '}
                    <span className="text-slate-500">
                      from {ratingSummary?.totalReviews ?? 4} verified patient reviews
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToSection('reviews')}
                  className="text-xs font-medium text-teal-800 hover:text-teal-950 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Read Patient Reviews</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Quantitative Hospital Proof Strip */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-5">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-950">24/7</div>
              <div className="mt-1 text-xs font-semibold text-slate-800">
                Consultation, Pharmacy &amp; Emergency
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Duty doctors, emergency ambulance fleet, and accredited pharmacy open every day.
              </p>
            </div>
            <div className="p-5">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-950">11</div>
              <div className="mt-1 text-xs font-semibold text-slate-800">Clinical Specialties</div>
              <p className="mt-1 text-xs text-slate-500">
                Cardiology to Pulmonology, Dentistry, ENT, Pediatrics, Orthopedics, and General Medicine.
              </p>
            </div>
            <div className="p-5">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-950">10+</div>
              <div className="mt-1 text-xs font-semibold text-slate-800">Senior Consultants</div>
              <p className="mt-1 text-xs text-slate-500">
                Experienced MD, MS, and DM specialists with 8–20 years of clinical excellence.
              </p>
            </div>
            <div className="p-5">
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-950">
                {ratingSummary && ratingSummary.totalReviews > 0
                  ? `${ratingSummary.averageRating.toFixed(1)} / 5`
                  : '4.8 / 5'}
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-800">
                Transparent Patient Rating
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Live verified star ratings published directly from patient recovery feedback.
              </p>
            </div>
          </div>

          {/* About HexaCare Overview & Photo Gallery + Care Journey */}
          <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-medium text-teal-800">01. About HexaCare Hospital</p>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950">
                Neighborhood accessibility backed by tertiary-grade clinical rigor.
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Designed around calm architecture, rapid diagnostics, and clear communication, HexaCare serves families, IT corridor professionals, and senior citizens across Siruseri, Navalur, Padur, and Kelambakkam.
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every visit connects smoothly to our digital HexaCare Patient Portal—giving patients immediate access to prescriptions, blood and urine lab reports, daily tablet schedules, multilingual home care guidance, and our 24/7 AI Care Assistant.
              </p>

              <div className="pt-2 divide-y divide-slate-200 border-y border-slate-200 text-xs">
                <div className="py-3 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Clinical Continuity</span>
                  <span className="text-slate-600">Unified OPD, Lab, Pharmacy &amp; Home Recovery</span>
                </div>
                <div className="py-3 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Patient Transparency</span>
                  <span className="text-slate-600">Open hospital ratings &amp; verified reviews</span>
                </div>
                <div className="py-3 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Campus Location</span>
                  <span className="text-slate-600">Hexaware, Siruseri, Gate 1 · Chennai</span>
                </div>
              </div>
            </div>

            {/* Hospital Overview Image Pair */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <figure className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                  {!failedImages['about-lobby'] ? (
                    <img
                      src={HOSPITAL_IMAGES.lobby}
                      alt="HexaCare Hospital reception atrium and patient lounge"
                      referrerPolicy="no-referrer"
                      onError={() => markImageFailed('about-lobby')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                      HexaCare Reception Lobby
                    </div>
                  )}
                </div>
                <figcaption className="p-4">
                  <div className="text-sm font-semibold text-slate-950">
                    Ground Floor Reception &amp; Lounge
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    Daylit waiting spaces, zero-clutter digital registration, and dedicated care coordinators for families and elders.
                  </p>
                </figcaption>
              </figure>

              <figure className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                  {!failedImages['about-suites'] ? (
                    <img
                      src={HOSPITAL_IMAGES.specialties}
                      alt="HexaCare Clinical Specialties consultation wing"
                      referrerPolicy="no-referrer"
                      onError={() => markImageFailed('about-suites')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                      HexaCare Specialist Suites
                    </div>
                  )}
                </div>
                <figcaption className="p-4">
                  <div className="text-sm font-semibold text-slate-950">
                    Specialist Consultation Wing
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    Private sound-insulated consultation suites across 11 specialties with immediate diagnostic and prescription sync.
                  </p>
                </figcaption>
              </figure>
            </div>
          </div>

          {/* 5-Step Connected Care Journey */}
          <div className="mt-10 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-950">
                The HexaCare Patient Care Journey
              </h3>
              <span className="text-xs text-slate-500">
                Coordinated seamlessly from arrival through home recovery
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {CARE_JOURNEY_STEPS.map((item) => (
                <div key={item.step} className="space-y-1">
                  <div className="text-xs font-mono font-semibold text-teal-700">
                    Step {item.step}
                  </div>
                  <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. SERVICES — UNIQUE INTERACTIVE ARCHITECTURAL CARE RAIL */}
        <section id="services" className="border-t border-sky-200/70 bg-sky-50/45 py-20 scroll-mt-16">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
                  02. Hospital Services
                </p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                  Five integrated <span className="text-sky-700">round-the-clock care services</span> under one roof.
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Select any service below to explore full operational details, clinical capabilities, and instant access channels at HexaCare Siruseri.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSupportModalOpen(true)}
                className="h-9 px-4 inline-flex items-center gap-2 text-xs font-semibold text-sky-900 bg-white hover:bg-sky-100 hover:border-sky-400 border border-sky-200 rounded-md whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5 text-sky-700" />
                <span>24/7 Service Desk · {HEXACARE_HELPLINE}</span>
              </button>
            </div>

            {/* Interactive 2-Column Signature Service Explorer */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left Vertical Service Selector Rail */}
              <div
                className="lg:col-span-5 flex flex-col divide-y divide-slate-200 border border-sky-200 rounded-xl overflow-hidden bg-white shadow-xs"
                role="tablist"
                aria-label="HexaCare core services"
              >
                {HOSPITAL_SERVICES.map((service) => {
                  const Icon = service.Icon;
                  const active = service.id === activeService.id;
                  return (
                    <button
                      key={service.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveServiceId(service.id)}
                      className={`p-5 text-left transition-all duration-150 cursor-pointer flex items-start justify-between gap-4 ${
                        active
                          ? 'bg-sky-900 text-white shadow-inner'
                          : 'bg-white hover:bg-sky-50 hover:text-sky-950 text-slate-900'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className={`font-mono text-xs font-bold tabular-nums mt-0.5 shrink-0 ${
                            active ? 'text-sky-300' : 'text-sky-700'
                          }`}
                        >
                          {service.index}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold">{service.title}</div>
                          <div
                            className={`mt-1 text-xs ${
                              active ? 'text-sky-100' : 'text-slate-500'
                            }`}
                          >
                            {service.shortTag} · {service.availability}
                          </div>
                        </div>
                      </div>
                      <Icon
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          active ? 'text-sky-300' : 'text-sky-600'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Right Deep Detail Spotlight Panel */}
              <div className="lg:col-span-7 bg-[#F8FAFC] border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
                <div className="relative h-56 sm:h-64 bg-slate-900 overflow-hidden">
                  {!failedImages[`svc-${activeService.id}`] ? (
                    <img
                      src={activeService.image}
                      alt={activeService.imageAlt}
                      referrerPolicy="no-referrer"
                      onError={() => markImageFailed(`svc-${activeService.id}`)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-slate-800 to-teal-900 flex items-center justify-center text-white text-sm font-medium">
                      {activeService.title}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent p-5 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-teal-300">
                        Service {activeService.index} · {activeService.availability}
                      </div>
                      <h3 className="mt-1 text-xl font-semibold text-white">
                        {activeService.title}
                      </h3>
                    </div>
                    <div className="text-xs font-mono text-white bg-slate-950/70 px-3 py-1.5 rounded-md border border-white/15">
                      {activeService.responseTime}
                    </div>
                  </div>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <p className="text-sm text-slate-700 leading-relaxed">
                      {activeService.summary}
                    </p>

                    <div className="space-y-2.5 pt-2 border-t border-slate-200">
                      <div className="text-xs font-semibold text-slate-900">
                        What’s Included Under {activeService.title}
                      </div>
                      <ul className="space-y-2">
                        {activeService.details.map((detail) => (
                          <li
                            key={detail}
                            className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed"
                          >
                            <Check className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                            <span>{detail}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <a
                      href={`tel:${activeService.helpline.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 hover:text-teal-800"
                    >
                      <Phone className="w-3.5 h-3.5 text-teal-700" />
                      <span>Direct Desk:</span>
                      <span className="font-mono tabular-nums text-teal-800">
                        {activeService.helpline}
                      </span>
                    </a>

                    <button
                      type="button"
                      onClick={() => onOpenLogin('signin')}
                      className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Access via Patient Portal</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Scannable 5-Service Reference Strip (all informative details visible at a glance) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {HOSPITAL_SERVICES.map((svc) => (
                <div
                  key={`strip-${svc.id}`}
                  className="bg-white p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="text-[11px] font-mono font-semibold text-teal-700">
                      {svc.index} · {svc.responseTime}
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-slate-950">{svc.title}</h4>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{svc.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveServiceId(svc.id)}
                    className="text-left text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer"
                  >
                    Inspect details →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. CLINICAL SPECIALTIES (All 11 Requested Specialties) */}
        <section id="specialties" className="border-t border-indigo-200/70 bg-indigo-50/40 py-20 scroll-mt-16">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                03. Clinical Specialties
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                Clinical <span className="text-indigo-700">Specialties</span>
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Our hospital offers a wide range of specialized medical services to cater to your health needs across 11 core clinical departments.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* 11 Specialties Structured Directory Grid */}
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {CLINICAL_SPECIALTIES.map((spec, idx) => {
                  const isSelected = spec.name === activeSpecialty.name;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => setSelectedSpecialtyName(spec.name)}
                      className={`p-4 text-left rounded-lg border-2 transition-all duration-150 cursor-pointer flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'bg-indigo-800 border-indigo-900 text-white shadow-md'
                          : 'bg-white border-slate-200 text-slate-900 hover:bg-indigo-50 hover:border-indigo-400 hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-mono font-bold tabular-nums ${
                            isSelected ? 'text-indigo-200' : 'text-indigo-600'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <Activity
                          className={`w-3.5 h-3.5 ${
                            isSelected ? 'text-indigo-200' : 'text-indigo-600'
                          }`}
                        />
                      </div>
                      <div className="text-sm font-bold leading-snug">{spec.name}</div>
                      <div
                        className={`text-[11px] line-clamp-2 ${
                          isSelected ? 'text-indigo-100' : 'text-slate-500'
                        }`}
                      >
                        {spec.opdSchedule}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Specialty Clinical Detail Panel */}
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div>
                  <div className="text-xs font-medium text-teal-800">Selected Department</div>
                  <h3 className="mt-1 text-xl font-semibold text-slate-950">
                    {activeSpecialty.name}
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {activeSpecialty.summary}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-200 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">Key Care Focus</div>
                  <ul className="space-y-2">
                    {activeSpecialty.keyTreatments.map((t) => (
                      <li key={t} className="flex items-center gap-2 text-xs text-slate-700">
                        <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-500 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-teal-700" />
                    <span>OPD Timings</span>
                  </span>
                  <span className="font-medium text-slate-900">{activeSpecialty.opdSchedule}</span>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleJumpToConsultantSpecialty(activeSpecialty.name)}
                    className="w-full h-9 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                  >
                    <span>View Consultants</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleBookAppointmentClick}
                    className="w-full h-9 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-teal-700" />
                    <span>Book Department Visit</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. OUR CONSULTANTS (All 10 Exact Doctors with View Profile & Book Appointment) */}
        <section id="consultants" className="border-t border-emerald-200/70 bg-emerald-50/35 py-20 scroll-mt-16">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  04. Our Consultants
                </p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                  Our <span className="text-emerald-700">Consultants</span>
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  We have a team of experienced consultants dedicated to providing the best care. View their profiles to learn more about their qualifications and experience, or book an appointment directly.
                </p>
              </div>
              <div className="text-xs text-emerald-900 font-mono font-semibold tabular-nums">
                Showing {filteredConsultants.length} of {HEXACARE_CONSULTANTS.length} consultants
              </div>
            </div>

            {/* Interactive Specialty Filter Controls */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-white border border-emerald-200 rounded-lg">
              {consultantSpecialtyTabs.map((spec) => {
                const active = consultantFilter === spec;
                return (
                  <button
                    key={spec}
                    type="button"
                    onClick={() => setConsultantFilter(spec)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-900'
                    }`}
                  >
                    {spec}
                  </button>
                );
              })}
            </div>

            {/* Consultant Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredConsultants.map((doc) => {
                const initials = doc.name
                  .replace(/^Dr\.\s*/i, '')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <article
                    key={doc.id}
                    className="bg-white border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all duration-150 rounded-xl p-5 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-lg bg-emerald-800 text-white font-semibold text-sm flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-slate-950">{doc.name}</h3>
                          <div className="mt-0.5 text-xs font-bold text-emerald-700">
                            {doc.specialty}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {doc.education}
                          </div>
                        </div>
                      </div>

                      <dl className="divide-y divide-slate-200 border-y border-slate-200 text-xs">
                        <div className="py-2 flex items-center justify-between gap-2">
                          <dt className="text-slate-500 font-medium">Specialty</dt>
                          <dd className="font-semibold text-emerald-800">{doc.specialty}</dd>
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <dt className="text-slate-500 font-medium">Experience</dt>
                          <dd className="font-mono font-bold tabular-nums text-slate-950">
                            {doc.experienceYears} Years
                          </dd>
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <dt className="text-slate-500 font-medium">Education</dt>
                          <dd className="font-semibold text-slate-900 text-right">{doc.education}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setProfileModalDoctor(doc)}
                        className="h-9 px-3 text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-emerald-50 hover:text-emerald-900 hover:border-emerald-400 border border-slate-300 rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
                      >
                        View Profile
                      </button>
                      <button
                        type="button"
                        onClick={handleBookAppointmentClick}
                        className="h-9 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 hover:shadow-xs rounded-md transition-all duration-150 whitespace-nowrap cursor-pointer"
                      >
                        Book Appointment
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. LOCATION (LEFT WITH GOOGLE MAP) + VIRTUAL VIEW (RIGHT WITH HEXACARE PICTURES) */}
        <section
          id="location-virtual"
          className="border-t border-slate-200 bg-[#F8FAFC] py-20 scroll-mt-16"
        >
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-teal-800">
                05. Campus Location &amp; Virtual Tour
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
                Visit HexaCare at Hexaware, Siruseri, Gate 1 — or tour inside virtually.
              </h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Explore our exact Siruseri campus map on the left and step through our HexaCare hospital wings in the interactive Virtual View on the right.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* LEFT SIDE: LOCATION + INTERACTIVE GOOGLE MAP */}
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-teal-800 inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Hospital Location &amp; Map</span>
                      </div>
                      <h3 className="mt-1 text-lg font-semibold text-slate-950">
                        HexaCare Hospital — Hexaware, Siruseri, Gate 1
                      </h3>
                    </div>
                    <a
                      href="https://www.google.com/maps/search/?api=1&query=Hexaware+Siruseri+Gate+1+SIPCOT+IT+Park+Chennai"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap shrink-0"
                    >
                      <span>Get Directions</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  {/* Interactive Google Map pinned to Hexaware, Siruseri, Gate 1 */}
                  <HexaCareLocationMap />
                </div>

                {/* Address & Access Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900">Campus Address</div>
                    <p className="text-slate-600 leading-relaxed">
                      Hexaware, Siruseri, Gate 1, SIPCOT IT Park, Old Mahabalipuram Road (OMR), Siruseri, Chennai, Tamil Nadu 603103
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">24/7 Direct Contacts</div>
                    <div className="text-slate-600">
                      Main Desk:{' '}
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {HEXACARE_HELPLINE}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      Emergency Ambulance:{' '}
                      <span className="font-mono font-semibold text-red-700 tabular-nums">
                        {HEXACARE_EMERGENCY_LINE}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      Coordinates: <span className="font-mono tabular-nums">12.8231° N, 80.2215° E</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT SIDE: INTERACTIVE VIRTUAL VIEW WITH HEXACARE HOSPITAL PICTURES */}
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-teal-800 inline-flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5" />
                        <span>HexaCare Virtual View · Interactive Facility Tour</span>
                      </div>
                      <h3 className="mt-1 text-lg font-semibold text-slate-950">
                        {activeTourZone.title}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTourZoomed((z) => !z)}
                      className="h-8 px-3 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {tourZoomed ? 'Reset View' : 'Zoom Inspect'}
                    </button>
                  </div>

                  {/* Floor / Zone Selector Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
                    {VIRTUAL_TOUR_ZONES.map((zone) => {
                      const active = zone.id === activeTourZone.id;
                      return (
                        <button
                          key={zone.id}
                          type="button"
                          onClick={() => {
                            setActiveTourId(zone.id);
                            setTourZoomed(false);
                          }}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-white text-slate-950 shadow-xs'
                              : 'text-slate-600 hover:text-slate-950'
                          }`}
                        >
                          {zone.floor}
                        </button>
                      );
                    })}
                  </div>

                  {/* Main Virtual View Frame */}
                  <div className="relative h-[280px] rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
                    {!failedImages[`tour-${activeTourZone.id}`] ? (
                      <img
                        src={activeTourZone.image}
                        alt={activeTourZone.title}
                        referrerPolicy="no-referrer"
                        onError={() => markImageFailed(`tour-${activeTourZone.id}`)}
                        className={`w-full h-full object-cover transition-transform duration-300 ${
                          tourZoomed ? 'scale-115' : 'scale-100'
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-800 to-teal-900 flex items-center justify-center text-white text-xs">
                        {activeTourZone.title}
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent p-4">
                      <div className="text-[11px] font-mono text-teal-300">
                        HexaCare Hospital · {activeTourZone.floor}
                      </div>
                      <p className="mt-0.5 text-xs text-white leading-relaxed">
                        {activeTourZone.subtitle}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Thumbnail Strip + Zone Highlights */}
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                    {activeTourZone.highlights.map((h) => (
                      <span key={h} className="inline-flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span>{h}</span>
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    {VIRTUAL_TOUR_ZONES.map((zone) => {
                      const active = zone.id === activeTourZone.id;
                      return (
                        <button
                          key={`thumb-${zone.id}`}
                          type="button"
                          onClick={() => {
                            setActiveTourId(zone.id);
                            setTourZoomed(false);
                          }}
                          className={`relative aspect-[16/10] rounded-md overflow-hidden border-2 transition-opacity cursor-pointer ${
                            active
                              ? 'border-teal-700 opacity-100'
                              : 'border-transparent opacity-70 hover:opacity-100'
                          }`}
                          title={zone.title}
                        >
                          <img
                            src={zone.image}
                            alt={zone.floor}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. REVIEWS — LIVE TRANSPARENT HOSPITAL RATINGS */}
        <section id="reviews" className="border-t border-slate-200 bg-white py-20 scroll-mt-16">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-teal-800">
                  06. Verified Patient Reviews &amp; Transparency
                </p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
                  Real star ratings and recovery stories from HexaCare patients.
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Every feedback form and star rating submitted by patients inside the HexaCare Patient Portal reflects here transparently so prospective patients can join with full confidence.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenLogin('register')}
                className="h-10 px-5 inline-flex items-center gap-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Join HexaCare as a Patient</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <HospitalRatingsSection
              reviews={publicReviews}
              summary={ratingSummary}
              heading="HexaCare Hospital Ratings Board"
              subheading="Live 1–5 star ratings and feedback descriptions aggregated across HexaCare wings and clinical specialties."
            />
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200 bg-slate-950 text-slate-300 py-12">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-5 space-y-2.5">
            <div
              className="text-lg font-bold tracking-tight text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Hexa<span className="text-teal-400">Care</span> Hospital
            </div>
            <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
              Hexaware, Siruseri, Gate 1 · SIPCOT IT Park, Old Mahabalipuram Road (OMR), Chennai, Tamil Nadu 603103.
            </p>
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              24/7 Helpline: {HEXACARE_HELPLINE} · Emergency: {HEXACARE_EMERGENCY_LINE}
            </div>
          </div>

          <div className="md:col-span-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-300">
            <button type="button" onClick={() => scrollToSection('about')} className="hover:text-white cursor-pointer">
              About
            </button>
            <button type="button" onClick={() => scrollToSection('services')} className="hover:text-white cursor-pointer">
              Services
            </button>
            <button type="button" onClick={() => scrollToSection('specialties')} className="hover:text-white cursor-pointer">
              Specialties
            </button>
            <button type="button" onClick={() => scrollToSection('consultants')} className="hover:text-white cursor-pointer">
              Consultants
            </button>
            <button type="button" onClick={() => scrollToSection('reviews')} className="hover:text-white cursor-pointer">
              Reviews
            </button>
            <button type="button" onClick={() => scrollToSection('location-virtual')} className="hover:text-white cursor-pointer">
              Location &amp; Virtual View
            </button>
          </div>

          <div className="md:col-span-3 md:text-right space-y-2">
            <button
              type="button"
              onClick={() => onOpenLogin('signin')}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-md cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Portal Login</span>
            </button>
            <div className="text-[11px] text-slate-500">
              © {new Date().getFullYear()} HexaCare Multi-Specialty Hospital
            </div>
          </div>
        </div>
      </footer>

      {/* Consultant Profile Modal */}
      {profileModalDoctor && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Consultant profile for ${profileModalDoctor.name}`}
          onClick={() => setProfileModalDoctor(null)}
        >
          <div
            className="w-full max-w-lg bg-white border border-slate-200 rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-slate-950 text-white flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-teal-400 font-medium">
                  HexaCare Consultant Profile
                </div>
                <h3 className="mt-0.5 text-lg font-semibold">{profileModalDoctor.name}</h3>
              </div>
              <button
                type="button"
                aria-label="Close consultant profile"
                onClick={() => setProfileModalDoctor(null)}
                className="p-1.5 text-slate-300 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <dl className="grid grid-cols-2 gap-3 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg p-4">
                <div>
                  <dt className="text-slate-500">Specialty</dt>
                  <dd className="mt-0.5 font-semibold text-slate-950">
                    {profileModalDoctor.specialty}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Experience</dt>
                  <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-950">
                    {profileModalDoctor.experienceYears} Years
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Education</dt>
                  <dd className="mt-0.5 font-semibold text-slate-950">
                    {profileModalDoctor.education}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">OPD Timings</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {profileModalDoctor.timings}
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-slate-700 leading-relaxed">{profileModalDoctor.bio}</p>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-900">Clinical Focus Areas</div>
                <ul className="space-y-1.5">
                  {profileModalDoctor.focusAreas.map((area) => (
                    <li key={area} className="flex items-center gap-2 text-xs text-slate-700">
                      <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                      <span>{area}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-200 text-xs text-slate-600 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>{profileModalDoctor.clinicRoom}</span>
                </span>
                <span>{profileModalDoctor.languages.join(', ')}</span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setProfileModalDoctor(null)}
                  className="h-9 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleBookAppointmentClick}
                  className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Book Appointment</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 24/7 Call & Support Modal */}
      {supportModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="HexaCare 24/7 Call and Support"
          onClick={() => setSupportModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-teal-900 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-teal-300" />
                <h3 className="text-sm font-semibold">HexaCare 24/7 Call &amp; Support</h3>
              </div>
              <button
                type="button"
                aria-label="Close support dialog"
                onClick={() => setSupportModalOpen(false)}
                className="p-1 text-teal-100 hover:text-white rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              {[
                {
                  label: '24/7 Appointment & Care Desk',
                  phone: HEXACARE_HELPLINE,
                  note: 'Consultations, doctor schedules & pharmacy support',
                },
                {
                  label: '24/7 Emergency & Ambulance',
                  phone: HEXACARE_EMERGENCY_LINE,
                  note: 'Rapid ALS ambulance dispatch at Siruseri Gate 1',
                },
                {
                  label: 'Home Sample Collection Desk',
                  phone: HEXACARE_HOME_LAB_LINE,
                  note: 'Doorstep blood & urine collection · 06:00 AM – 08:00 PM',
                },
              ].map((line) => (
                <div
                  key={line.phone}
                  className="p-3.5 bg-[#F8FAFC] border border-slate-200 rounded-lg flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-slate-950">{line.label}</div>
                    <div className="mt-0.5 text-sm font-mono font-bold tabular-nums text-teal-800">
                      {line.phone}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{line.note}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(line.phone)}
                      className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedPhone === line.phone ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <a
                      href={`tel:${line.phone.replace(/\s+/g, '')}`}
                      className="h-8 px-3 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md inline-flex items-center gap-1"
                    >
                      <Phone className="w-3 h-3" />
                      <span>Call</span>
                    </a>
                  </div>
                </div>
              ))}

              <div className="pt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>Hexaware, Siruseri, Gate 1 · Chennai</span>
                <button
                  type="button"
                  onClick={() => {
                    setSupportModalOpen(false);
                    onOpenLogin('signin');
                  }}
                  className="font-semibold text-teal-800 hover:text-teal-950 cursor-pointer"
                >
                  Open Portal Login →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
