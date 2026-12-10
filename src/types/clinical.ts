export type Department =
  | 'Internal Medicine'
  | 'Cardiology'
  | 'Endocrinology'
  | 'Pulmonology'
  | 'Nephrology'
  | 'Orthopedics';

export type HealthSeverity = 'Stable' | 'Needs Monitoring' | 'Critical';
export type RiskTier = 'High' | 'Moderate' | 'Low';
export type MedicationResponse = 'Baseline' | 'Improving on Medication' | 'Recovered / Cured';
export type RiskOverrideMode = 'Auto' | RiskTier;
export type ReviewStatus = 'Pending Review' | 'Approved' | 'Rejected' | 'Flagged';
export type FollowUpStatus = 'Scheduled' | 'Completed' | 'Missed';

export type FollowUpTaskCategory =
  | 'Booking Appointment'
  | 'Follow-Up Call'
  | 'Medication Reminder'
  | 'Lab Test & Vitals Check'
  | 'Home Nurse Visit'
  | 'Diet & Lifestyle Counseling'
  | 'Caregiver Teach-Back'
  | 'Other Care Task';

export type FollowUpTaskStatus = 'Pending' | 'Scheduled' | 'Completed';

export interface PatientFollowUpTask {
  id: string;
  category: FollowUpTaskCategory;
  title: string;
  dueDate: string;
  timeLabel?: string;
  assignedTo: string;
  status: FollowUpTaskStatus;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export type SupportedLanguage =
  | 'English'
  | 'Hindi'
  | 'Telugu'
  | 'Tamil'
  | 'Kannada'
  | 'Spanish';

export type MedicationSlot = 'Morning' | 'Afternoon' | 'Evening' | 'Night';
export type MedicationForm = 'Tablet' | 'Injection' | 'Inhaler' | 'Syrup';
export type MealTiming = 'Before Food' | 'After Food' | 'Anytime';

export interface DailyMedicationItem {
  id: string;
  name: string;
  doseLabel: string;
  unitsPerDose: number;
  form: MedicationForm;
  mealTiming: MealTiming;
  slots: MedicationSlot[];
  pillColor: string;
  simplePurpose: string;
}

export interface DepartmentAppointment {
  id: string;
  department: Department;
  doctorName: string;
  date: string;
  timeSlot: string;
  clinicRoom: string;
  visitType: 'In-Person Clinic' | 'Telehealth Video' | 'Home Nurse Visit';
  urgency: 'Urgent (Within 48 hrs)' | 'Priority (Within 7 days)' | 'Routine (Within 14 days)';
  status: 'Recommended' | 'Booked & Sent';
  bookedAt?: string;
  sentToPhone?: string;
  smsMessage?: string;
  voiceScript?: string;
}

export interface DailyReminderConfig {
  enabled: boolean;
  phone: string;
  language: SupportedLanguage;
  channels: {
    sms: boolean;
    whatsapp: boolean;
    voiceCall: boolean;
  };
  lastDispatchedAt?: string;
  dailySmsPreview?: string;
  dailyVoiceScript?: string;
}

export interface PatientClinicalInput {
  mrn?: string;
  name: string;
  age: number;
  weightKg?: number;
  bloodPressure?: string;
  phone: string;
  preferredLanguage: SupportedLanguage;
  department: Department;
  primaryDiagnosis: string;
  timeInHospital: number; // Days stayed in hospital
  numberInpatient: number; // Past hospital visits in last 1 year
  healthSeverity: HealthSeverity;
  medications: string[];
  dailyMedications?: DailyMedicationItem[];
  plannedDischargeDate?: string;
  medicationResponse?: MedicationResponse;
  riskOverride?: RiskOverrideMode;
}

export interface RiskDriver {
  feature: string;
  label: string;
  observedValue: string;
  riskPoints: number;
  direction: 'increases' | 'decreases';
  clinicalRationale: string;
}

export interface InterventionItem {
  id: string;
  title: string;
  timeframe: string;
  approved: boolean;
}

export interface DischargeInstructionOutput {
  language: SupportedLanguage;
  summaryTitle: string;
  plainLanguageOverview: string;
  medicationGuide: string[];
  warningSigns: string[];
  followUpChecklist: string[];
  reminderSms: string;
  generatedAt: string;
}

export interface SymptomTrafficLightGuide {
  language: SupportedLanguage;
  dailyHomeGoal: string;
  greenSigns: string[];
  amberSigns: string[];
  redSigns: string[];
  voiceReadoutScript: string;
  generatedAt: string;
}

export interface CareSimulatorLevers {
  urgentFollowUp: boolean;
  multilingualVoiceAlerts: boolean;
  caregiverTeachBack: boolean;
  nurseCheckIn: 'none' | 'weekly' | '48hr_and_weekly';
}

export interface UploadedAttachment {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

export interface PrescriptionRecord {
  id: string;
  medicineName: string;
  dosage: string;
  form: MedicationForm;
  mealTiming: MealTiming;
  slots: MedicationSlot[];
  durationDays?: string;
  prescribedDate: string;
  prescribedTime: string;
  prescribedBy: string;
  prescribedByRole?: string;
  instructions?: string;
  attachment?: UploadedAttachment;
}

export type HealthLabReportCategory =
  | 'Healthcare Condition Report'
  | 'Diabetes & Blood Sugar Panel'
  | 'Viral Fever & Infection Panel'
  | 'Blood Test Report'
  | 'Urine Test Report'
  | 'Lab Test Report'
  | 'Cardiac & Vitals Report'
  | 'Imaging & Radiology'
  | 'Discharge Summary Report';

export type HealthLabReportStatus = 'Normal' | 'Attention Needed' | 'Critical';

export interface HealthLabReport {
  id: string;
  title: string;
  category: HealthLabReportCategory;
  reportDate: string;
  reportTime: string;
  summaryFindings: string;
  keyMetrics?: string;
  status: HealthLabReportStatus;
  uploadedBy: string;
  uploadedByRole?: string;
  notes?: string;
  attachment?: UploadedAttachment;
}

export interface PatientTrackingCheckpoint {
  id: string;
  stage:
    | 'Discharge Baseline'
    | 'After 1st Doctor Appointment'
    | 'After 2nd Doctor Appointment'
    | 'General Recovery Check';
  date: string;
  clinicianName: string;
  bloodPressure?: string;
  keyMetric?: string;
  conditionSummary: string;
  status: 'Completed' | 'Scheduled' | 'Needs Attention';
}

export interface AppointmentRequestRecord {
  id: string;
  patientId: string;
  patientMrn: string;
  patientName: string;
  patientPhone: string;
  hospitalId: string;
  hospitalName: string;
  department: Department;
  doctorId: string;
  doctorName: string;
  clinicRoom: string;
  preferredDate: string;
  preferredSlot: string;
  visitType: 'In-Person Clinic' | 'Telehealth Video' | 'Home Nurse Visit';
  reason: string;
  status: 'Pending Staff Approval' | 'Approved & Booked' | 'Declined';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface HospitalLocation {
  id: string;
  name: string;
  area: string;
  address: string;
  distanceKm: number;
  driveMinutes: number;
  phone: string;
  opdTimings: string;
  emergencyHours: string;
  specialties: Department[];
  doctorsAvailable: number;
  nursesOnDuty: number;
  bedsAvailable: number;
  bedsTotal: number;
  icuAvailable: number;
  icuTotal: number;
  cottagesAvailable: number;
  cottagesTotal: number;
  mapsQuery: string;
}

export interface HospitalDoctorOption {
  id: string;
  name: string;
  department: Department;
  hospitalId: string;
  hospitalName: string;
  clinicRoom: string;
  experienceYears: number;
  timings: string;
  availableSlots: string[];
}

export interface HospitalMedicineStock {
  id: string;
  name: string;
  category: string;
  form: MedicationForm;
  unitsAvailable: number;
  status: 'In Stock' | 'Limited Stock' | 'Out of Stock';
}

export interface InsurancePolicyOption {
  id: string;
  name: string;
  provider: string;
  recommendedFor: string;
  coverageAmountInr: number;
  annualPremiumInr: number;
  monthlyInr: number;
  benefits: string[];
  recommendedNote: string;
}

export interface PatientInsuranceEnrollment {
  policyId: string;
  policyName: string;
  provider: string;
  coverageAmountInr: number;
  enrolledAt: string;
  status: 'Active';
}

export interface PatientInsuranceClaim {
  id: string;
  policyId: string;
  policyName: string;
  claimAmountInr: number;
  reason: string;
  submittedAt: string;
  status: 'Submitted' | 'Under Review' | 'Approved';
}

export interface ReminderMailRecord {
  id: string;
  recipientEmail?: string;
  recipientPhone?: string;
  subject: string;
  messageBody: string;
  scheduleLabel: string;
  sentDate: string;
  sentTime: string;
  sentBy: string;
  language: SupportedLanguage;
  status: 'Scheduled Daily' | 'Sent';
}

export interface PatientAssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  isVoiceMessage?: boolean;
  audioUrl?: string;
  imagePreviewUrl?: string;
  imageFileName?: string;
}

export interface PatientRecord {
  id: string;
  mrn: string;
  name: string;
  age: number;
  weightKg?: number;
  bloodPressure?: string;
  phone: string;
  email?: string;
  preferredLanguage: SupportedLanguage;
  department: Department;
  primaryDiagnosis: string;
  timeInHospital: number;
  numberInpatient: number;
  healthSeverity: HealthSeverity;
  medications: string[];
  plannedDischargeDate: string;
  riskScore: number; // 0 to 100
  riskTier: RiskTier;
  drivers: RiskDriver[];
  interventions: InterventionItem[];
  appointment: DepartmentAppointment;
  dailyMedications: DailyMedicationItem[];
  reminderConfig: DailyReminderConfig;
  reviewStatus: ReviewStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  clinicianNotes: string;
  assignedPlanTitle?: string;
  assignedCoordinator?: string;
  assignedPlanNotes?: string;
  rejectionReason?: string;
  followUpTasks?: PatientFollowUpTask[];
  prescriptionRecords?: PrescriptionRecord[];
  labReports?: HealthLabReport[];
  reminderMails?: ReminderMailRecord[];
  trackingCheckpoints?: PatientTrackingCheckpoint[];
  selectedHospitalId?: string;
  enrolledPolicies?: PatientInsuranceEnrollment[];
  insuranceClaims?: PatientInsuranceClaim[];
  medicationResponse?: MedicationResponse;
  riskOverride?: RiskOverrideMode;
  lastEditedAt?: string;
  lastEditedBy?: string;
  dischargeSummary?: DischargeInstructionOutput;
  symptomTrafficLight?: SymptomTrafficLightGuide;
  teachBackChecks?: string[];
  simulatorLevers?: CareSimulatorLevers;
}

export type FeedbackChannel = 'Patient Portal' | 'WhatsApp' | 'SMS';
export type RecoveryFeeling = 'Better' | 'Same' | 'Worse';
export type MedicineClarity = 'Yes' | 'Somewhat' | 'No';
export type FeedbackSubmissionSource = 'Patient Portal' | 'Mobile Link';

export interface FeedbackSubmission {
  overallRating: number;
  recoveryFeeling: RecoveryFeeling;
  medicinesEasyToFollow: MedicineClarity;
  comments: string;
  submittedAt: string;
  submittedDate?: string;
  submittedVia?: FeedbackSubmissionSource;
  publishToHospitalRatings?: boolean;
}

export interface FeedbackRequestRecord {
  token: string;
  reviewId?: string;
  patientId?: string;
  patientMrn?: string;
  patientName: string;
  department: string;
  hospitalId?: string;
  hospitalName?: string;
  phone: string;
  language: SupportedLanguage;
  channel: FeedbackChannel;
  customPrompt?: string;
  invitationMessage: string;
  status: 'Sent' | 'Submitted';
  sentAt: string;
  sentBy: string;
  submission?: FeedbackSubmission;
}

export interface PublicHospitalReview {
  id: string;
  reviewerDisplayName: string;
  department: string;
  hospitalId: string;
  hospitalName: string;
  overallRating: number;
  recoveryFeeling: RecoveryFeeling;
  description: string;
  submittedAt: string;
  submittedDate?: string;
  submittedVia: FeedbackSubmissionSource;
}

export interface HospitalRatingBreakdown {
  hospitalId: string;
  hospitalName: string;
  averageRating: number;
  totalReviews: number;
}

export interface HospitalRatingSummary {
  averageRating: number;
  totalReviews: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
  byHospital: HospitalRatingBreakdown[];
}



