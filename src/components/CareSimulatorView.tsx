import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CalendarCheck,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  PhoneCall,
  ShieldCheck,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { parseApiResponse } from '../lib/http.ts';
import type {
  CareSimulatorLevers,
  PatientRecord,
  SupportedLanguage,
  SymptomTrafficLightGuide,
} from '../types/clinical.ts';

interface CareSimulatorViewProps {
  patient: PatientRecord;
  authToken: string;
  onSessionExpired: () => void;
  onUpdatePatient: (updated: PatientRecord) => void;
}

const LANGUAGES: SupportedLanguage[] = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Spanish',
];

const TEACH_BACK_PROMPTS = [
  {
    id: 'tb-meds',
    label: 'Patient or family caregiver correctly pointed out Morning vs. Night tablets and food rules',
  },
  {
    id: 'tb-redflags',
    label: 'Confirmed they know which warning signs require an immediate call or hospital return',
  },
  {
    id: 'tb-visit',
    label: 'Repeated the exact date, time, and department room for the upcoming follow-up visit',
  },
];

interface TrajectoryPoint {
  day: number;
  dayLabel: string;
  baselineRisk: number;
  simulatedRisk: number;
  avoidedPoints: number;
}

function getDefaultLevers(patient: PatientRecord): CareSimulatorLevers {
  if (patient.simulatorLevers) return patient.simulatorLevers;
  return {
    urgentFollowUp: patient.riskTier !== 'Low',
    multilingualVoiceAlerts: patient.reminderConfig.enabled,
    caregiverTeachBack: (patient.teachBackChecks?.length ?? 0) >= 2,
    nurseCheckIn:
      patient.riskTier === 'High'
        ? '48hr_and_weekly'
        : patient.riskTier === 'Moderate'
          ? 'weekly'
          : 'none',
  };
}

function computeRecoveryTrajectory(
  patient: PatientRecord,
  levers: CareSimulatorLevers
): {
  points: TrajectoryPoint[];
  projectedDay30Risk: number;
  riskDropPoints: number;
  relativeReductionPct: number;
} {
  const baselineDay30 = patient.riskScore;
  const severityWeight =
    patient.healthSeverity === 'Critical'
      ? 1.15
      : patient.healthSeverity === 'Needs Monitoring'
        ? 1.0
        : 0.85;

  // Compute clinically grounded relative risk reduction from selected interventions
  let followUpCut = 0;
  if (levers.urgentFollowUp) {
    followUpCut = patient.riskTier === 'High' ? 0.24 : patient.riskTier === 'Moderate' ? 0.19 : 0.14;
  }

  let voiceCut = 0;
  if (levers.multilingualVoiceAlerts) {
    const medComplexityBoost = patient.dailyMedications.length >= 3 ? 0.05 : 0;
    const ageBoost = patient.age >= 65 ? 0.04 : 0;
    voiceCut = 0.12 + medComplexityBoost + ageBoost;
  }

  const teachBackCut = levers.caregiverTeachBack ? 0.12 : 0;
  const nurseCut =
    levers.nurseCheckIn === '48hr_and_weekly'
      ? 0.15
      : levers.nurseCheckIn === 'weekly'
        ? 0.08
        : 0;

  // Multiplicative hazard reduction prevents unrealistic >100% reduction
  const remainingHazardRatio =
    (1 - followUpCut) * (1 - voiceCut) * (1 - teachBackCut) * (1 - nurseCut);

  // Build normalized Day 1..30 hazard curve (front-loaded in Days 2–7 transition window)
  const rawWeights: number[] = [];
  let totalWeight = 0;
  for (let d = 1; d <= 30; d += 1) {
    // Transition vulnerability peaks around Day 3–5 post-discharge and decays toward Day 30
    const peakBoost = Math.exp(-Math.pow((d - 4) / 3.4, 2)) * 1.45 * severityWeight;
    const baselineTail = Math.exp(-d / 18) * 0.65;
    const w = peakBoost + baselineTail;
    rawWeights.push(w);
    totalWeight += w;
  }

  const points: TrajectoryPoint[] = [];
  let cumBaseline = 0;
  let cumSimulated = 0;

  for (let d = 1; d <= 30; d += 1) {
    const stepShare = rawWeights[d - 1] / totalWeight;
    const baseStep = baselineDay30 * stepShare;
    // Early interventions dampen the Day 2–10 spike strongly
    const earlyWindowFactor = d <= 10 && levers.urgentFollowUp ? 0.92 : 1;
    const simStep = baseStep * remainingHazardRatio * earlyWindowFactor;

    cumBaseline += baseStep;
    cumSimulated += simStep;

    const bVal = Number(Math.min(96, cumBaseline).toFixed(1));
    const sVal = Number(Math.max(4, Math.min(bVal, cumSimulated)).toFixed(1));

    points.push({
      day: d,
      dayLabel: `D${d}`,
      baselineRisk: bVal,
      simulatedRisk: sVal,
      avoidedPoints: Number((bVal - sVal).toFixed(1)),
    });
  }

  const projectedDay30Risk = Math.round(points[29]?.simulatedRisk ?? baselineDay30);
  const riskDropPoints = Math.max(0, baselineDay30 - projectedDay30Risk);
  const relativeReductionPct =
    baselineDay30 > 0 ? Math.round((riskDropPoints / baselineDay30) * 100) : 0;

  return {
    points,
    projectedDay30Risk,
    riskDropPoints,
    relativeReductionPct,
  };
}

