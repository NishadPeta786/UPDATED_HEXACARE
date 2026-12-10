import type {
  HospitalDoctorOption,
  HospitalLocation,
  HospitalMedicineStock,
  InsurancePolicyOption,
} from '../types/clinical.ts';

export interface ClinicalSpecialtyInfo {
  id: string;
  name: string;
  summary: string;
  keyTreatments: string[];
  opdSchedule: string;
}

export interface HospitalConsultantProfile {
  id: string;
  name: string;
  specialty: string;
  experienceYears: number;
  education: string;
  hospitalId: string;
  hospitalName: string;
  clinicRoom: string;
  timings: string;
  languages: string[];
  bio: string;
  focusAreas: string[];
  availableSlots: string[];
}

export const HEXACARE_HELPLINE = '+91 44 6120 4800';
export const HEXACARE_EMERGENCY_LINE = '+91 44 6120 4911';
export const HEXACARE_HOME_LAB_LINE = '+91 44 6120 4855';

export const CLINICAL_SPECIALTIES: ClinicalSpecialtyInfo[] = [
  {
    id: 'spec-cardiology',
    name: 'Cardiology',
    summary:
      'Preventive cardiac screening, ECG, echocardiography, heart failure management, and post-stent recovery monitoring.',
    keyTreatments: ['24/7 Cardiac Triage & ECG', 'Hypertension & Lipid Control', 'Post-Procedure Heart Rehab'],
    opdSchedule: 'Mon–Sat · 08:30 AM – 07:30 PM',
  },
  {
    id: 'spec-dentistry',
    name: 'Dentistry',
    summary:
      'Comprehensive oral surgery, painless root canal care, pediatric dental hygiene, crowns, and implant restorations.',
    keyTreatments: ['Digital Dental X-Ray & Scaling', 'Endodontics & Crowns', 'Preventive Pediatric Dentistry'],
    opdSchedule: 'Mon–Sat · 09:30 AM – 07:00 PM',
  },
  {
    id: 'spec-ent',
    name: 'ENT (Ear, Nose, Throat)',
    summary:
      'Microscopic ear evaluation, sinusitis & allergy protocols, voice disorders, vertigo care, and endoscopic procedures.',
    keyTreatments: ['Sinus & Allergy Relief', 'Audiometry & Hearing Care', 'Tonsil & Throat Diagnostics'],
    opdSchedule: 'Mon–Sat · 09:00 AM – 06:30 PM',
  },
  {
    id: 'spec-gastroenterology',
    name: 'Gastroenterology',
    summary:
      'Digestive, liver, and pancreatic care featuring video endoscopy, reflux therapy, and nutritional counseling.',
    keyTreatments: ['Acidity & Ulcer Management', 'Fatty Liver & Hepatic Care', 'Diagnostic Endoscopy Support'],
    opdSchedule: 'Mon–Sat · 09:00 AM – 06:00 PM',
  },
  {
    id: 'spec-general-medicine',
    name: 'General Medicine',
    summary:
      '24/7 primary & internal medicine for viral fevers, diabetes, thyroid disorders, chronic illness care, and preventive health checks.',
    keyTreatments: ['Fever & Infection Protocols', 'Diabetes & Metabolic Care', 'Master Health Checkups'],
    opdSchedule: 'Daily · 24/7 Consultation Desk',
  },
  {
    id: 'spec-nephrology',
    name: 'Nephrology',
    summary:
      'Early kidney disease screening, electrolyte stabilization, diabetic nephropathy care, and renal diet planning.',
    keyTreatments: ['CKD Progression Tracking', 'Kidney Stone Prevention', 'Hypertensive Renal Care'],
    opdSchedule: 'Mon–Sat · 09:30 AM – 05:30 PM',
  },
  {
    id: 'spec-obgyn',
    name: 'Obstetrics and Gynecology',
    summary:
      'Compassionate women’s healthcare spanning prenatal wellness, high-risk antenatal monitoring, PCOS, and menopause guidance.',
    keyTreatments: ['Antenatal & Postnatal Care', 'PCOS & Hormonal Wellness', 'Preventive Women’s Screenings'],
    opdSchedule: 'Mon–Sat · 09:00 AM – 07:00 PM',
  },
  {
    id: 'spec-ophthalmology',
    name: 'Ophthalmology',
    summary:
      'Precision eye exams, diabetic retinopathy screening, glaucoma monitoring, cataract evaluation, and vision refraction.',
    keyTreatments: ['Computerized Vision Testing', 'Diabetic Retina Screening', 'Cataract & Dry-Eye Care'],
    opdSchedule: 'Mon–Sat · 09:00 AM – 06:30 PM',
  },
  {
    id: 'spec-orthopedics',
    name: 'Orthopedics',
    summary:
      'Fracture stabilization, sports injury rehabilitation, arthritis & joint care, spine therapy, and post-surgical mobility plans.',
    keyTreatments: ['Trauma & Fracture Clinic', 'Joint Pain & Spine Care', 'Guided Physiotherapy Rehab'],
    opdSchedule: 'Mon–Sat · 09:00 AM – 07:30 PM',
  },
  {
    id: 'spec-pediatrics',
    name: 'Pediatrics',
    summary:
      'Newborn wellness, childhood immunization schedules, developmental milestones, and acute pediatric fever & respiratory care.',
    keyTreatments: ['Childhood Vaccination Clinic', 'Growth & Nutrition Tracking', '24/7 Pediatric Fever Care'],
    opdSchedule: 'Daily · 08:30 AM – 08:30 PM',
  },
  {
    id: 'spec-pulmonology',
    name: 'Pulmonology',
    summary:
      'Asthma, COPD, sleep apnea, and post-infection lung recovery supported by spirometry and inhaler coaching.',
    keyTreatments: ['Pulmonary Function Testing', 'Asthma & COPD Management', 'Respiratory Recovery Plans'],
    opdSchedule: 'Mon–Sat · 09:30 AM – 06:30 PM',
  },
];

