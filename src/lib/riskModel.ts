import { normalizeLegacyIndianPhone } from './phoneValidation.ts';
import type {
  DailyMedicationItem,
  DailyReminderConfig,
  Department,
  DepartmentAppointment,
  HealthLabReport,
  InterventionItem,
  MealTiming,
  MedicationForm,
  MedicationSlot,
  PatientClinicalInput,
  PatientRecord,
  PatientTrackingCheckpoint,
  PrescriptionRecord,
  ReminderMailRecord,
  RiskDriver,
  RiskTier,
} from '../types/clinical.ts';

const BASE_INTERCEPT = -1.75;

const DEPT_DOCTOR_MAP: Record<Department, { doctor: string; room: string }> = {
  Endocrinology: { doctor: 'Dr. Kavitha Subramanian', room: 'Block B · Room 204' },
  Cardiology: { doctor: 'Dr. Marcus Sterling', room: 'Block A · Room 112' },
  Pulmonology: { doctor: 'Dr. Rohan Deshmukh', room: 'Block C · Room 308' },
  Nephrology: { doctor: 'Dr. Elena Rostova', room: 'Block B · Room 219' },
  'Internal Medicine': { doctor: 'Dr. Anjali Rao', room: 'Block A · Room 105' },
  Orthopedics: { doctor: 'Dr. Vikram Hegde', room: 'Block D · Room 114' },
};

const PILL_COLORS = ['#0F766E', '#2563EB', '#D97706', '#7C3AED', '#DC2626', '#059669'];

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function addDays(isoDate: string, days: number): string {
  const base = new Date(isoDate);
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + days);
  return base.toISOString().slice(0, 10);
}

export function buildDailyMedications(input: PatientClinicalInput): DailyMedicationItem[] {
  if (input.dailyMedications && input.dailyMedications.length > 0) {
    return input.dailyMedications;
  }

  const rawList = (input.medications || []).filter((m) => m.trim().length > 0);
  if (rawList.length === 0) return [];

  return rawList.map((med, idx) => {
    const lower = med.toLowerCase();

    let form: MedicationForm = 'Tablet';
    if (lower.includes('insulin') || lower.includes('injection')) form = 'Injection';
    else if (lower.includes('inhaler') || lower.includes('puff')) form = 'Inhaler';
    else if (lower.includes('syrup') || lower.includes('liquid')) form = 'Syrup';

    const slots: MedicationSlot[] = [];
    if (lower.includes('three times') || lower.includes('before meals')) {
      slots.push('Morning', 'Afternoon', 'Evening');
    } else if (lower.includes('twice') || lower.includes('morning and night')) {
      slots.push('Morning', 'Night');
    } else if (lower.includes('night') || lower.includes('bedtime')) {
      slots.push('Night');
    } else if (lower.includes('evening')) {
      slots.push('Evening');
    } else if (lower.includes('afternoon')) {
      slots.push('Afternoon');
    } else {
      slots.push('Morning');
    }

    let mealTiming: MealTiming = 'After Food';
    if (lower.includes('before food') || lower.includes('before meals') || lower.includes('empty stomach')) {
      mealTiming = 'Before Food';
    } else if (lower.includes('inhaler') || lower.includes('bedtime')) {
      mealTiming = 'Anytime';
    }

    let simplePurpose = 'Daily recovery medicine';
    if (lower.includes('insulin') || lower.includes('metformin')) {
      simplePurpose = 'Controls blood sugar';
    } else if (lower.includes('lisinopril') || lower.includes('amlodipine') || lower.includes('losartan') || lower.includes('metoprolol')) {
      simplePurpose = 'Controls blood pressure';
    } else if (lower.includes('furosemide') || lower.includes('torsemide')) {
      simplePurpose = 'Reduces swelling / extra water';
    } else if (lower.includes('aspirin') || lower.includes('apixaban')) {
      simplePurpose = 'Prevents blood clots';
    } else if (lower.includes('inhaler')) {
      simplePurpose = 'Helps easy breathing';
    } else if (lower.includes('amoxicillin') || lower.includes('cephalexin')) {
      simplePurpose = 'Fights infection';
    }

    const namePart = med.split(/\s+\d/)[0]?.trim() || med;
    const doseLabel =
      form === 'Injection'
        ? med.match(/\d+\s*units/i)?.[0] || '1 Injection'
        : form === 'Inhaler'
          ? '1–2 Puffs'
          : '1 Tablet';

    return {
      id: `med-${idx}-${Date.now()}`,
      name: namePart,
      doseLabel,
      unitsPerDose: 1,
      form,
      mealTiming,
      slots,
      pillColor: PILL_COLORS[idx % PILL_COLORS.length],
      simplePurpose,
    };
  });
}

