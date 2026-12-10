import { buildPatientRecord } from '../lib/riskModel.ts';
import type { PatientClinicalInput, PatientRecord } from '../types/clinical.ts';

const seedInputs: Array<{
  input: PatientClinicalInput;
  reviewStatus: PatientRecord['reviewStatus'];
  reviewedBy?: string;
  reviewedAt?: string;
  clinicianNotes: string;
}> = [
  {
    input: {
      mrn: 'PT-4821',
      name: 'Ramesh Venkat Rao',
      age: 74,
      weightKg: 78,
      bloodPressure: '154/94 mmHg',
      phone: '+919848022194',
      preferredLanguage: 'Telugu',
      department: 'Endocrinology',
      primaryDiagnosis: 'High Blood Sugar (Type 2 Diabetes)',
      timeInHospital: 8,
      numberInpatient: 3,
      healthSeverity: 'Critical',
      medications: [
        'Metformin 500mg twice daily after food',
        'Insulin Glargine 24 units nightly',
        'Amlodipine 5mg morning after food',
        'Atorvastatin 20mg night after food',
      ],
      plannedDischargeDate: '2026-11-28',
    },
    reviewStatus: 'Pending Review',
    clinicianNotes: 'Needs Telugu voice reminders for daily tablets and 48-hour clinic follow-up.',
  },
  {
    input: {
      mrn: 'PT-4830',
      name: 'Sunita Devi Sharma',
      age: 68,
      weightKg: 62,
      bloodPressure: '142/88 mmHg',
      phone: '+919811244509',
      preferredLanguage: 'Hindi',
      department: 'Pulmonology',
      primaryDiagnosis: 'Breathing Trouble (COPD Flare)',
      timeInHospital: 6,
      numberInpatient: 2,
      healthSeverity: 'Critical',
      medications: [
        'Tiotropium inhaler morning',
        'Budesonide inhaler morning and night',
        'Metformin 500mg twice daily after food',
      ],
      plannedDischargeDate: '2026-11-28',
    },
    reviewStatus: 'Approved',
    reviewedBy: 'Dr. Rohan Deshmukh',
    reviewedAt: '2026-11-27 09:15',
    clinicianNotes: 'Hindi daily reminders activated for family caregiver.',
  },
  {
    input: {
      mrn: 'PT-4845',
      name: 'Lakshmi Narayanan',
      age: 64,
      weightKg: 69,
      bloodPressure: '146/90 mmHg',
      phone: '+919444077213',
      preferredLanguage: 'Tamil',
      department: 'Cardiology',
      primaryDiagnosis: 'Heart Failure & Swelling',
      timeInHospital: 5,
      numberInpatient: 1,
      healthSeverity: 'Needs Monitoring',
      medications: [
        'Furosemide 40mg morning after food',
        'Aspirin 75mg afternoon after food',
        'Metoprolol 25mg morning and night after food',
      ],
      plannedDischargeDate: '2026-11-28',
    },
    reviewStatus: 'Pending Review',
    clinicianNotes: '',
  },
  {
    input: {
      mrn: 'PT-4862',
      name: 'Ananya Kulkarni',
      age: 49,
      weightKg: 58,
      bloodPressure: '118/76 mmHg',
      phone: '+919845061283',
      preferredLanguage: 'Kannada',
      department: 'Orthopedics',
      primaryDiagnosis: 'Knee Replacement Recovery',
      timeInHospital: 2,
      numberInpatient: 0,
      healthSeverity: 'Stable',
      medications: [
        'Calcium Tablet morning after food',
        'Paracetamol 500mg night after food',
      ],
      plannedDischargeDate: '2026-11-28',
    },
    reviewStatus: 'Approved',
    reviewedBy: 'Dr. Vikram Hegde',
    reviewedAt: '2026-11-27 08:20',
    clinicianNotes: 'Recovering well; routine 14-day check-in booked.',
  },
];

export const INITIAL_PATIENTS: PatientRecord[] = seedInputs
  .map((item) =>
    buildPatientRecord(item.input, {
      id: `pt-${item.input.mrn!.toLowerCase()}`,
      reviewStatus: item.reviewStatus,
      reviewedBy: item.reviewedBy,
      reviewedAt: item.reviewedAt,
      clinicianNotes: item.clinicianNotes,
    })
  )
  .sort((a, b) => b.riskScore - a.riskScore);

export const DEPARTMENT_BENCHMARKS = [
  { department: 'Cardiology', currentRate: 19.4, baselineRate: 24.8, benchmark: 21.1, discharges: 142 },
  { department: 'Endocrinology', currentRate: 17.8, baselineRate: 23.2, benchmark: 19.5, discharges: 98 },
  { department: 'Nephrology', currentRate: 18.6, baselineRate: 22.9, benchmark: 20.4, discharges: 74 },
  { department: 'Pulmonology', currentRate: 16.9, baselineRate: 21.5, benchmark: 19.8, discharges: 116 },
  { department: 'Internal Medicine', currentRate: 14.2, baselineRate: 18.7, benchmark: 16.2, discharges: 228 },
  { department: 'Orthopedics', currentRate: 6.4, baselineRate: 9.1, benchmark: 7.8, discharges: 109 },
];

export const MONTHLY_TREND_DATA = [
  { month: 'Jun', baseline: 21.4, assisted: 21.1 },
  { month: 'Jul', baseline: 21.8, assisted: 19.6 },
  { month: 'Aug', baseline: 20.9, assisted: 18.2 },
  { month: 'Sep', baseline: 21.5, assisted: 17.1 },
  { month: 'Oct', baseline: 22.0, assisted: 16.4 },
  { month: 'Nov', baseline: 21.6, assisted: 15.3 },
];

export const SAMPLE_UCI_CSV = `name,age,weightKg,bloodPressure,phone,preferredLanguage,department,primaryDiagnosis,timeInHospital,numberInpatient,healthSeverity,medications
Mohammed Farooq,76,81,152/92 mmHg,+919820133410,Hindi,Endocrinology,High Blood Sugar (Type 2 Diabetes),7,3,Critical,Metformin 500mg twice daily after food; Insulin Glargine 20 units nightly
Srinivas Reddy,59,74,136/86 mmHg,+919849011820,Telugu,Cardiology,High Blood Pressure Crisis,4,1,Needs Monitoring,Amlodipine 5mg morning after food; Aspirin 75mg afternoon after food`;