export const HEXACARE_CONSULTANTS: HospitalConsultantProfile[] = [
  {
    id: 'doc-smith',
    name: 'Dr. Smith',
    specialty: 'Cardiology',
    experienceYears: 15,
    education: 'MD, DM (Cardiology)',
    hospitalId: 'hosp-main-jh',
    hospitalName: 'HexaCare Multi-Specialty Hospital, Siruseri',
    clinicRoom: 'Heart & Vascular Suite · Floor 1, Room 101',
    timings: 'Mon–Sat · 09:00 AM – 04:30 PM',
    languages: ['English', 'Tamil', 'Hindi'],
    bio: 'Senior Interventional & Preventive Cardiologist specializing in coronary care, hypertension stabilization, and structured post-discharge heart failure monitoring.',
    focusAreas: ['Preventive Cardiology', 'Heart Failure Recovery', 'Echocardiography & ECG'],
    availableSlots: ['09:30 AM – 10:00 AM', '11:30 AM – 12:00 PM', '03:00 PM – 03:30 PM'],
  },
  {
    id: 'doc-johnson',
    name: 'Dr. Johnson',
    specialty: 'Pediatrics',
    experienceYears: 10,
    education: 'MD (Pediatrics)',
    hospitalId: 'hosp-main-jh',
    hospitalName: 'HexaCare Multi-Specialty Hospital, Siruseri',
    clinicRoom: 'Child Wellness Wing · Ground Floor, Room 108',
    timings: 'Daily · 09:00 AM – 06:00 PM',
    languages: ['English', 'Tamil', 'Telugu'],
    bio: 'Dedicated Pediatrician focused on newborn wellness, evidence-based immunization planning, pediatric respiratory recovery, and family-friendly preventive checkups.',
    focusAreas: ['Immunization & Well-Child Care', 'Pediatric Respiratory Care', 'Growth & Nutrition'],
    availableSlots: ['09:30 AM – 10:00 AM', '12:00 PM – 12:30 PM', '04:30 PM – 05:00 PM'],
  },
  {
    id: 'doc-williams',
    name: 'Dr. Williams',
    specialty: 'Orthopedics',
    experienceYears: 12,
    education: 'MS (Orthopedics)',
    hospitalId: 'hosp-pulm-md',
    hospitalName: 'HexaCare Orthopedics & Rehab Wing',
    clinicRoom: 'Bone & Joint Suite · Floor 1, Room 114',
    timings: 'Mon–Sat · 09:30 AM – 05:30 PM',
    languages: ['English', 'Tamil', 'Hindi'],
    bio: 'Orthopedic Surgeon experienced in trauma fracture fixation, arthroscopic sports injury care, knee & hip rehabilitation, and ergonomic spine care.',
    focusAreas: ['Joint Preservation & Arthritis', 'Sports & Ligament Injuries', 'Post-Surgery Mobility Rehab'],
    availableSlots: ['10:00 AM – 10:30 AM', '01:00 PM – 01:30 PM', '04:00 PM – 04:30 PM'],
  },
  {
    id: 'doc-brown',
    name: 'Dr. Brown',
    specialty: 'General Medicine',
    experienceYears: 20,
    education: 'MD (General Medicine)',
    hospitalId: 'hosp-main-jh',
    hospitalName: 'HexaCare Multi-Specialty Hospital, Siruseri',
    clinicRoom: 'Internal Medicine Desk · Ground Floor, Room 103',
    timings: 'Mon–Sun · 08:30 AM – 06:30 PM',
    languages: ['English', 'Tamil', 'Hindi', 'Telugu'],
    bio: 'Lead Consultant Physician with two decades of clinical leadership in complex multi-morbidity management, diabetes & thyroid control, and acute fever diagnostics.',
    focusAreas: ['Diabetes & Metabolic Care', 'Acute Fever & Infections', 'Preventive Adult Medicine'],
    availableSlots: ['09:00 AM – 09:30 AM', '11:30 AM – 12:00 PM', '03:30 PM – 04:00 PM', '05:30 PM – 06:00 PM'],
  },
  {
    id: 'doc-jones',
    name: 'Dr. Jones',
    specialty: 'Ophthalmology',
    experienceYears: 8,
    education: 'MS (Ophthalmology)',
    hospitalId: 'hosp-cardio-bh',
    hospitalName: 'HexaCare Eye & Specialty Center',
    clinicRoom: 'Vision Care Suite · Floor 1, Room 118',
    timings: 'Mon–Sat · 09:30 AM – 06:00 PM',
    languages: ['English', 'Tamil', 'Kannada'],
    bio: 'Ophthalmic Specialist delivering digital eye screenings, diabetic retinal evaluations, glaucoma monitoring, and modern cataract surgical counseling.',
    focusAreas: ['Diabetic Retinopathy Screening', 'Cataract & Vision Care', 'Computer Vision Syndrome'],
    availableSlots: ['10:00 AM – 10:30 AM', '12:30 PM – 01:00 PM', '04:30 PM – 05:00 PM'],
  },
  {
    id: 'doc-garcia',
    name: 'Dr. Garcia',
    specialty: 'Dermatology',
    experienceYears: 11,
    education: 'MD (Dermatology)',
    hospitalId: 'hosp-cardio-bh',
    hospitalName: 'HexaCare Eye & Specialty Center',
    clinicRoom: 'Skin & Allergy Suite · Floor 1, Room 121',
    timings: 'Mon–Sat · 10:00 AM – 06:00 PM',
    languages: ['English', 'Spanish', 'Hindi'],
    bio: 'Clinical Dermatologist treating allergic skin conditions, chronic eczema, psoriasis, pediatric dermatology, and evidence-based scalp and skin therapies.',
    focusAreas: ['Allergic & Eczema Care', 'Clinical Skin Diagnostics', 'Pediatric Dermatology'],
    availableSlots: ['10:30 AM – 11:00 AM', '02:00 PM – 02:30 PM', '05:00 PM – 05:30 PM'],
  },
  {
    id: 'doc-miller',
    name: 'Dr. Miller',
    specialty: 'Gastroenterology',
    experienceYears: 14,
    education: 'MD, DM (Gastroenterology)',
    hospitalId: 'hosp-main-jh',
    hospitalName: 'HexaCare Multi-Specialty Hospital, Siruseri',
    clinicRoom: 'Digestive Health Suite · Floor 2, Room 204',
    timings: 'Mon–Sat · 09:30 AM – 05:00 PM',
    languages: ['English', 'Tamil', 'Hindi'],
    bio: 'Medical Gastroenterologist & Hepatologist focused on acid reflux, IBS, fatty liver reversal, therapeutic endoscopy, and personalized gut nutrition.',
    focusAreas: ['Liver & Hepatic Care', 'GERD & Acid Reflux', 'Endoscopic Diagnostics'],
    availableSlots: ['09:30 AM – 10:00 AM', '12:00 PM – 12:30 PM', '03:30 PM – 04:00 PM'],
  },
  {
    id: 'doc-davis',
    name: 'Dr. Davis',
    specialty: 'ENT',
    experienceYears: 9,
    education: 'MS (ENT)',
    hospitalId: 'hosp-north-sc',
    hospitalName: 'HexaCare Diagnostics & Outpatient Wing',
    clinicRoom: 'ENT & Sinus Suite · Floor 1, Room 110',
    timings: 'Mon–Sat · 09:00 AM – 05:30 PM',
    languages: ['English', 'Tamil', 'Telugu'],
    bio: 'ENT Surgeon specializing in chronic sinus care, allergic rhinitis, microscopic ear procedures, balance & vertigo assessment, and pediatric ENT care.',
    focusAreas: ['Sinus & Nasal Allergies', 'Ear & Hearing Diagnostics', 'Throat & Voice Care'],
    availableSlots: ['09:30 AM – 10:00 AM', '01:30 PM – 02:00 PM', '04:30 PM – 05:00 PM'],
  },
  {
    id: 'doc-rodriguez',
    name: 'Dr. Rodriguez',
    specialty: 'Nephrology',
    experienceYears: 13,
    education: 'MD, DM (Nephrology)',
    hospitalId: 'hosp-main-jh',
    hospitalName: 'HexaCare Multi-Specialty Hospital, Siruseri',
    clinicRoom: 'Renal Care Suite · Floor 2, Room 212',
    timings: 'Mon–Sat · 10:00 AM – 04:30 PM',
    languages: ['English', 'Spanish', 'Tamil'],
    bio: 'Consultant Nephrologist committed to early renal preservation, diabetic kidney disease monitoring, electrolyte management, and structured home care protocols.',
    focusAreas: ['Chronic Kidney Disease', 'Diabetic Nephropathy', 'Electrolyte & BP Stabilization'],
    availableSlots: ['10:30 AM – 11:00 AM', '02:00 PM – 02:30 PM', '03:30 PM – 04:00 PM'],
  },
  {
    id: 'doc-martinez',
    name: 'Dr. Martinez',
    specialty: 'Pulmonology',
    experienceYears: 16,
    education: 'MD, DM (Pulmonology)',
    hospitalId: 'hosp-pulm-md',
    hospitalName: 'HexaCare Orthopedics & Rehab Wing',
    clinicRoom: 'Respiratory Suite · Floor 2, Room 208',
    timings: 'Mon–Sat · 09:30 AM – 06:00 PM',
    languages: ['English', 'Hindi', 'Tamil'],
    bio: 'Senior Pulmonologist & Sleep Medicine Specialist managing asthma, COPD flare prevention, post-viral lung recovery, and guided home inhaler therapy.',
    focusAreas: ['Asthma & Allergy Control', 'COPD Recovery Plans', 'Spirometry & Sleep Apnea'],
    availableSlots: ['10:00 AM – 10:30 AM', '01:00 PM – 01:30 PM', '05:00 PM – 05:30 PM'],
  },
];