export function buildDefaultAppointment(
  input: PatientClinicalInput,
  riskTier: RiskTier,
  dischargeDate: string
): DepartmentAppointment {
  const offsetDays = riskTier === 'High' ? 2 : riskTier === 'Moderate' ? 7 : 14;
  const urgency: DepartmentAppointment['urgency'] =
    riskTier === 'High'
      ? 'Urgent (Within 48 hrs)'
      : riskTier === 'Moderate'
        ? 'Priority (Within 7 days)'
        : 'Routine (Within 14 days)';

  const deptMeta = DEPT_DOCTOR_MAP[input.department] || DEPT_DOCTOR_MAP['Internal Medicine'];

  return {
    id: `appt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    department: input.department,
    doctorName: deptMeta.doctor,
    date: addDays(dischargeDate, offsetDays),
    timeSlot:
      riskTier === 'High'
        ? '10:00 AM – 10:30 AM'
        : riskTier === 'Moderate'
          ? '11:30 AM – 12:00 PM'
          : '03:00 PM – 03:30 PM',
    clinicRoom: deptMeta.room,
    visitType: 'In-Person Clinic',
    urgency,
    status: 'Recommended',
    sentToPhone: input.phone,
  };
}

export function buildDefaultReminderConfig(
  input: PatientClinicalInput,
  meds: DailyMedicationItem[]
): DailyReminderConfig {
  const morningMeds = meds.filter((m) => m.slots.includes('Morning')).map((m) => m.name);
  const nightMeds = meds
    .filter((m) => m.slots.includes('Evening') || m.slots.includes('Night'))
    .map((m) => m.name);

  const dailySmsPreview = `HexaCare Daily Tablet Reminder for ${input.name}: Morning (8 AM): ${
    morningMeds.length ? morningMeds.join(', ') : 'None'
  }. Evening/Night (8 PM): ${
    nightMeds.length ? nightMeds.join(', ') : 'None'
  }. Take on time after/before food as shown.`;

  return {
    enabled: true,
    phone: input.phone,
    language: input.preferredLanguage,
    channels: {
      sms: true,
      whatsapp: true,
      voiceCall: true,
    },
    dailySmsPreview,
  };
}

export function scorePatientRisk(input: PatientClinicalInput): {
  riskScore: number;
  riskTier: RiskTier;
  drivers: RiskDriver[];
  interventions: InterventionItem[];
  appointment: DepartmentAppointment;
  dailyMedications: DailyMedicationItem[];
  reminderConfig: DailyReminderConfig;
} {
  interface RawFactor {
    feature: string;
    label: string;
    observedValue: string;
    logOdds: number;
    rationale: string;
  }

  const factors: RawFactor[] = [];
  const dailyMedications = buildDailyMedications(input);
  const medCount = dailyMedications.length;

  // 1. Past Hospital Visits
  if (input.numberInpatient > 0) {
    const capped = Math.min(input.numberInpatient, 6);
    factors.push({
      feature: 'number_inpatient',
      label: 'Past Hospital Visits (Last 1 Year)',
      observedValue: `${input.numberInpatient} ${input.numberInpatient === 1 ? 'visit' : 'visits'}`,
      logOdds: capped * 0.62,
      rationale: 'Patients admitted recently are much more likely to need early doctor follow-up.',
    });
  } else {
    factors.push({
      feature: 'number_inpatient',
      label: 'Past Hospital Visits (Last 1 Year)',
      observedValue: '0 visits',
      logOdds: -0.25,
      rationale: 'No recent hospital admissions lowers return risk.',
    });
  }

  // 2. Current Health Severity
  if (input.healthSeverity === 'Critical') {
    factors.push({
      feature: 'health_severity',
      label: 'Current Health Condition',
      observedValue: 'Critical / Uncontrolled',
      logOdds: 1.05,
      rationale: 'Uncontrolled symptoms or lab values need close clinic follow-up within 48 hours.',
    });
  } else if (input.healthSeverity === 'Needs Monitoring') {
    factors.push({
      feature: 'health_severity',
      label: 'Current Health Condition',
      observedValue: 'Needs Monitoring',
      logOdds: 0.42,
      rationale: 'Condition is recovering but needs check-in to prevent setbacks at home.',
    });
  } else {
    factors.push({
      feature: 'health_severity',
      label: 'Current Health Condition',
      observedValue: 'Stable',
      logOdds: -0.35,
      rationale: 'Stable condition supports safe home recovery.',
    });
  }

  // 3. Days Stayed in Hospital
  if (input.timeInHospital >= 5) {
    factors.push({
      feature: 'time_in_hospital',
      label: 'Days Stayed in Hospital',
      observedValue: `${input.timeInHospital} days`,
      logOdds: Math.min(input.timeInHospital - 3, 10) * 0.16,
      rationale: 'A longer stay indicates higher recovery needs once the patient returns home.',
    });
  } else {
    factors.push({
      feature: 'time_in_hospital',
      label: 'Days Stayed in Hospital',
      observedValue: `${input.timeInHospital} ${input.timeInHospital === 1 ? 'day' : 'days'}`,
      logOdds: -0.15,
      rationale: 'Short hospital stay indicates faster baseline recovery.',
    });
  }

  // 4. Age
  if (input.age >= 65) {
    factors.push({
      feature: 'age',
      label: 'Patient Age',
      observedValue: `${input.age} yrs`,
      logOdds: input.age >= 75 ? 0.48 : 0.26,
      rationale: 'Older patients benefit strongly from phone reminders and caregiver support.',
    });
  }

  // 5. Daily Medicines Count
  if (medCount >= 4) {
    factors.push({
      feature: 'daily_medications',
      label: 'Daily Tablets & Medicines',
      observedValue: `${medCount} medicines/day`,
      logOdds: Math.min((medCount - 2) * 0.16, 0.7),
      rationale: 'Taking multiple medicines daily increases the chance of missed or mixed-up doses.',
    });
  }

  // 6. Blood Pressure check (parses systolic/diastolic like "148/92")
  if (input.bloodPressure) {
    const bpMatch = input.bloodPressure.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (bpMatch) {
      const sys = Number(bpMatch[1]);
      const dia = Number(bpMatch[2]);
      if (sys >= 150 || dia >= 95) {
        factors.push({
          feature: 'blood_pressure',
          label: 'High Blood Pressure',
          observedValue: `${sys}/${dia} mmHg`,
          logOdds: 0.45,
          rationale: 'Uncontrolled high blood pressure increases stroke, heart, and kidney return risk.',
        });
      } else if (sys >= 135 || dia >= 88) {
        factors.push({
          feature: 'blood_pressure',
          label: 'Elevated Blood Pressure',
          observedValue: `${sys}/${dia} mmHg`,
          logOdds: 0.2,
          rationale: 'Borderline elevated BP needs monitoring during post-discharge check-ups.',
        });
      } else {
        factors.push({
          feature: 'blood_pressure',
          label: 'Controlled Blood Pressure',
          observedValue: `${sys}/${dia} mmHg`,
          logOdds: -0.2,
          rationale: 'Blood pressure is within a safe target range, lowering cardiovascular return risk.',
        });
      }
    }
  }

  // 7. Post-Medication Recovery Progress
  if (input.medicationResponse === 'Improving on Medication') {
    factors.push({
      feature: 'medication_response',
      label: 'Post-Medication Recovery Progress',
      observedValue: 'Improving on Medication',
      logOdds: -1.45,
      rationale: 'Consistent response to prescribed treatment is actively stabilizing symptoms and stepping down risk.',
    });
  } else if (input.medicationResponse === 'Recovered / Cured') {
    factors.push({
      feature: 'medication_response',
      label: 'Post-Medication Recovery Progress',
      observedValue: 'Recovered / Cured',
      logOdds: -2.25,
      rationale: 'Patient has responded well and recovered after medication, moving care back to routine low-risk monitoring.',
    });
  }

  const totalLogOdds =
    BASE_INTERCEPT + factors.reduce((sum, f) => sum + f.logOdds, 0);
  const probability = sigmoid(totalLogOdds);
  const baseRiskScore = Math.round(Math.min(96, Math.max(8, probability * 100)));
  let riskScore = baseRiskScore;
  let riskTier: RiskTier =
    riskScore >= 60 ? 'High' : riskScore >= 30 ? 'Moderate' : 'Low';

  const localSlope = Math.max(probability * (1 - probability) * 100, 16);
  const drivers: RiskDriver[] = factors
    .map((f): RiskDriver => ({
      feature: f.feature,
      label: f.label,
      observedValue: f.observedValue,
      riskPoints: Number((f.logOdds * localSlope).toFixed(1)),
      direction: f.logOdds >= 0 ? 'increases' : 'decreases',
      clinicalRationale: f.rationale,
    }))
    .sort((a, b) => Math.abs(b.riskPoints) - Math.abs(a.riskPoints));

  if (input.riskOverride && input.riskOverride !== 'Auto') {
    if (input.riskOverride === 'Low' && riskScore >= 30) {
      const targetScore = 22;
      const delta = Number((targetScore - riskScore).toFixed(1));
      riskScore = targetScore;
      riskTier = 'Low';
      drivers.unshift({
        feature: 'clinician_override',
        label: 'Clinician Post-Medication Reassessment',
        observedValue: 'Stepped down to Low Risk',
        riskPoints: delta,
        direction: 'decreases',
        clinicalRationale:
          'Hospital staff adjusted the patient down to Low Risk following treatment completion and clinical recovery.',
      });
    } else if (input.riskOverride === 'Moderate' && (riskScore < 30 || riskScore >= 60)) {
      const targetScore = 44;
      const delta = Number((targetScore - riskScore).toFixed(1));
      riskScore = targetScore;
      riskTier = 'Moderate';
      drivers.unshift({
        feature: 'clinician_override',
        label: 'Clinician Post-Medication Reassessment',
        observedValue: 'Adjusted to Moderate Risk',
        riskPoints: delta,
        direction: delta >= 0 ? 'increases' : 'decreases',
        clinicalRationale:
          'Hospital staff moved the patient to Moderate Risk for balanced post-medication follow-up.',
      });
    } else if (input.riskOverride === 'High' && riskScore < 60) {
      const targetScore = 72;
      const delta = Number((targetScore - riskScore).toFixed(1));
      riskScore = targetScore;
      riskTier = 'High';
      drivers.unshift({
        feature: 'clinician_override',
        label: 'Clinician Post-Medication Reassessment',
        observedValue: 'Escalated to High Risk',
        riskPoints: delta,
        direction: 'increases',
        clinicalRationale:
          'Hospital staff escalated the patient to High Risk for urgent 48-hour follow-up attention.',
      });
    }
  }

  const interventions: InterventionItem[] = [];
  if (riskTier === 'High') {
    interventions.push({
      id: `int-appt-${Date.now()}`,
      title: `Urgent 48-Hour ${input.department} Clinic Check-Up`,
      timeframe: 'Within 48 hours',
      approved: true,
    });
    interventions.push({
      id: `int-voice-${Date.now()}`,
      title: `Daily Voice & Picture Tablet Reminders (${input.preferredLanguage})`,
      timeframe: 'Daily Morning & Night',
      approved: true,
    });
  } else if (riskTier === 'Moderate') {
    interventions.push({
      id: `int-appt-${Date.now()}`,
      title: `7-Day ${input.department} Follow-Up Visit`,
      timeframe: 'Within 7 days',
      approved: true,
    });
    interventions.push({
      id: `int-med-${Date.now()}`,
      title: `Daily Phone Medicine Reminders (${input.preferredLanguage})`,
      timeframe: 'Daily',
      approved: true,
    });
  } else {
    interventions.push({
      id: `int-routine-${Date.now()}`,
      title: `Routine 14-Day ${input.department} Check-In`,
      timeframe: 'Within 14 days',
      approved: true,
    });
  }

  const dischargeDate =
    input.plannedDischargeDate || new Date().toISOString().slice(0, 10);
  const appointment = buildDefaultAppointment(input, riskTier, dischargeDate);
  const reminderConfig = buildDefaultReminderConfig(input, dailyMedications);

  return {
    riskScore,
    riskTier,
    drivers,
    interventions,
    appointment,
    dailyMedications,
    reminderConfig,
  };
}

function buildSeedPrescriptions(
  record: PatientRecord,
  safeMeds: DailyMedicationItem[],
  doctorName: string
): PrescriptionRecord[] {
  const baseDate = record.plannedDischargeDate || new Date().toISOString().slice(0, 10);
  const times = ['09:30 AM', '09:35 AM', '11:15 AM', '04:10 PM'];
  return safeMeds.map((med, idx) => ({
    id: `rx-${record.mrn.toLowerCase()}-${idx + 1}`,
    medicineName: med.name,
    dosage: med.doseLabel,
    form: med.form,
    mealTiming: med.mealTiming,
    slots: med.slots,
    durationDays: '30 days',
    prescribedDate: baseDate,
    prescribedTime: times[idx % times.length],
    prescribedBy: doctorName,
    prescribedByRole: 'Physician / Doctor',
    instructions: `${med.simplePurpose} · Take ${med.mealTiming.toLowerCase()} during ${med.slots.join(' & ')}.`,
  }));
}

function buildSeedLabReports(record: PatientRecord, doctorName: string): HealthLabReport[] {
  const baseDate = record.plannedDischargeDate || new Date().toISOString().slice(0, 10);
  const diagLower = (record.primaryDiagnosis || '').toLowerCase();
  const reports: HealthLabReport[] = [];

  if (diagLower.includes('diabetes') || diagLower.includes('sugar')) {
    reports.push({
      id: `rep-${record.mrn.toLowerCase()}-1`,
      title: 'Diabetes & Blood Glucose Panel',
      category: 'Diabetes & Blood Sugar Panel',
      reportDate: baseDate,
      reportTime: '08:45 AM',
      keyMetrics: 'HbA1c: 8.6% · Fasting Sugar: 184 mg/dL · Post-Meal: 248 mg/dL',
      summaryFindings:
        'Elevated fasting and post-meal glucose levels requiring consistent twice-daily Metformin, evening Insulin Glargine, and low-sugar meal discipline.',
      status: record.healthSeverity === 'Critical' ? 'Critical' : 'Attention Needed',
      uploadedBy: doctorName,
      uploadedByRole: 'Physician / Doctor',
      notes: 'Repeat fasting blood sugar test recommended prior to clinic follow-up.',
    });
  } else if (diagLower.includes('heart') || diagLower.includes('pressure') || diagLower.includes('cardio')) {
    reports.push({
      id: `rep-${record.mrn.toLowerCase()}-1`,
      title: 'Cardiac Function & Blood Pressure Report',
      category: 'Cardiac & Vitals Report',
      reportDate: baseDate,
      reportTime: '10:20 AM',
      keyMetrics: `BP: ${record.bloodPressure || '146/90 mmHg'} · Fluid Balance Monitored`,
      summaryFindings:
        'Post-discharge heart monitoring panel reviewing fluid retention, morning diuretic response, and blood pressure trend.',
      status: record.healthSeverity === 'Critical' ? 'Critical' : 'Attention Needed',
      uploadedBy: doctorName,
      uploadedByRole: 'Physician / Doctor',
      notes: 'Track daily morning weight and ankle swelling before follow-up visit.',
    });
  } else if (diagLower.includes('breath') || diagLower.includes('copd') || diagLower.includes('lung')) {
    reports.push({
      id: `rep-${record.mrn.toLowerCase()}-1`,
      title: 'Pulmonary Oxygen & Spirometry Check',
      category: 'Lab Test Report',
      reportDate: baseDate,
      reportTime: '09:15 AM',
      keyMetrics: `SpO2: 94% on Room Air · BP: ${record.bloodPressure || '142/88 mmHg'}`,
      summaryFindings:
        'Airway inflammation improving on scheduled bronchodilator and steroid inhalers; avoid dust and smoke exposure at home.',
      status: record.healthSeverity === 'Critical' ? 'Critical' : 'Attention Needed',
      uploadedBy: doctorName,
      uploadedByRole: 'Physician / Doctor',
      notes: 'Continue morning and night inhaler spacer technique daily.',
    });
  }

  const hasViralFever =
    diagLower.includes('fever') ||
    diagLower.includes('viral') ||
    diagLower.includes('infection') ||
    diagLower.includes('dengue');
  const hasDiabetes =
    diagLower.includes('diabetes') ||
    diagLower.includes('sugar') ||
    diagLower.includes('glucose');

  reports.push({
    id: `rep-${record.mrn.toLowerCase()}-blood`,
    title: 'Complete Blood Count (CBC) & Blood Chemistry Report',
    category: 'Blood Test Report',
    reportDate: baseDate,
    reportTime: '08:15 AM',
    keyMetrics: hasDiabetes
      ? 'Hemoglobin: 12.8 g/dL · WBC: 7,400 /uL · Platelets: 2.35 L/uL · Fasting Glucose: 184 mg/dL'
      : hasViralFever
        ? 'Hemoglobin: 12.6 g/dL · WBC: 10,800 /uL · Platelets: 1.72 L/uL · CRP: 24 mg/L'
        : 'Hemoglobin: 13.1 g/dL · WBC: 7,200 /uL · Platelets: 2.40 L/uL · Creatinine: 0.9 mg/dL',
    summaryFindings: hasDiabetes
      ? 'Blood count is stable with mild glycemic elevation. Continue prescribed glucose-lowering schedule and hydrate well.'
      : hasViralFever
        ? 'Mild inflammatory markers consistent with resolving viral fever; platelet count remains safe and under routine observation.'
        : 'Routine blood counts and electrolytes are balanced at discharge with no acute anemia or severe infection markers.',
    status: hasDiabetes || hasViralFever ? 'Attention Needed' : 'Normal',
    uploadedBy: doctorName,
    uploadedByRole: 'Physician / Doctor',
    notes: 'Repeat CBC / fasting glucose panel scheduled before next OPD review.',
  });

  reports.push({
    id: `rep-${record.mrn.toLowerCase()}-urine`,
    title: 'Routine Urine Examination & Microscopy Report',
    category: 'Urine Test Report',
    reportDate: baseDate,
    reportTime: '09:00 AM',
    keyMetrics: hasDiabetes
      ? 'Urine Glucose: +1 Trace · Ketones: Negative · Albumin: Negative · Pus Cells: 2–3/HPF'
      : 'Color: Pale Yellow · Protein: Negative · Glucose: Negative · Pus Cells: 1–2/HPF',
    summaryFindings: hasDiabetes
      ? 'Trace urine glucose correlates with recent blood sugar elevation; no ketone bodies or urinary tract infection detected.'
      : 'Clear routine urine microscopy with no signs of active urinary infection or kidney protein leakage.',
    status: hasDiabetes ? 'Attention Needed' : 'Normal',
    uploadedBy: doctorName,
    uploadedByRole: 'Physician / Doctor',
    notes: 'Drink 2–2.5L water daily unless advised fluid restriction by your doctor.',
  });

  reports.push({
    id: `rep-${record.mrn.toLowerCase()}-viral`,
    title: hasViralFever
      ? 'Viral Fever & Temperature Monitoring Panel (Active Observation)'
      : 'Viral Fever & Infection Screening Panel',
    category: 'Viral Fever & Infection Panel',
    reportDate: baseDate,
    reportTime: '11:00 AM',
    keyMetrics: hasViralFever
      ? 'Temp: 100.8°F · NS1/Viral Screen: Positive · CRP: 24 mg/L · Hydration: Oral'
      : 'Temp: 98.4°F (Afebrile) · Viral Fever Screen: Negative · CRP: 3.1 mg/L',
    summaryFindings: hasViralFever
      ? 'Active viral fever recovery protocol in progress. Monitor temperature every 6 hours, maintain fluids, and take fever tablets after food.'
      : 'No active viral fever detected at discharge. Report immediately if body temperature exceeds 100.4°F at home.',
    status: hasViralFever ? 'Attention Needed' : 'Normal',
    uploadedBy: doctorName,
    uploadedByRole: 'Physician / Doctor',
    notes: hasViralFever
      ? 'Return immediately if fever persists beyond 72 hours or chills worsen.'
      : 'Continue routine hygiene and temperature check if feeling chills.',
  });

  reports.push({
    id: `rep-${record.mrn.toLowerCase()}-2`,
    title: `${record.department} Discharge Healthcare Summary`,
    category: 'Healthcare Condition Report',
    reportDate: baseDate,
    reportTime: '02:30 PM',
    keyMetrics: `Stay: ${record.timeInHospital} days · BP: ${record.bloodPressure || 'Recorded'} · Weight: ${record.weightKg ?? 'Recorded'} kg`,
    summaryFindings: `Primary diagnosis: ${record.primaryDiagnosis}. Current status: ${record.healthSeverity}. ${record.clinicianNotes || 'Structured post-discharge follow-up plan activated.'}`,
    status:
      record.healthSeverity === 'Critical'
        ? 'Critical'
        : record.healthSeverity === 'Needs Monitoring'
          ? 'Attention Needed'
          : 'Normal',
    uploadedBy: doctorName,
    uploadedByRole: 'Discharge Nurse',
  });

  return reports;
}

function buildSeedTrackingCheckpoints(
  record: PatientRecord,
  doctorName: string
): PatientTrackingCheckpoint[] {
  const baseDate = record.plannedDischargeDate || new Date().toISOString().slice(0, 10);
  const firstVisitDate = record.appointment?.date || addDays(baseDate, 7);
  const secondVisitDate = addDays(firstVisitDate, 14);
  const improved =
    record.medicationResponse === 'Improving on Medication' ||
    record.medicationResponse === 'Recovered / Cured';

  return [
    {
      id: `trk-${record.mrn.toLowerCase()}-1`,
      stage: 'Discharge Baseline',
      date: baseDate,
      clinicianName: doctorName,
      bloodPressure: record.bloodPressure || '132/84 mmHg',
      keyMetric: `${record.healthSeverity} · Risk ${record.riskScore}%`,
      conditionSummary: `Discharged with ${record.primaryDiagnosis}. Started ${record.dailyMedications?.length || record.medications.length || 0} prescribed medicines and home monitoring plan.`,
      status: 'Completed',
    },
    {
      id: `trk-${record.mrn.toLowerCase()}-2`,
      stage: 'After 1st Doctor Appointment',
      date: firstVisitDate,
      clinicianName: doctorName,
      bloodPressure: improved ? '126/80 mmHg' : record.bloodPressure || '130/84 mmHg',
      keyMetric: improved ? 'Symptoms Stabilizing' : 'Scheduled 1st Doctor Check',
      conditionSummary: improved
        ? 'First doctor follow-up completed: patient responding smoothly to medication with better symptom stability.'
        : 'Upcoming first post-discharge doctor consultation to review Blood/Urine lab trends and medication tolerance.',
      status: improved ? 'Completed' : 'Scheduled',
    },
    {
      id: `trk-${record.mrn.toLowerCase()}-3`,
      stage: 'After 2nd Doctor Appointment',
      date: secondVisitDate,
      clinicianName: doctorName,
      bloodPressure: record.medicationResponse === 'Recovered / Cured' ? '120/78 mmHg' : 'Target <130/80 mmHg',
      keyMetric:
        record.medicationResponse === 'Recovered / Cured'
          ? 'Recovery Target Met'
          : 'Planned Step-Down Check',
      conditionSummary:
        record.medicationResponse === 'Recovered / Cured'
          ? 'Second doctor visit confirmed sustained recovery and dose maintenance.'
          : 'Second milestone check to confirm long-term recovery, adjust dosage if improved, and step down risk level.',
      status: record.medicationResponse === 'Recovered / Cured' ? 'Completed' : 'Scheduled',
    },
    {
      id: `trk-${record.mrn.toLowerCase()}-4`,
      stage: 'General Recovery Check',
      date: addDays(baseDate, 30),
      clinicianName: doctorName,
      bloodPressure: record.bloodPressure || 'Routine Vitals',
      keyMetric: `Status: ${record.medicationResponse || 'Baseline'}`,
      conditionSummary: `Overall general health condition for ${record.primaryDiagnosis}: ${record.healthSeverity}. Daily adherence and hydration on track.`,
      status:
        record.healthSeverity === 'Critical'
          ? 'Needs Attention'
          : improved
            ? 'Completed'
            : 'Scheduled',
    },
  ];
}

function buildSeedReminderMails(
  record: PatientRecord,
  reminderConfig: DailyReminderConfig,
  doctorName: string
): ReminderMailRecord[] {
  const baseDate = record.plannedDischargeDate || new Date().toISOString().slice(0, 10);
  return [
    {
      id: `mail-${record.mrn.toLowerCase()}-1`,
      recipientEmail: record.email,
      recipientPhone: record.phone,
      subject: `Daily Tablet & Recovery Reminder — ${record.primaryDiagnosis}`,
      messageBody:
        reminderConfig.dailySmsPreview ||
        `Hello ${record.name}, please take your prescribed daily medicines on time and contact ${record.department} if you notice any warning symptoms.`,
      scheduleLabel: 'Daily at 08:00 AM',
      sentDate: baseDate,
      sentTime: '08:00 AM',
      sentBy: doctorName,
      language: record.preferredLanguage,
      status: 'Scheduled Daily',
    },
  ];
}

export function hydratePatientRecord(record: PatientRecord): PatientRecord {
  const safePhone = normalizeLegacyIndianPhone(record.phone || '');
  const safeSeverity = record.healthSeverity ?? (record.riskScore >= 60 ? 'Critical' : record.riskScore >= 30 ? 'Needs Monitoring' : 'Stable');
  const safeMeds = record.dailyMedications ?? buildDailyMedications({
    ...record,
    phone: safePhone,
    healthSeverity: safeSeverity,
  });
  const baseAppointment =
    record.appointment ??
    buildDefaultAppointment(
      { ...record, phone: safePhone, healthSeverity: safeSeverity },
      record.riskTier,
      record.plannedDischargeDate || new Date().toISOString().slice(0, 10)
    );
  const baseReminder =
    record.reminderConfig ??
    buildDefaultReminderConfig({ ...record, phone: safePhone, healthSeverity: safeSeverity }, safeMeds);

  const safePrescriptions =
    record.prescriptionRecords && record.prescriptionRecords.length > 0
      ? record.prescriptionRecords
      : safeMeds.length > 0
        ? buildSeedPrescriptions(record, safeMeds, baseAppointment.doctorName)
        : [];
  const safeLabReports =
    record.labReports && record.labReports.length > 0
      ? record.labReports
      : buildSeedLabReports(record, baseAppointment.doctorName);
  const safeReminderMails =
    record.reminderMails && record.reminderMails.length > 0
      ? record.reminderMails
      : buildSeedReminderMails(record, baseReminder, baseAppointment.doctorName);
  const safeTracking =
    record.trackingCheckpoints && record.trackingCheckpoints.length > 0
      ? record.trackingCheckpoints
      : buildSeedTrackingCheckpoints(record, baseAppointment.doctorName);

  return {
    ...record,
    phone: safePhone,
    healthSeverity: safeSeverity,
    dailyMedications: safeMeds,
    prescriptionRecords: safePrescriptions,
    labReports: safeLabReports,
    reminderMails: safeReminderMails,
    trackingCheckpoints: safeTracking,
    selectedHospitalId: record.selectedHospitalId || 'hosp-main-jh',
    enrolledPolicies: record.enrolledPolicies ?? [],
    insuranceClaims: record.insuranceClaims ?? [],
    appointment: {
      ...baseAppointment,
      sentToPhone: baseAppointment.sentToPhone
        ? normalizeLegacyIndianPhone(baseAppointment.sentToPhone)
        : safePhone,
    },
    reminderConfig: {
      ...baseReminder,
      phone: baseReminder.phone
        ? normalizeLegacyIndianPhone(baseReminder.phone)
        : safePhone,
    },
  };
}

export function buildPatientRecord(
  input: PatientClinicalInput,
  overrides?: Partial<
    Pick<
      PatientRecord,
      'id' | 'reviewStatus' | 'reviewedBy' | 'reviewedAt' | 'clinicianNotes'
    >
  >
): PatientRecord {
  const scored = scorePatientRisk(input);
  const mrn =
    input.mrn?.trim() || `PT-${Math.floor(1000 + Math.random() * 8999)}`;
  const dischargeDate =
    input.plannedDischargeDate || new Date().toISOString().slice(0, 10);

  return hydratePatientRecord({
    id: overrides?.id ?? `pt-${mrn.toLowerCase()}-${Date.now()}`,
    mrn,
    name: input.name,
    age: input.age,
    weightKg: input.weightKg,
    bloodPressure: input.bloodPressure,
    phone: input.phone,
    preferredLanguage: input.preferredLanguage,
    department: input.department,
    primaryDiagnosis: input.primaryDiagnosis,
    timeInHospital: input.timeInHospital,
    numberInpatient: input.numberInpatient,
    healthSeverity: input.healthSeverity,
    medications: input.medications,
    plannedDischargeDate: dischargeDate,
    medicationResponse: input.medicationResponse ?? 'Baseline',
    riskOverride: input.riskOverride ?? 'Auto',
    ...scored,
    reviewStatus: overrides?.reviewStatus ?? 'Pending Review',
    reviewedBy: overrides?.reviewedBy,
    reviewedAt: overrides?.reviewedAt,
    clinicianNotes: overrides?.clinicianNotes ?? '',
  });
}

export function updatePatientFromEdit(
  existing: PatientRecord,
  input: PatientClinicalInput,
  options: { clinicianNotes: string; editedBy: string }
): PatientRecord {
  const medsChanged =
    input.medications.length !== existing.medications.length ||
    input.medications.some((m, i) => m.trim() !== (existing.medications[i] || '').trim());

  const scored = scorePatientRisk({
    ...input,
    dailyMedications: medsChanged ? undefined : existing.dailyMedications,
  });

  const deptChanged = input.department !== existing.department;
  const preservedAppt: DepartmentAppointment =
    existing.appointment.status === 'Booked & Sent'
      ? {
          ...existing.appointment,
          department: input.department,
          doctorName: deptChanged
            ? scored.appointment.doctorName
            : existing.appointment.doctorName,
          clinicRoom: deptChanged
            ? scored.appointment.clinicRoom
            : existing.appointment.clinicRoom,
          urgency: scored.appointment.urgency,
          sentToPhone: input.phone,
        }
      : {
          ...scored.appointment,
          id: existing.appointment.id,
        };

  const editedAt = new Date().toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return {
    ...existing,
    name: input.name.trim(),
    age: input.age,
    weightKg: input.weightKg,
    bloodPressure: input.bloodPressure,
    phone: input.phone,
    preferredLanguage: input.preferredLanguage,
    department: input.department,
    primaryDiagnosis: input.primaryDiagnosis.trim(),
    timeInHospital: input.timeInHospital,
    numberInpatient: input.numberInpatient,
    healthSeverity: input.healthSeverity,
    medications: input.medications,
    plannedDischargeDate: input.plannedDischargeDate || existing.plannedDischargeDate,
    medicationResponse: input.medicationResponse ?? 'Baseline',
    riskOverride: input.riskOverride ?? 'Auto',
    riskScore: scored.riskScore,
    riskTier: scored.riskTier,
    drivers: scored.drivers,
    interventions: scored.interventions,
    dailyMedications: medsChanged ? scored.dailyMedications : existing.dailyMedications,
    appointment: preservedAppt,
    reminderConfig: {
      ...existing.reminderConfig,
      phone: input.phone,
      language: input.preferredLanguage,
      dailySmsPreview: scored.reminderConfig.dailySmsPreview,
    },
    clinicianNotes: options.clinicianNotes.trim(),
    lastEditedAt: editedAt,
    lastEditedBy: options.editedBy,
  };
}