function getMilestoneForDay(
  day: number,
  patient: PatientRecord,
  levers: CareSimulatorLevers
): { phase: string; title: string; detail: string } {
  if (day <= 2) {
    return {
      phase: 'Hospital-to-Home Transition',
      title: levers.urgentFollowUp
        ? `48-Hour ${patient.department} Clinic Priority Check`
        : 'Immediate Home Transition Window',
      detail: levers.urgentFollowUp
        ? `Early visit with ${patient.appointment.doctorName} catches symptom flare-ups and verifies prescription pickup.`
        : 'Unprotected discharge transition: patients often miss first-week dose adjustments without an early visit.',
    };
  }
  if (day <= 6) {
    return {
      phase: 'Peak Vulnerability Window (Days 3–6)',
      title: levers.multilingualVoiceAlerts
        ? `Daily ${patient.preferredLanguage} Tablet & Meal Voice Reminders Active`
        : 'High Medication Confusion Risk',
      detail: levers.multilingualVoiceAlerts
        ? `${patient.dailyMedications.length} daily medicines tracked via Morning/Night voice calls so doses are not skipped.`
        : 'Without daily spoken reminders, complex schedules frequently cause missed or doubled tablets.',
    };
  }
  if (day <= 14) {
    return {
      phase: 'Early Stabilization (Days 7–14)',
      title:
        levers.nurseCheckIn !== 'none'
          ? 'Care Coordinator Symptom & BP Check-In'
          : 'Routine Home Monitoring',
      detail:
        levers.caregiverTeachBack
          ? 'Family caregiver watch-list and teach-back habits reinforce early detection of swelling, fever, or sugar swings.'
          : 'Enable caregiver teach-back verification to lock in warning-sign awareness during Week 2.',
    };
  }
  if (day <= 21) {
    return {
      phase: 'Consolidation Phase (Days 15–21)',
      title: 'Refill Continuity & Vitals Trend Review',
      detail:
        'Mid-month check ensures medicine supplies do not run out and blood pressure or recovery markers stay steady.',
    };
  }
  return {
    phase: '30-Day Graduation Window (Days 22–30)',
    title: 'Sustained Home Recovery Milestone',
    detail:
      'Completing the full 30-day schedule safely avoids an unplanned hospital return and transitions care to routine outpatient follow-up.',
  };
}