export const NEARBY_HOSPITALS: HospitalLocation[] = [
  {
    id: 'hosp-main-jh',
    name: 'HexaCare Multi-Specialty Hospital, Siruseri',
    area: 'SIPCOT IT Park · Hexaware Gate 1',
    address: 'Hexaware Campus Gate 1, SIPCOT IT Park, Siruseri, OMR, Chennai 603103',
    distanceKm: 0.4,
    driveMinutes: 2,
    phone: '+914461204800',
    opdTimings: 'Daily · 08:00 AM – 09:00 PM',
    emergencyHours: 'Open 24/7 Medical Consultation, Pharmacy & Ambulance',
    specialties: ['Internal Medicine', 'Cardiology', 'Endocrinology', 'Nephrology'],
    doctorsAvailable: 22,
    nursesOnDuty: 48,
    bedsAvailable: 28,
    bedsTotal: 150,
    icuAvailable: 6,
    icuTotal: 24,
    cottagesAvailable: 5,
    cottagesTotal: 12,
    mapsQuery: 'Hexaware Technologies Siruseri Gate 1 SIPCOT IT Park Chennai',
  },
  {
    id: 'hosp-cardio-bh',
    name: 'HexaCare Heart & Specialty Center',
    area: 'Navalur · OMR Corridor',
    address: 'Plot 18, Rajiv Gandhi Salai (OMR), Navalur, Chennai 600130',
    distanceKm: 2.8,
    driveMinutes: 9,
    phone: '+914461204820',
    opdTimings: 'Daily · 08:30 AM – 08:00 PM',
    emergencyHours: 'Open 24/7 Cardiac Triage & Diagnostic Lab',
    specialties: ['Cardiology', 'Endocrinology', 'Internal Medicine'],
    doctorsAvailable: 14,
    nursesOnDuty: 32,
    bedsAvailable: 19,
    bedsTotal: 85,
    icuAvailable: 4,
    icuTotal: 16,
    cottagesAvailable: 3,
    cottagesTotal: 8,
    mapsQuery: 'Navalur OMR Chennai Multispecialty Hospital',
  },
  {
    id: 'hosp-pulm-md',
    name: 'HexaCare Pulmonary & Ortho Rehab Wing',
    area: 'Kelambakkam · Vandalur Road',
    address: 'No. 44, Kelambakkam Main Road, Siruseri South, Chennai 603103',
    distanceKm: 4.1,
    driveMinutes: 12,
    phone: '+914461204840',
    opdTimings: 'Mon–Sun · 09:00 AM – 08:00 PM',
    emergencyHours: 'Open 24/7 Urgent Care & Home Sample Collection Hub',
    specialties: ['Pulmonology', 'Orthopedics', 'Internal Medicine'],
    doctorsAvailable: 15,
    nursesOnDuty: 34,
    bedsAvailable: 22,
    bedsTotal: 95,
    icuAvailable: 5,
    icuTotal: 14,
    cottagesAvailable: 7,
    cottagesTotal: 14,
    mapsQuery: 'Kelambakkam Siruseri Chennai Hospital',
  },
  {
    id: 'hosp-north-sc',
    name: 'HexaCare Diagnostics & Outpatient Wing',
    area: 'Padur · OMR',
    address: 'No. 102, OMR Service Road, Padur, Chennai 603103',
    distanceKm: 3.2,
    driveMinutes: 10,
    phone: '+914461204860',
    opdTimings: 'Mon–Sat · 08:00 AM – 09:00 PM',
    emergencyHours: 'Open 24/7 Fever Clinic, Pharmacy & Blood/Urine Lab',
    specialties: ['Internal Medicine', 'Nephrology', 'Pulmonology', 'Orthopedics'],
    doctorsAvailable: 16,
    nursesOnDuty: 36,
    bedsAvailable: 31,
    bedsTotal: 120,
    icuAvailable: 7,
    icuTotal: 18,
    cottagesAvailable: 6,
    cottagesTotal: 10,
    mapsQuery: 'Padur OMR Chennai Diagnostic Center',
  },
];

function mapSpecialtyToDepartment(specialty: string): HospitalDoctorOption['department'] {
  if (specialty === 'Cardiology') return 'Cardiology';
  if (specialty === 'Pulmonology') return 'Pulmonology';
  if (specialty === 'Nephrology') return 'Nephrology';
  if (specialty === 'Orthopedics') return 'Orthopedics';
  if (specialty === 'Endocrinology') return 'Endocrinology';
  return 'Internal Medicine';
}

export const AVAILABLE_DOCTORS: HospitalDoctorOption[] = HEXACARE_CONSULTANTS.map((doc) => ({
  id: doc.id,
  name: doc.name,
  department: mapSpecialtyToDepartment(doc.specialty),
  hospitalId: doc.hospitalId,
  hospitalName: doc.hospitalName,
  clinicRoom: doc.clinicRoom,
  experienceYears: doc.experienceYears,
  timings: doc.timings,
  availableSlots: doc.availableSlots,
}));

export const HOSPITAL_MEDICINE_INVENTORY: HospitalMedicineStock[] = [
  {
    id: 'inv-metformin',
    name: 'Metformin 500mg Tablets',
    category: 'Diabetes Care',
    form: 'Tablet',
    unitsAvailable: 1420,
    status: 'In Stock',
  },
  {
    id: 'inv-insulin',
    name: 'Insulin Glargine 100 IU/mL Pen',
    category: 'Diabetes Care',
    form: 'Injection',
    unitsAvailable: 185,
    status: 'In Stock',
  },
  {
    id: 'inv-paracetamol',
    name: 'Paracetamol 650mg Fever Tablets',
    category: 'Viral Fever & Pain',
    form: 'Tablet',
    unitsAvailable: 2150,
    status: 'In Stock',
  },
  {
    id: 'inv-amlodipine',
    name: 'Amlodipine 5mg BP Tablets',
    category: 'Blood Pressure & Cardiac',
    form: 'Tablet',
    unitsAvailable: 940,
    status: 'In Stock',
  },
  {
    id: 'inv-furosemide',
    name: 'Furosemide 40mg Tablets',
    category: 'Cardiac & Swelling',
    form: 'Tablet',
    unitsAvailable: 68,
    status: 'Limited Stock',
  },
  {
    id: 'inv-budesonide',
    name: 'Budesonide 200mcg Inhaler',
    category: 'Pulmonary & Asthma',
    form: 'Inhaler',
    unitsAvailable: 94,
    status: 'In Stock',
  },
  {
    id: 'inv-doxy',
    name: 'Azithromycin / Viral Care Pack',
    category: 'Infection & Fever Support',
    form: 'Tablet',
    unitsAvailable: 410,
    status: 'In Stock',
  },
  {
    id: 'inv-ors',
    name: 'Electrolyte Hydration & Cough Syrup',
    category: 'General Recovery',
    form: 'Syrup',
    unitsAvailable: 320,
    status: 'In Stock',
  },
];