function base64ToAudioUrl(base64Data: string, mimeType: string): string {
  const binaryString = window.atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export default function CareSimulatorView({
  patient,
  authToken,
  onSessionExpired,
  onUpdatePatient,
}: CareSimulatorViewProps) {
  const [levers, setLevers] = useState<CareSimulatorLevers>(() => getDefaultLevers(patient));
  const [teachBackIds, setTeachBackIds] = useState<string[]>(
    () => patient.teachBackChecks ?? []
  );
  const [selectedDay, setSelectedDay] = useState<number>(5);
  const [planSavedNotice, setPlanSavedNotice] = useState<string | null>(null);

  // Symptom Traffic-Light Guide State
  const [guideLanguage, setGuideLanguage] = useState<SupportedLanguage>(
    patient.symptomTrafficLight?.language || patient.preferredLanguage
  );
  const [generatingGuide, setGeneratingGuide] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);

  // Audio playback state for Traffic-Light Guide
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioCacheRef = useRef<Record<string, { audioBase64: string; mimeType: string }>>({});

  useEffect(() => {
    setLevers(getDefaultLevers(patient));
    setTeachBackIds(patient.teachBackChecks ?? []);
  }, [patient.id]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  const simulation = useMemo(
    () => computeRecoveryTrajectory(patient, levers),
    [patient, levers]
  );

  const selectedDayPoint = simulation.points[selectedDay - 1] ?? simulation.points[0];
  const dayMilestone = useMemo(
    () => getMilestoneForDay(selectedDay, patient, levers),
    [selectedDay, patient, levers]
  );

  function stopGuideAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setSpeaking(false);
  }

  function toggleTeachBack(id: string) {
    setTeachBackIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      // Automatically sync caregiverTeachBack lever when 2+ items verified
      setLevers((cur) => ({
        ...cur,
        caregiverTeachBack: next.length >= 2,
      }));
      return next;
    });
    setPlanSavedNotice(null);
  }

  function handleSaveSimulatedPlan() {
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const updatedInterventions = [...patient.interventions];
    const ensureIntervention = (title: string, timeframe: string, enabled: boolean) => {
      const existingIdx = updatedInterventions.findIndex((i) => i.title === title);
      if (existingIdx >= 0) {
        updatedInterventions[existingIdx] = {
          ...updatedInterventions[existingIdx],
          approved: enabled,
        };
      } else if (enabled) {
        updatedInterventions.push({
          id: `int-sim-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          title,
          timeframe,
          approved: true,
        });
      }
    };

    ensureIntervention(
      `Caregiver Teach-Back Verified (${teachBackIds.length}/3 steps)`,
      'Before Discharge',
      levers.caregiverTeachBack
    );
    ensureIntervention(
      levers.nurseCheckIn === '48hr_and_weekly'
        ? '48-Hour & Weekly Nurse Check-In Calls'
        : 'Weekly Care Coordinator Check-In Call',
      levers.nurseCheckIn === '48hr_and_weekly' ? '48 hrs + Weekly' : 'Weekly',
      levers.nurseCheckIn !== 'none'
    );

    onUpdatePatient({
      ...patient,
      simulatorLevers: levers,
      teachBackChecks: teachBackIds,
      interventions: updatedInterventions,
      reminderConfig: {
        ...patient.reminderConfig,
        enabled: levers.multilingualVoiceAlerts,
      },
    });

    setPlanSavedNotice(
      `Care bundle saved at ${timestamp} — projected 30-day return risk lowered from ${patient.riskScore}% to ${simulation.projectedDay30Risk}%.`
    );
  }

  async function handleGenerateSymptomGuide() {
    stopGuideAudio();
    setGeneratingGuide(true);
    setGuideError(null);
    try {
      const response = await fetch('/api/ai/symptom-traffic-light', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          patient,
          language: guideLanguage,
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{
        symptomTrafficLight?: SymptomTrafficLightGuide;
      }>(response);
      if (!parsed.ok || !parsed.data?.symptomTrafficLight) {
        throw new Error(
          parsed.errorMessage || 'Unable to generate symptom traffic-light guide.'
        );
      }

      onUpdatePatient({
        ...patient,
        symptomTrafficLight: parsed.data.symptomTrafficLight,
      });
    } catch (err) {
      setGuideError(
        err instanceof Error ? err.message : 'Unable to generate symptom guide.'
      );
    } finally {
      setGeneratingGuide(false);
    }
  }

  async function handlePlayGuideVoice() {
    if (speaking) {
      stopGuideAudio();
      return;
    }
    if (voiceLoading) return;

    const guide = patient.symptomTrafficLight;
    if (!guide || guide.language !== guideLanguage || !guide.voiceReadoutScript) {
      setGuideError(
        `Click Generate ${guideLanguage} Card first so the voice readout matches ${guideLanguage}.`
      );
      return;
    }

    setGuideError(null);
    const cacheKey = `${guide.language}|${guide.voiceReadoutScript}`;

    const playEntry = async (audioBase64: string, mimeType: string) => {
      stopGuideAudio();
      const url = base64ToAudioUrl(audioBase64, mimeType);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => stopGuideAudio();
      audio.onerror = () => {
        stopGuideAudio();
        setGuideError('Unable to play voice audio in this browser.');
      };
      setSpeaking(true);
      await audio.play();
    };

    const cached = audioCacheRef.current[cacheKey];
    if (cached) {
      try {
        await playEntry(cached.audioBase64, cached.mimeType);
      } catch (err) {
        stopGuideAudio();
        setGuideError(err instanceof Error ? err.message : 'Unable to play voice audio.');
      }
      return;
    }

    setVoiceLoading(true);
    try {
      const response = await fetch('/api/ai/speak', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          type: 'custom',
          patientName: patient.name,
          language: guide.language,
          customText: guide.voiceReadoutScript,
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const parsed = await parseApiResponse<{
        audioBase64?: string;
        mimeType?: string;
      }>(response);
      if (!parsed.ok || !parsed.data?.audioBase64) {
        throw new Error(
          parsed.errorMessage || `Unable to generate ${guide.language} voice audio.`
        );
      }

      const mimeType = parsed.data.mimeType || 'audio/wav';
      audioCacheRef.current[cacheKey] = {
        audioBase64: parsed.data.audioBase64,
        mimeType,
      };
      await playEntry(parsed.data.audioBase64, mimeType);
    } catch (err) {
      stopGuideAudio();
      setGuideError(
        err instanceof Error ? err.message : `Unable to play ${guide.language} voice.`
      );
    } finally {
      setVoiceLoading(false);
    }
  }

  function handleCopyTrafficLightCard() {
    const guide = patient.symptomTrafficLight;
    if (!guide) return;
    const text = [
      `HexaCare Home Action Card — ${patient.name} (${guide.language})`,
      guide.dailyHomeGoal,
      '',
      'GREEN — Normal Recovery (Continue Plan):',
      ...guide.greenSigns.map((s) => `• ${s}`),
      '',
      'AMBER — Call Care Team Today:',
      ...guide.amberSigns.map((s) => `• ${s}`),
      '',
      'RED — Return to Hospital Immediately:',
      ...guide.redSigns.map((s) => `• ${s}`),
    ].join('\n');
    navigator.clipboard.writeText(text);
    setCopiedCard(true);
    setTimeout(() => setCopiedCard(false), 2000);
  }

  const activeGuide =
    patient.symptomTrafficLight && patient.symptomTrafficLight.language === guideLanguage
      ? patient.symptomTrafficLight
      : null;

  return (
    <div className="space-y-6">
      {/* SECTION 1: 30-DAY RECOVERY TRAJECTORY & WHAT-IF SIMULATOR */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              30-Day Recovery & Intervention Simulator
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Simulate how follow-up timing, spoken medicine reminders, and caregiver teach-back flatten {patient.name}&apos;s post-discharge return risk
            </p>
          </div>

          <button
            type="button"
            onClick={handleSaveSimulatedPlan}
            className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Apply Plan to Patient Record</span>
          </button>
        </div>

        {planSavedNotice && (
          <div className="mx-6 mt-4 px-4 py-3 bg-teal-50 border border-teal-200 rounded-md text-xs font-medium text-teal-900 flex items-center justify-between gap-3">
            <span>{planSavedNotice}</span>
            <button
              type="button"
              onClick={() => setPlanSavedNotice(null)}
              className="text-teal-700 hover:text-teal-900 cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 3-Metric Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-[#F8FAFC]">
          <div className="px-6 py-4">
            <div className="text-xs font-medium text-slate-500">Unassisted 30-Day Risk</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-red-700">
              {patient.riskScore}%
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-xs font-medium text-slate-500">Projected Risk With Plan</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-teal-800">
              {simulation.projectedDay30Risk}%
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-xs font-medium text-slate-500">Projected Risk Reduction</div>
            <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
              −{simulation.riskDropPoints} pts
              <span className="ml-2 text-xs font-sans font-medium text-slate-500">
                ({simulation.relativeReductionPct}% lower)
              </span>
            </div>
          </div>
        </div>

        {/* Main 2-Column Simulator Split */}
        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
          {/* Left: 30-Day Vulnerability Trajectory Chart + Interactive Day Scrubber */}
          <div className="xl:col-span-7 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-700">
                Cumulative Return Risk Trajectory (Day 1 to Day 30)
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 border-t-2 border-dashed border-red-600 inline-block" />
                  <span>Without Support</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-teal-700 inline-block" />
                  <span>With Active Care Plan</span>
                </span>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={simulation.points}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="hexacareRiskGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F766E" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#0F766E" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="dayLabel"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    interval={4}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                    formatter={(value, name) => [
                      `${value}%`,
                      name === 'baselineRisk' ? 'Without Support' : 'With Active Care Plan',
                    ]}
                    labelFormatter={(label) => `Post-Discharge ${String(label).replace('D', 'Day ')}`}
                  />
                  <ReferenceLine
                    x={`D${selectedDay}`}
                    stroke="#0F172A"
                    strokeDasharray="3 3"
                  />
                  <Area
                    type="monotone"
                    dataKey="baselineRisk"
                    stroke="#DC2626"
                    strokeWidth={1.75}
                    strokeDasharray="5 4"
                    fill="transparent"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="simulatedRisk"
                    stroke="#0F766E"
                    strokeWidth={2.25}
                    fill="url(#hexacareRiskGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Interactive Day 1-30 Scrubber */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={`day-scrubber-${patient.id}`}
                  className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5 text-teal-700" />
                  <span>Inspect Recovery Day {selectedDay} of 30</span>
                </label>

                <div className="flex items-center gap-1.5">
                  {[2, 5, 14, 30].map((jumpDay) => (
                    <button
                      key={jumpDay}
                      type="button"
                      onClick={() => setSelectedDay(jumpDay)}
                      className={`px-2.5 py-1 text-[11px] font-mono font-medium rounded transition-colors cursor-pointer ${
                        selectedDay === jumpDay
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      Day {jumpDay}
                    </button>
                  ))}
                </div>
              </div>

              <input
                id={`day-scrubber-${patient.id}`}
                type="range"
                min={1}
                max={30}
                value={selectedDay}
                onChange={(e) => setSelectedDay(Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />

              <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-md space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-teal-800">{dayMilestone.phase}</span>
                  <span className="text-xs font-mono tabular-nums text-slate-700">
                    Unassisted {selectedDayPoint.baselineRisk}% · With Plan{' '}
                    <strong className="text-teal-800">{selectedDayPoint.simulatedRisk}%</strong>
                  </span>
                </div>
                <div className="text-sm font-semibold text-slate-950">{dayMilestone.title}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{dayMilestone.detail}</p>
              </div>
            </div>
          </div>

          {/* Right: Interactive Care Levers + Caregiver Teach-Back */}
          <div className="xl:col-span-5 p-6 space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-900">
                Care Bundle Levers (Toggle to Simulate Impact)
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-50 transition-colors">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Priority {patient.department} Follow-Up Visit
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Books clinic check-up within the critical early transition window
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={levers.urgentFollowUp}
                    onChange={(e) => {
                      setLevers((prev) => ({ ...prev, urgentFollowUp: e.target.checked }));
                      setPlanSavedNotice(null);
                    }}
                    className="mt-0.5 h-4 w-4 accent-teal-700 cursor-pointer shrink-0"
                  />
                </label>

                <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-50 transition-colors">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Daily Spoken & Picture Tablet Alerts ({patient.preferredLanguage})
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Morning, afternoon, and night reminders for {patient.dailyMedications.length} medicines
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={levers.multilingualVoiceAlerts}
                    onChange={(e) => {
                      setLevers((prev) => ({
                        ...prev,
                        multilingualVoiceAlerts: e.target.checked,
                      }));
                      setPlanSavedNotice(null);
                    }}
                    className="mt-0.5 h-4 w-4 accent-teal-700 cursor-pointer shrink-0"
                  />
                </label>

                <div className="p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-slate-900">
                    Nurse / Care Coordinator Check-In Cadence
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        { id: 'none', label: 'None' },
                        { id: 'weekly', label: 'Weekly' },
                        { id: '48hr_and_weekly', label: '48h + Weekly' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setLevers((prev) => ({ ...prev, nurseCheckIn: opt.id }));
                          setPlanSavedNotice(null);
                        }}
                        className={`py-1.5 px-2 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                          levers.nurseCheckIn === opt.id
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Bedside Caregiver Teach-Back Check */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900">
                  Bedside Caregiver Teach-Back Check
                </div>
                <span className="text-xs font-mono tabular-nums text-teal-800">
                  {teachBackIds.length}/{TEACH_BACK_PROMPTS.length} Verified
                </span>
              </div>

              <div className="space-y-2">
                {TEACH_BACK_PROMPTS.map((item) => {
                  const checked = teachBackIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`p-3 border rounded-md flex items-start gap-2.5 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-teal-50/50 border-teal-300 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTeachBack(item.id)}
                        className="mt-0.5 accent-teal-700 cursor-pointer shrink-0"
                      />
                      <span className="leading-relaxed">{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: PERSONALIZED MULTILINGUAL SYMPTOM TRAFFIC-LIGHT CARD */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              Patient Symptom Traffic-Light Action Card
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Condition-specific Green / Amber / Red home guide for {patient.primaryDiagnosis} in {guideLanguage}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Traffic-light card language"
              value={guideLanguage}
              onChange={(e) => {
                stopGuideAudio();
                setGuideLanguage(e.target.value as SupportedLanguage);
                setGuideError(null);
              }}
              className="h-9 px-3 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={generatingGuide}
              onClick={handleGenerateSymptomGuide}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {generatingGuide ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CalendarCheck className="w-3.5 h-3.5" />
              )}
              <span>
                {activeGuide ? `Regenerate ${guideLanguage} Card` : `Generate ${guideLanguage} Card`}
              </span>
            </button>

            <button
              type="button"
              disabled={voiceLoading || !activeGuide}
              onClick={handlePlayGuideVoice}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {voiceLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Preparing...</span>
                </>
              ) : speaking ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Stop Voice</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Play Voice ({guideLanguage})</span>
                </>
              )}
            </button>

            {activeGuide && (
              <button
                type="button"
                onClick={handleCopyTrafficLightCard}
                className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedCard ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Card</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {guideError && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{guideError}</span>
          </div>
        )}

        {generatingGuide ? (
          <div className="py-12 px-6 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-teal-700" />
            <span>
              Creating {patient.primaryDiagnosis} home symptom guide in {guideLanguage}...
            </span>
          </div>
        ) : activeGuide ? (
          <div>
            <div className="px-6 py-3.5 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800">{activeGuide.dailyHomeGoal}</span>
              <span className="font-mono text-[11px] text-slate-500">
                {activeGuide.language} · Generated {activeGuide.generatedAt}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {/* GREEN ZONE */}
              <div className="p-6 space-y-3">
                <div className="flex items-center gap-2 text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <h3 className="text-sm font-semibold">Green · Safe Recovery</h3>
                </div>
                <p className="text-[11px] text-slate-500">
                  Keep taking your daily tablets on time
                </p>
                <ul className="space-y-2 text-xs text-slate-700 leading-relaxed pt-1">
                  {activeGuide.greenSigns.map((sign, i) => (
                    <li key={i}>• {sign}</li>
                  ))}
                </ul>
              </div>

              {/* AMBER ZONE */}
              <div className="p-6 space-y-3">
                <div className="flex items-center gap-2 text-amber-800">
                  <PhoneCall className="w-4 h-4 shrink-0" />
                  <h3 className="text-sm font-semibold">Amber · Call Clinic Today</h3>
                </div>
                <p className="text-[11px] text-slate-500">
                  Call HexaCare team for early doctor advice
                </p>
                <ul className="space-y-2 text-xs text-slate-700 leading-relaxed pt-1">
                  {activeGuide.amberSigns.map((sign, i) => (
                    <li key={i}>• {sign}</li>
                  ))}
                </ul>
              </div>

              {/* RED ZONE */}
              <div className="p-6 space-y-3">
                <div className="flex items-center gap-2 text-red-700">
                  <AlertOctagon className="w-4 h-4 shrink-0" />
                  <h3 className="text-sm font-semibold">Red · Go to Hospital Now</h3>
                </div>
                <p className="text-[11px] text-slate-500">
                  Seek immediate emergency hospital care
                </p>
                <ul className="space-y-2 text-xs text-slate-700 leading-relaxed pt-1">
                  {activeGuide.redSigns.map((sign, i) => (
                    <li key={i}>• {sign}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-12 px-6 text-center space-y-2">
            <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
              Generate a personalized Green / Amber / Red home symptom card for{' '}
              <strong className="text-slate-900">{patient.name}</strong> ({patient.primaryDiagnosis}) so the patient and family know immediately when recovery is normal, when to call, and when to return to the hospital.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