export const RECOMMENDED_INSURANCE_POLICIES: InsurancePolicyOption[] = [
  {
    id: 'pol-diabetes-shield',
    name: 'Diabetes & Chronic Care Shield',
    provider: 'HexaAssure Health Insurance',
    recommendedFor: 'Diabetes, Blood Sugar & Long-Term Recovery',
    coverageAmountInr: 500000,
    annualPremiumInr: 7200,
    monthlyInr: 650,
    benefits: [
      'Covers HbA1c, fasting sugar blood tests & monthly urine panels',
      'Cashless OPD doctor follow-ups & insulin supply reimbursement',
      'Up to ₹5,00,000 inpatient readmission & emergency cover',
    ],
    recommendedNote: 'Optional hospital recommendation for diabetes and metabolic care.',
  },
  {
    id: 'pol-fever-recovery',
    name: 'Viral Fever & Diagnostic Lab Plus',
    provider: 'SwasthyaCare Assurance',
    recommendedFor: 'Viral Fever, Blood & Urine Lab Panels, Short Stays',
    coverageAmountInr: 300000,
    annualPremiumInr: 4200,
    monthlyInr: 390,
    benefits: [
      '100% coverage on CBC, dengue/viral fever panels, and urine culture tests',
      'Covers daycare recovery cottage stays and prescription medicines',
      'Zero waiting period for post-discharge follow-up visits',
    ],
    recommendedNote: 'Optional lightweight plan covering diagnostic tests and fever hospitalization.',
  },
  {
    id: 'pol-cardio-complete',
    name: 'Complete Cardiac & Multispecialty Care',
    provider: 'ArogyaBharosa General Insurance',
    recommendedFor: 'Heart Care, Pulmonary, Ortho & Cottage Stay',
    coverageAmountInr: 1000000,
    annualPremiumInr: 11800,
    monthlyInr: 1050,
    benefits: [
      'Private room & recovery cottage upgrade included across all HexaCare hospitals',
      'Covers specialist doctor consultations, ECG, imaging & home nurse visits',
      'Fast digital claim settlement within 48 hours of discharge billing',
    ],
    recommendedNote: 'Optional comprehensive protection; no obligation to enroll.',
  },
];
