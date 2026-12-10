import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  normalizeLegacyIndianPhone,
  validateIndianPhoneNumber,
} from './src/lib/phoneValidation.ts';
import { buildPatientRecord, hydratePatientRecord } from './src/lib/riskModel.ts';
import {
  AVAILABLE_DOCTORS,
  HEXACARE_CONSULTANTS,
  HEXACARE_EMERGENCY_LINE,
  HEXACARE_HELPLINE,
  HOSPITAL_MEDICINE_INVENTORY,
  NEARBY_HOSPITALS,
  RECOMMENDED_INSURANCE_POLICIES,
} from './src/data/hospitalCatalog.ts';
import { INITIAL_PATIENTS } from './src/data/patients.ts';
import type { PortalRoleTab, StaffProfile, StaffRole } from './src/types/auth.ts';
import type {
  AppointmentRequestRecord,
  Department,
  FeedbackChannel,
  FeedbackRequestRecord,
  HospitalRatingSummary,
  MedicineClarity,
  PatientClinicalInput,
  PatientInsuranceClaim,
  PatientInsuranceEnrollment,
  PatientRecord,
  PublicHospitalReview,
  RecoveryFeeling,
  SupportedLanguage,
  UploadedAttachment,
} from './src/types/clinical.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const VALID_ROLES = new Set<StaffRole>([
  'Patient',
  'Physician / Doctor',
  'Care Coordinator',
  'Discharge Nurse',
  'Department Admin',
]);
const NURSE_STAFF_ROLES = new Set<StaffRole>([
  'Discharge Nurse',
  'Care Coordinator',
  'Department Admin',
]);
const VALID_DEPARTMENTS = new Set<Department>([
  'Internal Medicine',
  'Cardiology',
  'Endocrinology',
  'Pulmonology',
  'Nephrology',
  'Orthopedics',
]);

interface StoredStaffAccount {
  staffIdNormalized: string;
  staffId: string;
  name: string;
  role: StaffRole;
  portalType?: PortalRoleTab;
  department: string;
  patientId?: string;
  patientMrn?: string;
  phone?: string;
  salt: string;
  hash: string;
}

interface ActiveSession {
  jti: string;
  staff: StaffProfile;
  exp: number;
}

interface AuthedRequest extends Request {
  staff?: StaffProfile;
  sessionJti?: string;
}

const staffAccounts = new Map<string, StoredStaffAccount>();
const patientStore = new Map<string, PatientRecord>();
const activeSessions = new Map<string, ActiveSession>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const registerAttempts = new Map<string, { count: number; resetAt: number }>();

const feedbackRequests = new Map<string, FeedbackRequestRecord>();
const feedbackSubmitAttempts = new Map<string, { count: number; resetAt: number }>();
const appointmentRequests = new Map<string, AppointmentRequestRecord>();

const DATA_DIR = path.join(__dirname, '.data');
const STAFF_ACCOUNTS_FILE = path.join(DATA_DIR, 'staff-accounts.json');
const PATIENTS_FILE = path.join(DATA_DIR, 'patients.json');
const FEEDBACK_FILE = path.join(DATA_DIR, 'patient-feedback.json');
const APPOINTMENT_REQUESTS_FILE = path.join(DATA_DIR, 'appointment-requests.json');

function resolvePortalTypeForRole(role: StaffRole): PortalRoleTab {
  if (role === 'Patient') return 'patient';
  if (role === 'Physician / Doctor') return 'doctor';
  return 'nurse_staff';
}

function loadPersistedStaffAccounts() {
  try {
    if (!fs.existsSync(STAFF_ACCOUNTS_FILE)) return;
    const raw = fs.readFileSync(STAFF_ACCOUNTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (
        item &&
        typeof item.staffIdNormalized === 'string' &&
        typeof item.staffId === 'string' &&
        typeof item.name === 'string' &&
        typeof item.salt === 'string' &&
        typeof item.hash === 'string'
      ) {
        const cleanRole = sanitizeRole(item.role);
        staffAccounts.set(item.staffIdNormalized, {
          staffIdNormalized: item.staffIdNormalized,
          staffId: item.staffId,
          name: item.name,
          role: cleanRole,
          portalType:
            item.portalType === 'patient' ||
            item.portalType === 'doctor' ||
            item.portalType === 'nurse_staff'
              ? item.portalType
              : resolvePortalTypeForRole(cleanRole),
          department:
            typeof item.department === 'string' && item.department.trim()
              ? item.department
              : 'Internal Medicine',
          patientId: typeof item.patientId === 'string' ? item.patientId : undefined,
          patientMrn: typeof item.patientMrn === 'string' ? item.patientMrn : undefined,
          phone: typeof item.phone === 'string' ? item.phone : undefined,
          salt: item.salt,
          hash: item.hash,
        });
      }
    }
  } catch (err) {
    console.error('Unable to load persisted staff accounts:', err);
  }
}

function savePersistedStaffAccounts() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const serialized = JSON.stringify(Array.from(staffAccounts.values()), null, 2);
    const tmpFile = `${STAFF_ACCOUNTS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, STAFF_ACCOUNTS_FILE);
  } catch (err) {
    console.error('Unable to persist staff accounts:', err);
  }
}

function loadPersistedPatients() {
  try {
    if (fs.existsSync(PATIENTS_FILE)) {
      const raw = fs.readFileSync(PATIENTS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        for (const item of parsed) {
          if (item && typeof item.id === 'string' && typeof item.name === 'string') {
            const hydrated = hydratePatientRecord(item as PatientRecord);
            patientStore.set(hydrated.id, hydrated);
          }
        }
        if (patientStore.size > 0) return;
      }
    }
  } catch (err) {
    console.error('Unable to load persisted patient records:', err);
  }

  for (const seed of INITIAL_PATIENTS) {
    patientStore.set(seed.id, hydratePatientRecord(seed));
  }
  savePersistedPatients();
}

function savePersistedPatients() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const sorted = Array.from(patientStore.values()).sort((a, b) => b.riskScore - a.riskScore);
    const serialized = JSON.stringify(sorted, null, 2);
    const tmpFile = `${PATIENTS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, PATIENTS_FILE);
  } catch (err) {
    console.error('Unable to persist patient records:', err);
  }
}

function resolveHospitalInfo(hospitalId?: unknown): { id: string; name: string } {
  if (typeof hospitalId === 'string' && hospitalId.trim()) {
    const matched = NEARBY_HOSPITALS.find((h) => h.id === hospitalId.trim());
    if (matched) return { id: matched.id, name: matched.name };
  }
  const fallback = NEARBY_HOSPITALS[0];
  return {
    id: fallback?.id || 'hosp-main-jh',
    name: fallback?.name || 'HexaCare Multi-Specialty Hospital, Siruseri',
  };
}

function formatPublicReviewerName(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Verified Patient';
  if (parts.length === 1) return parts[0].slice(0, 24);
  const first = parts[0].slice(0, 24);
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || '';
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

function doesFeedbackBelongToPatient(
  item: FeedbackRequestRecord,
  record: PatientRecord,
  staffPhone?: string
): boolean {
  if (item.patientId && item.patientId === record.id) return true;
  if (item.patientMrn && record.mrn && item.patientMrn.toUpperCase() === record.mrn.toUpperCase()) {
    return true;
  }
  const itemPhone = normalizeLegacyIndianPhone(item.phone || '');
  const recordPhone = normalizeLegacyIndianPhone(record.phone || '');
  const accountPhone = normalizeLegacyIndianPhone(staffPhone || '');
  if (itemPhone && recordPhone && itemPhone === recordPhone) return true;
  if (itemPhone && accountPhone && itemPhone === accountPhone) return true;
  return false;
}

function buildPublicReviewsPayload(): {
  reviews: PublicHospitalReview[];
  summary: HospitalRatingSummary;
} {
  const submittedRecords = Array.from(feedbackRequests.values())
    .filter(
      (item) =>
        item.status === 'Submitted' &&
        item.submission &&
        item.submission.publishToHospitalRatings !== false
    )
    .reverse();

  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  const hospitalBuckets = new Map<string, { hospitalName: string; sum: number; count: number }>();
  for (const h of NEARBY_HOSPITALS) {
    hospitalBuckets.set(h.id, { hospitalName: h.name, sum: 0, count: 0 });
  }

  let ratingSum = 0;
  const reviews: PublicHospitalReview[] = submittedRecords.map((item, idx) => {
    const sub = item.submission!;
    const rating = Math.min(5, Math.max(1, Math.round(sub.overallRating))) as 1 | 2 | 3 | 4 | 5;
    distribution[rating] += 1;
    ratingSum += rating;

    const hosp = resolveHospitalInfo(item.hospitalId);
    const bucket = hospitalBuckets.get(hosp.id) ?? {
      hospitalName: item.hospitalName || hosp.name,
      sum: 0,
      count: 0,
    };
    bucket.sum += rating;
    bucket.count += 1;
    hospitalBuckets.set(hosp.id, bucket);

    return {
      id: item.reviewId || `rev-${idx + 1}`,
      reviewerDisplayName: formatPublicReviewerName(item.patientName),
      department: item.department,
      hospitalId: hosp.id,
      hospitalName: item.hospitalName || hosp.name,
      overallRating: rating,
      recoveryFeeling: sub.recoveryFeeling,
      description:
        sub.comments?.trim() ||
        `Rated ${rating}/5 stars for ${item.department} care and discharge support.`,
      submittedAt: sub.submittedAt,
      submittedDate: sub.submittedDate,
      submittedVia: sub.submittedVia || 'Patient Portal',
    };
  });

  const totalReviews = reviews.length;
  const averageRating = totalReviews > 0 ? Number((ratingSum / totalReviews).toFixed(1)) : 0;

  const byHospital = Array.from(hospitalBuckets.entries()).map(([hospitalId, data]) => ({
    hospitalId,
    hospitalName: data.hospitalName,
    averageRating: data.count > 0 ? Number((data.sum / data.count).toFixed(1)) : 0,
    totalReviews: data.count,
  }));

  return {
    reviews,
    summary: {
      averageRating,
      totalReviews,
      distribution,
      byHospital,
    },
  };
}

const INITIAL_VERIFIED_FEEDBACK: FeedbackRequestRecord[] = [
  {
    token: 'seed_fb_verified_01_ramesh',
    reviewId: 'rev-seed-101',
    patientId: 'pt-01',
    patientMrn: 'PT-4821',
    patientName: 'Ramesh Venkat Rao',
    department: 'Endocrinology',
    hospitalId: 'hosp-main-jh',
    hospitalName: 'HexaCare Multi-Specialty Hospital, Siruseri',
    phone: '+919848022194',
    language: 'Telugu',
    channel: 'Patient Portal',
    invitationMessage: 'HexaCare Post-Discharge Care & Hospital Experience Feedback',
    status: 'Submitted',
    sentAt: '09:30 AM',
    sentBy: 'Dr. Brown',
    submission: {
      overallRating: 5,
      recoveryFeeling: 'Better',
      medicinesEasyToFollow: 'Yes',
      comments:
        'The HexaCare physicians and discharge nurses explained my insulin and metformin timings clearly in Telugu with voice reminders. My fasting blood sugar is much steadier at home now.',
      submittedAt: '10:15 AM',
      submittedDate: 'Dec 08, 2026',
      submittedVia: 'Patient Portal',
      publishToHospitalRatings: true,
    },
  },
  {
    token: 'seed_fb_verified_02_lakshmi',
    reviewId: 'rev-seed-102',
    patientId: 'pt-02',
    patientMrn: 'PT-4822',
    patientName: 'Lakshmi Narayanan',
    department: 'Cardiology',
    hospitalId: 'hosp-cardio-bh',
    hospitalName: 'HexaCare Heart & Vascular Institute',
    phone: '+919840155231',
    language: 'Tamil',
    channel: 'Patient Portal',
    invitationMessage: 'HexaCare Post-Discharge Care & Hospital Experience Feedback',
    status: 'Submitted',
    sentAt: '11:00 AM',
    sentBy: 'Dr. Smith',
    submission: {
      overallRating: 5,
      recoveryFeeling: 'Better',
      medicinesEasyToFollow: 'Yes',
      comments:
        'Clean cardiac ward at Siruseri Gate 1, transparent bed availability, and the HexaCare nurse called within 48 hours to check my blood pressure and swelling. Felt very safe choosing this hospital.',
      submittedAt: '11:42 AM',
      submittedDate: 'Dec 08, 2026',
      submittedVia: 'Patient Portal',
      publishToHospitalRatings: true,
    },
  },
  {
    token: 'seed_fb_verified_03_arjun',
    reviewId: 'rev-seed-103',
    patientId: 'pt-03',
    patientMrn: 'PT-4823',
    patientName: 'Arjun Deshmukh',
    department: 'Pulmonology',
    hospitalId: 'hosp-pulm-md',
    hospitalName: 'HexaCare Pulmonary & Critical Care Center',
    phone: '+919820477102',
    language: 'Hindi',
    channel: 'WhatsApp',
    invitationMessage: 'HexaCare Post-Discharge Care & Hospital Experience Feedback',
    status: 'Submitted',
    sentAt: '02:10 PM',
    sentBy: 'Dr. Martinez',
    submission: {
      overallRating: 4,
      recoveryFeeling: 'Better',
      medicinesEasyToFollow: 'Yes',
      comments:
        'Inhaler guidance and breathing recovery plan from Dr. Martinez were very clear. Waiting time at the 24/7 pharmacy counter took 10 minutes, otherwise excellent doctor and nursing care.',
      submittedAt: '02:35 PM',
      submittedDate: 'Dec 09, 2026',
      submittedVia: 'Mobile Link',
      publishToHospitalRatings: true,
    },
  },
  {
    token: 'seed_fb_verified_04_ananya',
    reviewId: 'rev-seed-104',
    patientId: 'pt-04',
    patientMrn: 'PT-4824',
    patientName: 'Ananya Reddy',
    department: 'Internal Medicine',
    hospitalId: 'hosp-north-sc',
    hospitalName: 'HexaCare Diagnostics & Outpatient Wing',
    phone: '+919701233489',
    language: 'English',
    channel: 'Patient Portal',
    invitationMessage: 'HexaCare Post-Discharge Care & Hospital Experience Feedback',
    status: 'Submitted',
    sentAt: '04:05 PM',
    sentBy: 'Dr. Brown',
    submission: {
      overallRating: 5,
      recoveryFeeling: 'Better',
      medicinesEasyToFollow: 'Yes',
      comments:
        'Home sample collection was right on time and my blood and urine lab reports were uploaded to my HexaCare patient portal on the same evening. Very smooth experience.',
      submittedAt: '04:28 PM',
      submittedDate: 'Dec 09, 2026',
      submittedVia: 'Patient Portal',
      publishToHospitalRatings: true,
    },
  },
];

function loadPersistedFeedback() {
  try {
    if (fs.existsSync(FEEDBACK_FILE)) {
      const raw = fs.readFileSync(FEEDBACK_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        let migrated = false;
        for (const item of parsed) {
          if (item && typeof item.token === 'string' && typeof item.patientName === 'string') {
            const resolvedHosp = resolveHospitalInfo(item.hospitalId);
            const updatedHospitalName =
              typeof item.hospitalName === 'string' && /carebridge/i.test(item.hospitalName)
                ? resolvedHosp.name
                : item.hospitalName || resolvedHosp.name;
            const updatedInvitation =
              typeof item.invitationMessage === 'string' &&
              /carebridge/i.test(item.invitationMessage)
                ? item.invitationMessage.replace(/CareBridge/gi, 'HexaCare')
                : item.invitationMessage;
            if (
              updatedHospitalName !== item.hospitalName ||
              updatedInvitation !== item.invitationMessage
            ) {
              migrated = true;
            }
            const normalized: FeedbackRequestRecord = {
              ...(item as FeedbackRequestRecord),
              hospitalName: updatedHospitalName,
              invitationMessage: updatedInvitation,
              reviewId:
                typeof item.reviewId === 'string' && item.reviewId
                  ? item.reviewId
                  : `rev-${crypto.createHash('sha256').update(item.token).digest('hex').slice(0, 10)}`,
            };
            feedbackRequests.set(normalized.token, normalized);
          }
        }
        if (feedbackRequests.size > 0) {
          if (migrated) savePersistedFeedback();
          return;
        }
      }
    }
  } catch (err) {
    console.error('Unable to load persisted patient feedback:', err);
  }

  for (const seed of INITIAL_VERIFIED_FEEDBACK) {
    feedbackRequests.set(seed.token, seed);
  }
  savePersistedFeedback();
}

function savePersistedFeedback() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const serialized = JSON.stringify(Array.from(feedbackRequests.values()), null, 2);
    const tmpFile = `${FEEDBACK_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, FEEDBACK_FILE);
  } catch (err) {
    console.error('Unable to persist patient feedback:', err);
  }
}

function loadPersistedAppointmentRequests() {
  try {
    if (!fs.existsSync(APPOINTMENT_REQUESTS_FILE)) return;
    const raw = fs.readFileSync(APPOINTMENT_REQUESTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item.id === 'string' && typeof item.patientId === 'string') {
        appointmentRequests.set(item.id, item as AppointmentRequestRecord);
      }
    }
  } catch (err) {
    console.error('Unable to load persisted appointment requests:', err);
  }
}

function savePersistedAppointmentRequests() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const serialized = JSON.stringify(Array.from(appointmentRequests.values()), null, 2);
    const tmpFile = `${APPOINTMENT_REQUESTS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, APPOINTMENT_REQUESTS_FILE);
  } catch (err) {
    console.error('Unable to persist appointment requests:', err);
  }
}

loadPersistedStaffAccounts();
loadPersistedPatients();
loadPersistedFeedback();
loadPersistedAppointmentRequests();

const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_HASH = crypto.scryptSync('hexacare-dummy-verification', DUMMY_SALT, 64).toString('hex');

function getConfiguredEnvPasscode(): string {
  return (process.env.STAFF_LOGIN_PASSCODE || '').trim();
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyScryptPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function verifyEnvPasscode(input: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(input, 'utf8').digest();
  const b = crypto.createHash('sha256').update(envPasscode, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function signTokenPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
}

function createStaffSession(staff: StaffProfile): string {
  const jti = crypto.randomBytes(18).toString('base64url');
  const exp = Date.now() + SESSION_TTL_MS;
  activeSessions.set(jti, { jti, staff, exp });
  const payloadB64 = Buffer.from(JSON.stringify({ jti, exp }), 'utf8').toString('base64url');
  const signature = signTokenPayload(payloadB64);
  return `${payloadB64}.${signature}`;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

function verifyStaffToken(token: string): ActiveSession | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  const expectedSig = signTokenPayload(payloadB64);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      jti?: string;
      exp?: number;
    };
    if (!parsed.jti || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) {
      activeSessions.delete(parsed.jti);
      return null;
    }
    const session = activeSessions.get(parsed.jti);
    if (!session || Date.now() > session.exp) {
      activeSessions.delete(parsed.jti);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const session = verifyStaffToken(token);
  if (!session) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  req.staff = session.staff;
  req.sessionJti = session.jti;
  next();
}

function requireHospitalStaff(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (!req.staff || req.staff.role === 'Patient') {
      return res.status(403).json({
        error: 'Hospital Doctor or Nurse / Staff authorization is required for this endpoint.',
      });
    }
    next();
  });
}

function sanitizeRole(role: unknown): StaffRole {
  return typeof role === 'string' && VALID_ROLES.has(role as StaffRole)
    ? (role as StaffRole)
    : 'Physician / Doctor';
}

function sanitizeDepartment(dept: unknown): Department {
  return typeof dept === 'string' && VALID_DEPARTMENTS.has(dept as Department)
    ? (dept as Department)
    : 'Internal Medicine';
}

function parsePortalType(value: unknown): PortalRoleTab | null {
  if (value === 'patient' || value === 'doctor' || value === 'nurse_staff') {
    return value;
  }
  return null;
}

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);
const MAX_ATTACHMENT_BYTES = 1_500_000;

function sanitizeUploadedAttachment(att: unknown): UploadedAttachment | undefined {
  if (!att || typeof att !== 'object') return undefined;
  const candidate = att as Partial<UploadedAttachment>;
  if (
    typeof candidate.fileName !== 'string' ||
    typeof candidate.mimeType !== 'string' ||
    typeof candidate.dataUrl !== 'string' ||
    typeof candidate.sizeBytes !== 'number'
  ) {
    return undefined;
  }
  const mime = candidate.mimeType.trim().toLowerCase();
  if (!ALLOWED_ATTACHMENT_MIMES.has(mime)) {
    throw new Error('Unsupported attachment file type. Allowed: PDF, PNG, JPG, WEBP, or TXT.');
  }
  if (candidate.sizeBytes <= 0 || candidate.sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw new Error('Attachment file size must be 1.5 MB or smaller.');
  }
  const expectedPrefix = `data:${mime};base64,`;
  if (!candidate.dataUrl.toLowerCase().startsWith(expectedPrefix)) {
    throw new Error('Invalid attachment file encoding.');
  }
  return {
    fileName: candidate.fileName.trim().slice(0, 140) || 'document',
    mimeType: mime,
    sizeBytes: candidate.sizeBytes,
    dataUrl: candidate.dataUrl,
  };
}

function sanitizePatientAttachments(record: PatientRecord): PatientRecord {
  const prescriptionRecords = record.prescriptionRecords?.map((rx) => ({
    ...rx,
    attachment: rx.attachment ? sanitizeUploadedAttachment(rx.attachment) : undefined,
  }));
  const labReports = record.labReports?.map((rep) => ({
    ...rep,
    attachment: rep.attachment ? sanitizeUploadedAttachment(rep.attachment) : undefined,
  }));
  return {
    ...record,
    prescriptionRecords,
    labReports,
  };
}

function checkRateLimit(
  store: Map<string, { count: number; resetAt: number }>,
  ip: string,
  maxAttempts: number
): boolean {
  const now = Date.now();
  const entry = store.get(ip);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < maxAttempts;
}

function recordAttempt(
  store: Map<string, { count: number; resetAt: number }>,
  ip: string,
  windowMs: number
) {
  const now = Date.now();
  const entry = store.get(ip);
  if (!entry || now > entry.resetAt) {
    store.set(ip, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
const configuredGeminiKey = process.env.GEMINI_API_KEY;
const ttsAi =
  configuredGeminiKey && configuredGeminiKey !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: configuredGeminiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRawErrorText(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

function isTransientGeminiError(err: unknown): boolean {
  const errObj = err as { status?: number; code?: number; statusCode?: number } | null;
  const numericStatus = errObj?.status ?? errObj?.code ?? errObj?.statusCode;
  if (
    numericStatus === 429 ||
    numericStatus === 500 ||
    numericStatus === 502 ||
    numericStatus === 503 ||
    numericStatus === 504
  ) {
    return true;
  }
  const text = getRawErrorText(err);
  return /503|502|504|429|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|INTERNAL|high demand|overloaded|temporarily unavailable|try again later|ETIMEDOUT|ECONNRESET|fetch failed/i.test(
    text
  );
}

function formatGeminiErrorResponse(
  err: unknown,
  fallbackMessage: string
): { status: number; error: string } {
  const raw = getRawErrorText(err);
  let parsedMessage = raw;

  // Unwrap raw JSON error bodies from @google/genai so users never see ugly JSON strings
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        parsedMessage = parsed.error.message;
      }
    } catch {
      // Keep raw string
    }
  }

  if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(raw)) {
    return {
      status: 403,
      error: 'AI service permission error. Please check the Gemini API key configuration.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      error: 'The AI service is temporarily busy. Please wait a few seconds and try again.',
    };
  }
  if (/503|UNAVAILABLE|high demand|overloaded|temporarily unavailable/i.test(raw)) {
    return {
      status: 503,
      error:
        'The AI model is experiencing a brief traffic spike right now. Please tap send again in a few seconds.',
    };
  }
  return {
    status: 500,
    error: parsedMessage || fallbackMessage,
  };
}

const GEMINI_TEXT_FALLBACK_CHAIN: ReadonlyArray<{
  model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  thinkingLevel: ThinkingLevel;
  maxAttempts: number;
}> = [
  { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, maxAttempts: 2 },
  { model: 'gemini-3.5-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, maxAttempts: 2 },
];

async function generateGeminiTextWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
    config?: Record<string, unknown>;
  }
) {
  let lastError: unknown = null;

  for (let mIdx = 0; mIdx < GEMINI_TEXT_FALLBACK_CHAIN.length; mIdx++) {
    const candidate = GEMINI_TEXT_FALLBACK_CHAIN[mIdx];
    const baseConfig = params.config ? { ...params.config } : {};
    const mergedConfig = {
      ...baseConfig,
      thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
    };

    for (let attempt = 1; attempt <= candidate.maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: candidate.model,
          contents: params.contents,
          config: mergedConfig,
        });
        return response;
      } catch (err) {
        lastError = err;
        const transient = isTransientGeminiError(err);
        console.warn(
          `Gemini ${candidate.model} attempt ${attempt}/${candidate.maxAttempts} failed (${transient ? 'transient' : 'non-transient'}):`,
          getRawErrorText(err).slice(0, 220)
        );
        if (!transient) {
          throw err;
        }
        if (attempt < candidate.maxAttempts) {
          await waitMs(500 * attempt);
        }
      }
    }

    if (mIdx < GEMINI_TEXT_FALLBACK_CHAIN.length - 1) {
      await waitMs(250);
    }
  }

  throw lastError ?? new Error('Gemini model did not return a response.');
}

async function generateTtsWithRetry(
  ttsClient: GoogleGenAI,
  params: { text: string; style: string }
) {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await ttsClient.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: params.text,
                speechMetadata: {
                  style: params.style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });
    } catch (err) {
      lastError = err;
      if (!isTransientGeminiError(err) || attempt === 3) {
        throw err;
      }
      await waitMs(500 * attempt);
    }
  }
  throw lastError ?? new Error('Unable to synthesize audio.');
}

interface AlertAppointmentPayload {
  department: string;
  doctorName: string;
  date: string;
  timeSlot: string;
  clinicRoom: string;
  visitType: string;
  urgency?: string;
}

interface AlertMedicationPayload {
  name: string;
  doseLabel: string;
  mealTiming: string;
  slots: string[];
  simplePurpose?: string;
}

const VALID_ALERT_LANGUAGES = new Set<SupportedLanguage>([
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Kannada',
  'Spanish',
]);

function normalizeTargetLanguage(lang: unknown): SupportedLanguage {
  return typeof lang === 'string' && VALID_ALERT_LANGUAGES.has(lang as SupportedLanguage)
    ? (lang as SupportedLanguage)
    : 'English';
}

async function generateLocalizedAlertScripts(params: {
  type: 'appointment' | 'daily_meds';
  patientName: string;
  language: SupportedLanguage;
  appointment?: AlertAppointmentPayload;
  dailyMedications?: AlertMedicationPayload[];
}): Promise<{ smsText: string; voiceScript: string }> {
  const ai = getGenAIClient();
  const { type, patientName, language, appointment, dailyMedications } = params;

  const medListText =
    dailyMedications && dailyMedications.length > 0
      ? dailyMedications
          .map(
            (m) =>
              `- ${m.name} (${m.doseLabel}): take at ${m.slots.join(' & ')}, ${m.mealTiming}${m.simplePurpose ? ` (${m.simplePurpose})` : ''}`
          )
          .join('\n')
      : 'No daily tablets are currently listed.';

  const prompt =
    type === 'appointment'
      ? `Write two outputs strictly in very simple, warm, everyday ${language} (using the native script of ${language}) suitable for an elderly or low-literacy patient:
1) "smsText": A clear hospital appointment confirmation SMS/WhatsApp message (under 280 characters) in ${language} telling ${patientName} that the ${appointment?.department || 'Hospital'} department booked their ${appointment?.visitType || 'clinic'} appointment with ${appointment?.doctorName || 'their doctor'} on ${appointment?.date || 'the scheduled date'} at ${appointment?.timeSlot || 'the scheduled time'} (${appointment?.clinicRoom || 'main clinic'}).
2) "voiceScript": A gentle, slow, complete spoken phone voice message (3-4 clear sentences) strictly in ${language} greeting ${patientName} by name and reading ALL appointment details clearly: the department (${appointment?.department || 'Hospital'}), visit type (${appointment?.visitType || 'In-Person Clinic'}), doctor name (${appointment?.doctorName || 'their doctor'}), exact date (${appointment?.date || ''}), time slot (${appointment?.timeSlot || ''}), and clinic location (${appointment?.clinicRoom || ''}), plus a gentle reminder to come 15 minutes early.`
      : `Write two outputs strictly in very simple, warm, everyday ${language} (using the native script of ${language}) suitable for an uneducated or low-literacy patient who needs help remembering which tablets to take and when:
Patient: ${patientName}
Daily Medicines:
${medListText}

1) "smsText": A super-simple daily WhatsApp/SMS reminder in ${language} grouped by Morning (8:00 AM), Afternoon (1:30 PM), Evening (7:30 PM), and Night (9:30 PM) covering all medicines above (under 360 characters).
2) "voiceScript": A warm, clear, complete spoken daily voice reminder script strictly in ${language} greeting ${patientName} and reading EVERY single medicine, dose, time of day (Morning 8:00 AM, Afternoon 1:30 PM, Evening 7:30 PM, Night 9:30 PM), and whether to take it Before Food, After Food, or Anytime.`;

  const response = await generateGeminiTextWithFallback(ai, {
    contents: prompt,
    config: {
      systemInstruction: `You are a compassionate hospital care coordinator helping low-literacy patients understand their clinic appointments and daily tablet schedules. Write 100% of the message in ${language} using ultra-simple everyday words and zero medical jargon.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          smsText: { type: Type.STRING },
          voiceScript: { type: Type.STRING },
        },
        required: ['smsText', 'voiceScript'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    smsText?: string;
    voiceScript?: string;
  };
  return {
    smsText: (parsed.smsText || '').trim(),
    voiceScript: (parsed.voiceScript || '').trim(),
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));

  // 0. Three-Role Authentication Routes (Patient, Doctor, Nurse / Staff)
  app.get('/api/auth/status', (_req, res) => {
    const envPasscode = getConfiguredEnvPasscode();
    return res.json({
      hasRegisteredAccounts: staffAccounts.size > 0,
      usesEnvPasscode: Boolean(envPasscode),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(registerAttempts, clientIp, 15)) {
      return res
        .status(429)
        .json({ error: 'Too many account creation attempts. Please try again shortly.' });
    }

    const {
      portalType,
      staffId,
      name,
      role,
      department,
      password,
      hospitalPasscode,
      phone,
      patientMrn,
      preferredLanguage,
      age,
      primaryDiagnosis,
      selectedHospitalId,
    } = req.body as {
      portalType?: unknown;
      staffId?: unknown;
      name?: unknown;
      role?: unknown;
      department?: unknown;
      password?: unknown;
      hospitalPasscode?: unknown;
      phone?: unknown;
      patientMrn?: unknown;
      preferredLanguage?: unknown;
      age?: unknown;
      primaryDiagnosis?: unknown;
      selectedHospitalId?: unknown;
    };

    if (
      typeof staffId !== 'string' ||
      typeof name !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({ error: 'Please provide ID / Email, full name, and password.' });
    }

    const resolvedPortal: PortalRoleTab =
      parsePortalType(portalType) ??
      (role === 'Patient'
        ? 'patient'
        : role === 'Physician / Doctor'
          ? 'doctor'
          : 'nurse_staff');

    const cleanId = staffId.trim().slice(0, 80);
    const cleanName = name.trim().slice(0, 100);
    const cleanDept =
      typeof department === 'string' && department.trim()
        ? department.trim().slice(0, 60)
        : 'Internal Medicine';

    if (!cleanId || !cleanName) {
      return res.status(400).json({ error: 'Account ID / Email and full name are required.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res
        .status(400)
        .json({ error: 'Password must be between 8 and 128 characters.' });
    }

    const normalizedId = cleanId.toLowerCase();
    if (staffAccounts.has(normalizedId)) {
      return res.status(409).json({
        error: 'An account with this ID or email already exists. Switch to Sign In.',
      });
    }

    // Patient self-registration vs Hospital staff registration
    if (resolvedPortal === 'patient') {
      const phoneStr = normalizeLegacyIndianPhone(typeof phone === 'string' ? phone : '');
      const phoneCheck = validateIndianPhoneNumber(phoneStr);
      if (!phoneCheck.valid) {
        return res.status(400).json({
          error: phoneCheck.error || 'Please enter a valid +91 10-digit mobile number.',
        });
      }

      const normalizedPhone = phoneStr;
      const parsedAgeNum = Number(age);
      if (!Number.isFinite(parsedAgeNum) || parsedAgeNum < 1 || parsedAgeNum > 115) {
        return res.status(400).json({
          error: 'Please enter a valid patient age between 1 and 115.',
        });
      }

      // Create an isolated new patient chart for this self-registered patient
      let generatedInternalCode = `HC-${Math.floor(5000 + Math.random() * 4999)}`;
      while (
        Array.from(patientStore.values()).some(
          (p) => p.mrn.toUpperCase() === generatedInternalCode
        )
      ) {
        generatedInternalCode = `HC-${Math.floor(5000 + Math.random() * 4999)}`;
      }

      const safeAge = Math.round(parsedAgeNum);
      const safeLang = normalizeTargetLanguage(preferredLanguage);
      const safeDept = sanitizeDepartment(department);
      const safeDiagnosis =
        typeof primaryDiagnosis === 'string' && primaryDiagnosis.trim()
          ? primaryDiagnosis.trim().slice(0, 120)
          : 'General Outpatient & Preventive Care';

      const resolvedJoinHospital = resolveHospitalInfo(selectedHospitalId);
      const newRecord = buildPatientRecord({
        mrn: generatedInternalCode,
        name: cleanName,
        age: safeAge,
        phone: normalizedPhone,
        preferredLanguage: safeLang,
        department: safeDept,
        primaryDiagnosis: safeDiagnosis,
        timeInHospital: 1,
        numberInpatient: 0,
        healthSeverity: 'Stable',
        medications: [],
      });
      newRecord.selectedHospitalId = resolvedJoinHospital.id;

      patientStore.set(newRecord.id, newRecord);
      savePersistedPatients();
      let linkedPatient: PatientRecord = newRecord;

      if (cleanId.includes('@') && !linkedPatient.email) {
        linkedPatient = {
          ...linkedPatient,
          email: cleanId,
        };
        patientStore.set(linkedPatient.id, linkedPatient);
        savePersistedPatients();
      }

      recordAttempt(registerAttempts, clientIp, 10 * 60 * 1000);
      const { salt, hash } = hashPassword(password);

      const patientAccount: StoredStaffAccount = {
        staffIdNormalized: normalizedId,
        staffId: cleanId,
        name: linkedPatient.name || cleanName,
        role: 'Patient',
        portalType: 'patient',
        department: linkedPatient.department,
        patientId: linkedPatient.id,
        patientMrn: linkedPatient.mrn,
        phone: normalizedPhone,
        salt,
        hash,
      };
      staffAccounts.set(normalizedId, patientAccount);
      savePersistedStaffAccounts();

      const staff: StaffProfile = {
        staffId: patientAccount.staffId,
        name: patientAccount.name,
        role: 'Patient',
        portalType: 'patient',
        department: patientAccount.department,
        patientId: linkedPatient.id,
        patientMrn: linkedPatient.mrn,
        phone: normalizedPhone,
        signedInAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      const token = createStaffSession(staff);
      return res.status(201).json({ token, staff });
    }

    // Hospital Staff (Doctor or Nurse / Staff)
    const envPasscode = getConfiguredEnvPasscode();
    if (envPasscode) {
      if (
        typeof hospitalPasscode !== 'string' ||
        !hospitalPasscode ||
        !verifyEnvPasscode(hospitalPasscode, envPasscode)
      ) {
        recordAttempt(registerAttempts, clientIp, 10 * 60 * 1000);
        return res
          .status(403)
          .json({ error: 'Invalid hospital access passcode. Please check with hospital admin.' });
      }
    }

    const cleanRole: StaffRole =
      resolvedPortal === 'doctor'
        ? 'Physician / Doctor'
        : typeof role === 'string' && NURSE_STAFF_ROLES.has(role as StaffRole)
          ? (role as StaffRole)
          : 'Discharge Nurse';

    recordAttempt(registerAttempts, clientIp, 10 * 60 * 1000);
    const { salt, hash } = hashPassword(password);

    staffAccounts.set(normalizedId, {
      staffIdNormalized: normalizedId,
      staffId: cleanId,
      name: cleanName,
      role: cleanRole,
      portalType: resolvedPortal,
      department: cleanDept,
      salt,
      hash,
    });
    savePersistedStaffAccounts();

    const staff: StaffProfile = {
      staffId: cleanId,
      name: cleanName,
      role: cleanRole,
      portalType: resolvedPortal,
      department: cleanDept,
      signedInAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const token = createStaffSession(staff);
    return res.status(201).json({ token, staff });
  });

  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(loginAttempts, clientIp, 10)) {
      return res
        .status(429)
        .json({ error: 'Too many failed login attempts. Please try again in a few minutes.' });
    }

    const { staffId, password, name, role, department, portalType } = req.body as {
      staffId?: unknown;
      password?: unknown;
      name?: unknown;
      role?: unknown;
      department?: unknown;
      portalType?: unknown;
    };

    if (typeof staffId !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Account ID and password are required.' });
    }

    const cleanId = staffId.trim().slice(0, 80);
    if (!cleanId || !password || password.length > 128) {
      return res.status(400).json({ error: 'Account ID and password are required.' });
    }

    const requestedPortal = parsePortalType(portalType);
    const normalizedId = cleanId.toLowerCase();
    let account = staffAccounts.get(normalizedId);

    // Also allow patients to sign in with their registered +91 mobile number
    if (!account) {
      const compactPhone = normalizeLegacyIndianPhone(cleanId);
      const phoneAttempt = validateIndianPhoneNumber(compactPhone);
      if (phoneAttempt.valid) {
        account = Array.from(staffAccounts.values()).find(
          (acc) => acc.role === 'Patient' && acc.phone === compactPhone
        );
      }
    }

    if (account) {
      const passwordValid = verifyScryptPassword(password, account.salt, account.hash);
      if (!passwordValid) {
        recordAttempt(loginAttempts, clientIp, 5 * 60 * 1000);
        return res.status(401).json({ error: 'Invalid credentials or password.' });
      }

      // Sign the user straight into the role & portal they registered under
      const accountPortal = account.portalType ?? resolvePortalTypeForRole(account.role);

      loginAttempts.delete(clientIp);
      const staff: StaffProfile = {
        staffId: account.staffId,
        name: account.name,
        role: account.role,
        portalType: accountPortal,
        department: account.department,
        patientId: account.patientId,
        patientMrn: account.patientMrn,
        phone: account.phone,
        signedInAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      const token = createStaffSession(staff);
      return res.json({ token, staff });
    }

    // Legacy env passcode fallback applies ONLY to hospital staff tabs, never Patient portal
    const envPasscode = getConfiguredEnvPasscode();
    if (
      envPasscode &&
      requestedPortal !== 'patient' &&
      verifyEnvPasscode(password, envPasscode)
    ) {
      loginAttempts.delete(clientIp);
      const fallbackRole: StaffRole =
        requestedPortal === 'doctor'
          ? 'Physician / Doctor'
          : typeof role === 'string' && NURSE_STAFF_ROLES.has(role as StaffRole)
            ? (role as StaffRole)
            : sanitizeRole(role) === 'Patient'
              ? 'Discharge Nurse'
              : sanitizeRole(role);
      const staff: StaffProfile = {
        staffId: cleanId,
        name:
          typeof name === 'string' && name.trim()
            ? name.trim().slice(0, 100)
            : cleanId,
        role: fallbackRole,
        portalType: requestedPortal ?? resolvePortalTypeForRole(fallbackRole),
        department:
          typeof department === 'string' && department.trim()
            ? department.trim().slice(0, 60)
            : 'Internal Medicine',
        signedInAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      const token = createStaffSession(staff);
      return res.json({ token, staff });
    }

    // Constant-time verification even when ID does not exist
    verifyScryptPassword(password, DUMMY_SALT, DUMMY_HASH);
    recordAttempt(loginAttempts, clientIp, 5 * 60 * 1000);
    return res.status(401).json({ error: 'Invalid credentials or password.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    return res.json({ staff: req.staff });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const session = verifyStaffToken(token);
      if (session) {
        activeSessions.delete(session.jti);
      }
    }
    return res.json({ ok: true });
  });

  // 0b. Shared Patient Record Sync APIs (Hospital Staff only)
  app.get('/api/patients', requireHospitalStaff, (_req, res) => {
    const patients = Array.from(patientStore.values()).sort(
      (a, b) => b.riskScore - a.riskScore
    );
    return res.json({ patients });
  });

  app.post('/api/patients', requireHospitalStaff, (req, res) => {
    const body = req.body as { patient?: PatientRecord; patients?: PatientRecord[] };
    const incoming = Array.isArray(body?.patients)
      ? body.patients
      : body?.patient
        ? [body.patient]
        : null;

    if (!incoming || incoming.length === 0) {
      return res.status(400).json({ error: 'Missing patient record payload.' });
    }

    try {
      for (const item of incoming) {
        if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') {
          return res.status(400).json({ error: 'Each patient record must include id and name.' });
        }
        const hydrated = hydratePatientRecord(sanitizePatientAttachments(item));
        patientStore.set(hydrated.id, hydrated);
      }
      savePersistedPatients();
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid attachment or patient record.',
      });
    }

    const patients = Array.from(patientStore.values()).sort(
      (a, b) => b.riskScore - a.riskScore
    );
    return res.json({ patients });
  });

  app.put('/api/patients/:id', requireHospitalStaff, (req, res) => {
    const targetId = (req.params.id || '').trim();
    const { patient } = req.body as { patient?: PatientRecord };
    if (!targetId || !patient || typeof patient.name !== 'string') {
      return res.status(400).json({ error: 'Invalid patient update payload.' });
    }

    try {
      const hydrated = hydratePatientRecord(
        sanitizePatientAttachments({ ...patient, id: targetId })
      );
      patientStore.set(targetId, hydrated);
      savePersistedPatients();
      return res.json({ patient: hydrated });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid patient update or attachment.',
      });
    }
  });

  app.post('/api/patients/reset', requireHospitalStaff, (_req, res) => {
    patientStore.clear();
    for (const seed of INITIAL_PATIENTS) {
      patientStore.set(seed.id, hydratePatientRecord(seed));
    }
    savePersistedPatients();
    const patients = Array.from(patientStore.values()).sort(
      (a, b) => b.riskScore - a.riskScore
    );
    return res.json({ patients });
  });

  // 0c. Patient Portal APIs (Strictly scoped to authenticated Patient's own record)
  app.get('/api/patient/portal', requireAuth, (req: AuthedRequest, res) => {
    if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
      return res.status(403).json({ error: 'Patient portal login required.' });
    }

    const record = patientStore.get(req.staff.patientId);
    if (!record) {
      return res.status(404).json({
        error: 'Your hospital patient record could not be found. Please contact the hospital desk.',
      });
    }

    const myFeedback = Array.from(feedbackRequests.values())
      .filter((item) => doesFeedbackBelongToPatient(item, record, req.staff?.phone))
      .reverse();

    const myAppointmentRequests = Array.from(appointmentRequests.values())
      .filter((item) => item.patientId === record.id)
      .reverse();

    const { reviews: publicReviews, summary: ratingSummary } = buildPublicReviewsPayload();

    return res.json({
      patient: record,
      feedbackRequests: myFeedback,
      appointmentRequests: myAppointmentRequests,
      publicReviews,
      ratingSummary,
      hospitals: NEARBY_HOSPITALS,
      doctors: AVAILABLE_DOCTORS,
      inventory: HOSPITAL_MEDICINE_INVENTORY,
      insurancePolicies: RECOMMENDED_INSURANCE_POLICIES,
    });
  });

  // Patient submits a hospital-sent feedback form directly from their Patient Portal
  app.post('/api/patient/feedback/:token/submit', requireAuth, (req: AuthedRequest, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(feedbackSubmitAttempts, clientIp, 25)) {
      return res.status(429).json({ error: 'Too many submissions. Please try again shortly.' });
    }

    if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
      return res.status(403).json({ error: 'Patient portal login required.' });
    }

    const patient = patientStore.get(req.staff.patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    const token = (req.params.token || '').trim();
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) {
      return res.status(400).json({ error: 'Invalid feedback form reference.' });
    }

    const record = feedbackRequests.get(token);
    if (!record) {
      return res.status(404).json({ error: 'Feedback form not found.' });
    }
    if (!doesFeedbackBelongToPatient(record, patient, req.staff.phone)) {
      return res.status(403).json({ error: 'You are not authorized to submit this feedback form.' });
    }
    if (record.status === 'Submitted') {
      return res.status(409).json({ error: 'This feedback form has already been submitted.' });
    }

    const {
      overallRating,
      recoveryFeeling,
      medicinesEasyToFollow,
      comments,
      hospitalId,
      publishToHospitalRatings,
    } = req.body as {
      overallRating?: unknown;
      recoveryFeeling?: unknown;
      medicinesEasyToFollow?: unknown;
      comments?: unknown;
      hospitalId?: unknown;
      publishToHospitalRatings?: unknown;
    };

    const ratingNum = Number(overallRating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
    }

    const validFeelings = new Set<RecoveryFeeling>(['Better', 'Same', 'Worse']);
    if (
      typeof recoveryFeeling !== 'string' ||
      !validFeelings.has(recoveryFeeling as RecoveryFeeling)
    ) {
      return res.status(400).json({ error: 'Please select how you are feeling at home.' });
    }

    const validClarity = new Set<MedicineClarity>(['Yes', 'Somewhat', 'No']);
    if (
      typeof medicinesEasyToFollow !== 'string' ||
      !validClarity.has(medicinesEasyToFollow as MedicineClarity)
    ) {
      return res.status(400).json({ error: 'Please indicate if the medicine instructions are clear.' });
    }

    recordAttempt(feedbackSubmitAttempts, clientIp, 5 * 60 * 1000);
    const resolvedHospital = resolveHospitalInfo(
      hospitalId || record.hospitalId || patient.selectedHospitalId
    );
    const now = new Date();
    const updatedRecord: FeedbackRequestRecord = {
      ...record,
      patientId: record.patientId || patient.id,
      patientMrn: record.patientMrn || patient.mrn,
      hospitalId: resolvedHospital.id,
      hospitalName: resolvedHospital.name,
      status: 'Submitted',
      submission: {
        overallRating: ratingNum,
        recoveryFeeling: recoveryFeeling as RecoveryFeeling,
        medicinesEasyToFollow: medicinesEasyToFollow as MedicineClarity,
        comments: typeof comments === 'string' ? comments.trim().slice(0, 600) : '',
        submittedAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        submittedDate: now.toLocaleDateString([], {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        submittedVia: 'Patient Portal',
        publishToHospitalRatings: publishToHospitalRatings !== false,
      },
    };

    feedbackRequests.set(token, updatedRecord);
    savePersistedFeedback();

    const { reviews: publicReviews, summary: ratingSummary } = buildPublicReviewsPayload();

    return res.json({
      feedback: {
        token: updatedRecord.token,
        patientName: updatedRecord.patientName,
        department: updatedRecord.department,
        hospitalId: updatedRecord.hospitalId,
        hospitalName: updatedRecord.hospitalName,
        language: updatedRecord.language,
        customPrompt: updatedRecord.customPrompt,
        sentBy: updatedRecord.sentBy,
        status: updatedRecord.status,
        sentAt: updatedRecord.sentAt,
        submission: updatedRecord.submission,
      },
      record: updatedRecord,
      publicReviews,
      ratingSummary,
    });
  });

  // Patient submits proactive hospital feedback & star rating directly from their Patient Portal
  app.post('/api/patient/feedback', requireAuth, (req: AuthedRequest, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(feedbackSubmitAttempts, clientIp, 25)) {
      return res.status(429).json({ error: 'Too many feedback submissions. Please try again shortly.' });
    }

    if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
      return res.status(403).json({ error: 'Patient portal login required.' });
    }

    const patient = patientStore.get(req.staff.patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    const {
      overallRating,
      recoveryFeeling,
      medicinesEasyToFollow,
      comments,
      hospitalId,
      department,
      publishToHospitalRatings,
    } = req.body as {
      overallRating?: unknown;
      recoveryFeeling?: unknown;
      medicinesEasyToFollow?: unknown;
      comments?: unknown;
      hospitalId?: unknown;
      department?: unknown;
      publishToHospitalRatings?: unknown;
    };

    const ratingNum = Number(overallRating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
    }

    const cleanComments = typeof comments === 'string' ? comments.trim().slice(0, 600) : '';
    if (cleanComments.length < 5) {
      return res
        .status(400)
        .json({ error: 'Please write a short feedback description (at least 5 characters).' });
    }

    const validFeelings = new Set<RecoveryFeeling>(['Better', 'Same', 'Worse']);
    const safeFeeling: RecoveryFeeling =
      typeof recoveryFeeling === 'string' && validFeelings.has(recoveryFeeling as RecoveryFeeling)
        ? (recoveryFeeling as RecoveryFeeling)
        : 'Better';

    const validClarity = new Set<MedicineClarity>(['Yes', 'Somewhat', 'No']);
    const safeClarity: MedicineClarity =
      typeof medicinesEasyToFollow === 'string' &&
      validClarity.has(medicinesEasyToFollow as MedicineClarity)
        ? (medicinesEasyToFollow as MedicineClarity)
        : 'Yes';

    recordAttempt(feedbackSubmitAttempts, clientIp, 5 * 60 * 1000);

    const resolvedHospital = resolveHospitalInfo(hospitalId || patient.selectedHospitalId);
    const cleanDept =
      typeof department === 'string' && VALID_DEPARTMENTS.has(department as Department)
        ? (department as Department)
        : patient.department;

    const token = crypto.randomBytes(16).toString('base64url');
    const reviewId = `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const now = new Date();
    const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dateLabel = now.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    const record: FeedbackRequestRecord = {
      token,
      reviewId,
      patientId: patient.id,
      patientMrn: patient.mrn,
      patientName: patient.name,
      department: cleanDept,
      hospitalId: resolvedHospital.id,
      hospitalName: resolvedHospital.name,
      phone: patient.phone,
      language: patient.preferredLanguage,
      channel: 'Patient Portal',
      invitationMessage: 'Submitted directly by patient via HexaCare Patient Portal',
      status: 'Submitted',
      sentAt: timeLabel,
      sentBy: 'Patient Portal Self-Submission',
      submission: {
        overallRating: ratingNum,
        recoveryFeeling: safeFeeling,
        medicinesEasyToFollow: safeClarity,
        comments: cleanComments,
        submittedAt: timeLabel,
        submittedDate: dateLabel,
        submittedVia: 'Patient Portal',
        publishToHospitalRatings: publishToHospitalRatings !== false,
      },
    };

    feedbackRequests.set(token, record);
    savePersistedFeedback();

    const { reviews: publicReviews, summary: ratingSummary } = buildPublicReviewsPayload();

    return res.status(201).json({
      record,
      publicReviews,
      ratingSummary,
    });
  });

  app.post('/api/patient/appointment-requests', requireAuth, (req: AuthedRequest, res) => {
    if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
      return res.status(403).json({ error: 'Patient portal login required.' });
    }

    const patient = patientStore.get(req.staff.patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    const { hospitalId, doctorId, preferredDate, preferredSlot, visitType, reason } = req.body as {
      hospitalId?: unknown;
      doctorId?: unknown;
      preferredDate?: unknown;
      preferredSlot?: unknown;
      visitType?: unknown;
      reason?: unknown;
    };

    const doctor = AVAILABLE_DOCTORS.find((d) => d.id === doctorId);
    if (!doctor) {
      return res.status(400).json({ error: 'Please select an available hospital doctor.' });
    }

    const hospital =
      NEARBY_HOSPITALS.find((h) => h.id === hospitalId) ||
      NEARBY_HOSPITALS.find((h) => h.id === doctor.hospitalId) ||
      NEARBY_HOSPITALS[0];

    const cleanDate = typeof preferredDate === 'string' ? preferredDate.trim() : '';
    const cleanSlot = typeof preferredSlot === 'string' ? preferredSlot.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return res.status(400).json({ error: 'Please choose a valid appointment date (YYYY-MM-DD).' });
    }
    if (!cleanSlot || cleanSlot.length > 60) {
      return res.status(400).json({ error: 'Please choose your flexible time slot.' });
    }

    const validVisitTypes = new Set<AppointmentRequestRecord['visitType']>([
      'In-Person Clinic',
      'Telehealth Video',
      'Home Nurse Visit',
    ]);
    const safeVisitType: AppointmentRequestRecord['visitType'] =
      typeof visitType === 'string' && validVisitTypes.has(visitType as AppointmentRequestRecord['visitType'])
        ? (visitType as AppointmentRequestRecord['visitType'])
        : 'In-Person Clinic';

    const cleanReason =
      typeof reason === 'string' && reason.trim()
        ? reason.trim().slice(0, 400)
        : `Post-discharge follow-up for ${patient.primaryDiagnosis}`;

    const requestRecord: AppointmentRequestRecord = {
      id: `req-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      patientId: patient.id,
      patientMrn: patient.mrn,
      patientName: patient.name,
      patientPhone: patient.phone,
      hospitalId: hospital.id,
      hospitalName: hospital.name,
      department: doctor.department,
      doctorId: doctor.id,
      doctorName: doctor.name,
      clinicRoom: doctor.clinicRoom,
      preferredDate: cleanDate,
      preferredSlot: cleanSlot,
      visitType: safeVisitType,
      reason: cleanReason,
      status: 'Pending Staff Approval',
      createdAt: new Date().toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    appointmentRequests.set(requestRecord.id, requestRecord);
    savePersistedAppointmentRequests();

    return res.status(201).json({ request: requestRecord });
  });

  app.post('/api/patient/select-hospital', requireAuth, (req: AuthedRequest, res) => {
    if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
      return res.status(403).json({ error: 'Patient portal login required.' });
    }

    const patient = patientStore.get(req.staff.patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    const { hospitalId } = req.body as { hospitalId?: unknown };
    const hospital = NEARBY_HOSPITALS.find((h) => h.id === hospitalId);
    if (!hospital) {
      return res.status(400).json({ error: 'Selected hospital not found.' });
    }

    const updatedPatient = hydratePatientRecord({
      ...patient,
      selectedHospitalId: hospital.id,
    });
    patientStore.set(patient.id, updatedPatient);
    savePersistedPatients();

    return res.json({ patient: updatedPatient, selectedHospital: hospital });
  });

  app.post('/api/patient/insurance/enroll', requireAuth, (req: AuthedRequest, res) => {
    if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
      return res.status(403).json({ error: 'Patient portal login required.' });
    }

    const patient = patientStore.get(req.staff.patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    const { policyId } = req.body as { policyId?: unknown };
    const policy = RECOMMENDED_INSURANCE_POLICIES.find((p) => p.id === policyId);
    if (!policy) {
      return res.status(400).json({ error: 'Selected insurance policy not found.' });
    }

    const currentEnrollments = patient.enrolledPolicies ?? [];
    if (currentEnrollments.some((e) => e.policyId === policy.id)) {
      return res.status(409).json({ error: 'You have already opted into this optional policy.' });
    }

    const enrollment: PatientInsuranceEnrollment = {
      policyId: policy.id,
      policyName: policy.name,
      provider: policy.provider,
      coverageAmountInr: policy.coverageAmountInr,
      enrolledAt: new Date().toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      status: 'Active',
    };

    const updatedPatient = hydratePatientRecord({
      ...patient,
      enrolledPolicies: [enrollment, ...currentEnrollments],
    });
    patientStore.set(patient.id, updatedPatient);
    savePersistedPatients();

    return res.status(201).json({ patient: updatedPatient, enrollment });
  });

  app.post('/api/patient/insurance/claim', requireAuth, (req: AuthedRequest, res) => {
    if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
      return res.status(403).json({ error: 'Patient portal login required.' });
    }

    const patient = patientStore.get(req.staff.patientId);
    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found.' });
    }

    const { policyId, claimAmountInr, reason } = req.body as {
      policyId?: unknown;
      claimAmountInr?: unknown;
      reason?: unknown;
    };

    const enrolled = (patient.enrolledPolicies ?? []).find((e) => e.policyId === policyId);
    if (!enrolled) {
      return res.status(400).json({
        error: 'Please enroll in this optional policy first before submitting a claim.',
      });
    }

    const amount = Number(claimAmountInr);
    if (!Number.isFinite(amount) || amount <= 0 || amount > enrolled.coverageAmountInr) {
      return res.status(400).json({
        error: `Claim amount must be between ₹1 and ₹${enrolled.coverageAmountInr.toLocaleString('en-IN')}.`,
      });
    }

    const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 300) : '';
    if (!cleanReason) {
      return res.status(400).json({ error: 'Please specify the treatment or test bill reason for your claim.' });
    }

    const claim: PatientInsuranceClaim = {
      id: `clm-${Date.now().toString().slice(-6)}`,
      policyId: enrolled.policyId,
      policyName: enrolled.policyName,
      claimAmountInr: Math.round(amount),
      reason: cleanReason,
      submittedAt: new Date().toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: 'Under Review',
    };

    const updatedPatient = hydratePatientRecord({
      ...patient,
      insuranceClaims: [claim, ...(patient.insuranceClaims ?? [])],
    });
    patientStore.set(patient.id, updatedPatient);
    savePersistedPatients();

    return res.status(201).json({ patient: updatedPatient, claim });
  });

  // 0d. Hospital Staff Appointment Request Review & Booking APIs
  app.get('/api/appointment-requests', requireHospitalStaff, (_req, res) => {
    const requests = Array.from(appointmentRequests.values()).reverse();
    return res.json({ requests });
  });

  app.post('/api/appointment-requests/:id/decision', requireHospitalStaff, (req: AuthedRequest, res) => {
    const targetId = (req.params.id || '').trim();
    const requestRecord = appointmentRequests.get(targetId);
    if (!requestRecord) {
      return res.status(404).json({ error: 'Appointment request not found.' });
    }

    const { decision, reviewNote } = req.body as {
      decision?: unknown;
      reviewNote?: unknown;
    };

    if (decision !== 'approve' && decision !== 'decline') {
      return res.status(400).json({ error: 'Decision must be approve or decline.' });
    }

    const reviewedAt = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const cleanNote = typeof reviewNote === 'string' ? reviewNote.trim().slice(0, 300) : undefined;

    const updatedRequest: AppointmentRequestRecord = {
      ...requestRecord,
      status: decision === 'approve' ? 'Approved & Booked' : 'Declined',
      reviewedBy: req.staff?.name || 'Hospital Care Team',
      reviewedAt,
      reviewNote: cleanNote,
    };
    appointmentRequests.set(targetId, updatedRequest);
    savePersistedAppointmentRequests();

    let updatedPatient: PatientRecord | undefined;
    const existingPatient = patientStore.get(requestRecord.patientId);
    if (existingPatient) {
      if (decision === 'approve') {
        updatedPatient = hydratePatientRecord({
          ...existingPatient,
          selectedHospitalId: requestRecord.hospitalId,
          appointment: {
            ...existingPatient.appointment,
            department: requestRecord.department,
            doctorName: requestRecord.doctorName,
            date: requestRecord.preferredDate,
            timeSlot: requestRecord.preferredSlot,
            clinicRoom: `${requestRecord.hospitalName} · ${requestRecord.clinicRoom}`,
            visitType: requestRecord.visitType,
            status: 'Booked & Sent',
            bookedAt: reviewedAt,
            sentToPhone: existingPatient.phone,
            smsMessage: `Confirmed: ${requestRecord.doctorName} (${requestRecord.department}) on ${requestRecord.preferredDate} at ${requestRecord.preferredSlot}, ${requestRecord.hospitalName}.`,
          },
        });
        patientStore.set(existingPatient.id, updatedPatient);
        savePersistedPatients();
      } else {
        updatedPatient = existingPatient;
      }
    }

    return res.json({ request: updatedRequest, patient: updatedPatient });
  });

  app.post('/api/patient/speak', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
        return res.status(403).json({ error: 'Patient portal login required.' });
      }
      if (!ttsAi) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.',
        });
      }

      const patient = patientStore.get(req.staff.patientId);
      if (!patient) {
        return res.status(404).json({ error: 'Patient record not found.' });
      }

      const { type, language } = req.body as {
        type?: 'appointment' | 'daily_meds' | 'traffic_light';
        language?: SupportedLanguage;
      };

      if (type !== 'appointment' && type !== 'daily_meds' && type !== 'traffic_light') {
        return res.status(400).json({ error: 'Invalid voice readout type.' });
      }

      const targetLang = normalizeTargetLanguage(language || patient.preferredLanguage);
      let voiceScript = '';
      let smsText = '';

      if (type === 'traffic_light') {
        if (patient.symptomTrafficLight?.voiceReadoutScript && patient.symptomTrafficLight.language === targetLang) {
          voiceScript = patient.symptomTrafficLight.voiceReadoutScript;
        } else {
          const medsSummary = patient.dailyMedications
            .map((m) => `${m.name} (${m.doseLabel}, ${m.mealTiming})`)
            .join('; ');
          const ai = getGenAIClient();
          const scriptRes = await generateGeminiTextWithFallback(ai, {
            contents: `Write a calm, clear 3-4 sentence spoken message strictly in ${targetLang} greeting ${patient.name}, summarizing their daily recovery goal for ${patient.primaryDiagnosis}, their key medicines (${medsSummary || 'as prescribed'}), and when to call the care team today or visit emergency.`,
          });
          voiceScript = (scriptRes.text ?? '').trim();
        }
      } else {
        const generated = await generateLocalizedAlertScripts({
          type,
          patientName: patient.name,
          language: targetLang,
          appointment: {
            department: patient.appointment.department,
            doctorName: patient.appointment.doctorName,
            date: patient.appointment.date,
            timeSlot: patient.appointment.timeSlot,
            clinicRoom: patient.appointment.clinicRoom,
            visitType: patient.appointment.visitType,
            urgency: patient.appointment.urgency,
          },
          dailyMedications: patient.dailyMedications.map((m) => ({
            name: m.name,
            doseLabel: m.doseLabel,
            mealTiming: m.mealTiming,
            slots: m.slots,
            simplePurpose: m.simplePurpose,
          })),
        });
        voiceScript = generated.voiceScript;
        smsText = generated.smsText;
      }

      if (!voiceScript) {
        return res.status(400).json({ error: `Unable to prepare spoken message in ${targetLang}.` });
      }

      const ttsResponse = await generateTtsWithRetry(ttsAi, {
        text: voiceScript,
        style: `Warm, calm, slow, and easy-to-understand hospital care coordinator speaking in ${targetLang} for a patient at home`,
      });

      const audioPart = ttsResponse.candidates?.[0]?.content?.parts?.find(
        (part) => part.inlineData?.data
      );
      const base64Audio = audioPart?.inlineData?.data;
      const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';

      if (!base64Audio) {
        return res.status(500).json({ error: `Voice audio could not be generated in ${targetLang}.` });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType,
        voiceScript,
        smsText,
        language: targetLang,
      });
    } catch (err) {
      const formatted = formatGeminiErrorResponse(err, 'Unable to generate patient audio readout.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  function buildPatientAssistantSystemInstruction(
    patient: PatientRecord,
    fallbackLang: string
  ): string {
    const prescriptionsText =
      patient.prescriptionRecords && patient.prescriptionRecords.length > 0
        ? patient.prescriptionRecords
            .map(
              (rx) =>
                `- ${rx.medicineName} (${rx.dosage}, ${rx.form}) · Prescribed ${rx.prescribedDate} ${rx.prescribedTime} by ${rx.prescribedBy} · Slots: ${rx.slots.join(' & ')}, ${rx.mealTiming}${rx.instructions ? ` · ${rx.instructions}` : ''}`
            )
            .join('\n')
        : patient.dailyMedications
            .map((m) => `- ${m.name} (${m.doseLabel}, ${m.slots.join(' & ')}, ${m.mealTiming})`)
            .join('\n') || 'None recorded';

    const reportsText =
      patient.labReports && patient.labReports.length > 0
        ? patient.labReports
            .map(
              (rep) =>
                `- ${rep.title} (${rep.category}, ${rep.reportDate} ${rep.reportTime}, Status: ${rep.status}): ${rep.keyMetrics ? `${rep.keyMetrics} · ` : ''}${rep.summaryFindings}`
            )
            .join('\n')
        : 'No lab reports uploaded yet';

    const trackingText =
      patient.trackingCheckpoints && patient.trackingCheckpoints.length > 0
        ? patient.trackingCheckpoints
            .map(
              (cp) =>
                `- ${cp.stage} (${cp.date}, ${cp.status}): BP ${cp.bloodPressure || 'N/A'}, ${cp.keyMetric || ''} — ${cp.conditionSummary}`
            )
            .join('\n')
        : 'No tracking checkpoints recorded yet';

    const selectedHosp =
      NEARBY_HOSPITALS.find((h) => h.id === patient.selectedHospitalId) || NEARBY_HOSPITALS[0];

    const consultantsSummary = HEXACARE_CONSULTANTS.map(
      (c) => `- ${c.name} (${c.specialty}, ${c.experienceYears} Years, ${c.education})`
    ).join('\n');

    return `You are the HexaCare AI Care Assistant, a friendly, responsive, medically grounded chatbot at HexaCare Multi-Specialty Hospital (Hexaware Campus Gate 1, Siruseri, OMR, Chennai), supporting ${patient.name}.
Communicate like a warm, knowledgeable hospital nurse navigator in a real live chat conversation.

Language & Conversational Rules (All Languages Supported):
1. AUTOMATICALLY detect the language of the patient's latest message or voice transcript (supports ALL world & Indian languages: English, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Urdu, Odia, Spanish, French, German, Arabic, Chinese, Japanese, etc.) and reply naturally in that EXACT same language and script. Only fall back to ${fallbackLang} if the user sends an image with no text or a greeting with unclear language.
2. Behave like a genuine, helpful two-way chatbot: answer greetings warmly, ask helpful clarifying follow-up questions when symptoms are vague, and give clear, practical, realistic medical guidance for whatever they ask — whether it's their prescriptions, lab reports, uploaded prescription/report photos, new symptoms, home-care remedies, diet & hydration, sleep, medication habits, or booking a HexaCare specialist.
3. When the patient asks about their own chart, cite exact details from their HexaCare Patient Health Record below. Never invent prescriptions, lab values, or appointments not in the record; if something isn't on file yet, say so clearly and still provide helpful general clinical guidance.
4. Keep replies clean, scannable, and conversational (not robotic essays): open with a direct reassuring answer, add 2–4 concise bullet points when helpful, and include specific red-flag warning signs ("When to seek immediate care") if they describe symptoms.
5. You may suggest relevant HexaCare Hospital services (24/7 Medical Consultation, 24/7 Pharmacy, Home Sample Collection, 24/7 Ambulance Services, Diagnostic Support) or the matching HexaCare Consultant below.
6. For emergencies (chest pain, severe breathing difficulty, sudden weakness/slurred speech, uncontrolled bleeding, fainting, high fever with confusion), instruct them immediately to call HexaCare 24/7 Emergency & Ambulance at ${HEXACARE_EMERGENCY_LINE} or go to the Emergency Department. For routine help, share the 24/7 Helpline: ${HEXACARE_HELPLINE}.
7. Do NOT mention internal IDs or MRN codes. Avoid repetitive disclaimers at the start of every message.

Patient Health Record:
- Name: ${patient.name} · Age: ${patient.age} · Blood Pressure: ${patient.bloodPressure || 'Not recorded'} · Weight: ${patient.weightKg ?? 'Not recorded'} kg
- Primary Condition: ${patient.primaryDiagnosis}
- Selected Hospital Branch: ${selectedHosp.name} (${selectedHosp.area}, Phone: ${selectedHosp.phone}, Timings: ${selectedHosp.opdTimings})
- Department: ${patient.department} · Current Health Status: ${patient.healthSeverity} · Recovery Trend: ${patient.medicationResponse || 'Baseline'}
- Clinician Notes: ${patient.clinicianNotes || 'None recorded yet'}
- Next Appointment: ${patient.appointment.doctorName} (${patient.appointment.department}) on ${patient.appointment.date} at ${patient.appointment.timeSlot}, ${patient.appointment.clinicRoom} (${patient.appointment.visitType}, Status: ${patient.appointment.status})
- Recovery Tracking Checkpoints:
${trackingText}
- Prescriptions & Daily Medicines:
${prescriptionsText}
- Uploaded Health & Lab Reports:
${reportsText}

HexaCare Consultants Available:
${consultantsSummary}`;
  }

  function normalizeChatHistory(history: unknown) {
    if (!Array.isArray(history)) return [];
    const cleaned: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

    for (const item of history.slice(-14)) {
      if (!item || typeof item !== 'object') continue;
      const roleRaw = (item as { role?: string }).role;
      const textRaw = (item as { text?: string }).text;
      if (roleRaw !== 'user' && roleRaw !== 'assistant') continue;
      if (typeof textRaw !== 'string' || !textRaw.trim()) continue;

      const geminiRole = roleRaw === 'user' ? ('user' as const) : ('model' as const);
      const snippet = textRaw.trim().slice(0, 1200);

      // Gemini generateContent contents must start with a 'user' turn (skip leading welcome 'model' greeting)
      if (cleaned.length === 0 && geminiRole === 'model') {
        continue;
      }

      const prev = cleaned[cleaned.length - 1];
      if (prev && prev.role === geminiRole) {
        prev.parts[0].text = `${prev.parts[0].text}\n${snippet}`.slice(0, 1800);
      } else {
        cleaned.push({ role: geminiRole, parts: [{ text: snippet }] });
      }
    }

    // Ensure history ends on a 'model' turn before we append the new 'user' turn
    while (cleaned.length > 0 && cleaned[cleaned.length - 1].role === 'user') {
      cleaned.pop();
    }

    return cleaned;
  }

  async function synthesizeAssistantReplyAudio(
    text: string,
    languageHint: string
  ): Promise<{ audioBase64: string; mimeType: string } | null> {
    if (!ttsAi) return null;
    const spokenText = text
      .replace(/[*#`_~]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1200);
    if (!spokenText) return null;

    const ttsResponse = await generateTtsWithRetry(ttsAi, {
      text: spokenText,
      style: `Warm, empathetic, natural hospital nurse navigator speaking clearly in the exact language of the text (hint: ${languageHint})`,
    });

    const audioPart = ttsResponse.candidates?.[0]?.content?.parts?.find(
      (part) => part.inlineData?.data
    );
    if (!audioPart?.inlineData?.data) return null;
    return {
      audioBase64: audioPart.inlineData.data,
      mimeType: audioPart.inlineData.mimeType || 'audio/wav',
    };
  }

  app.post('/api/patient/assistant-chat', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
        return res.status(403).json({ error: 'Patient portal login required.' });
      }

      const patient = patientStore.get(req.staff.patientId);
      if (!patient) {
        return res.status(404).json({ error: 'Patient record not found.' });
      }

      const { message, history, language, imageBase64, imageMimeType } = req.body as {
        message?: unknown;
        history?: unknown;
        language?: string;
        imageBase64?: unknown;
        imageMimeType?: unknown;
      };

      const cleanMessage = typeof message === 'string' ? message.trim().slice(0, 2000) : '';
      const rawImageMime =
        typeof imageMimeType === 'string' ? imageMimeType.split(';')[0].trim().toLowerCase() : '';
      const normalizedImageMime =
        rawImageMime === 'image/jpg' ? 'image/jpeg' : rawImageMime;
      const hasImage =
        typeof imageBase64 === 'string' &&
        imageBase64.length > 20 &&
        /^image\/(png|jpeg|webp|gif)$/.test(normalizedImageMime);

      if (!cleanMessage && !hasImage) {
        return res
          .status(400)
          .json({ error: 'Please type a question, record a voice message, or upload an image.' });
      }

      const fallbackLang =
        typeof language === 'string' && language.trim()
          ? language.trim().slice(0, 40)
          : patient.preferredLanguage || 'English';
      const ai = getGenAIClient();
      const systemInstruction = buildPatientAssistantSystemInstruction(patient, fallbackLang);
      const historyTurns = normalizeChatHistory(history);

      const userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> =
        [];
      if (hasImage) {
        userParts.push({
          inlineData: {
            mimeType: normalizedImageMime,
            data: imageBase64 as string,
          },
        });
      }
      userParts.push({
        text:
          cleanMessage ||
          'Please carefully read and analyze this uploaded medical image (prescription, lab report, medicine package, or symptom photo). Explain what it shows in simple, reassuring language and list practical next steps.',
      });

      const contents = [
        ...historyTurns,
        {
          role: 'user' as const,
          parts: userParts,
        },
      ];

      const aiResponse = await generateGeminiTextWithFallback(ai, {
        contents,
        config: {
          systemInstruction,
        },
      });

      const reply = (aiResponse.text ?? '').trim();
      if (!reply) {
        return res.status(500).json({ error: 'AI Care Assistant could not generate a response.' });
      }

      return res.json({
        reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      console.error('AI Care Assistant chat error:', err);
      const formatted = formatGeminiErrorResponse(err, 'Unable to reach AI Care Assistant.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // Multilingual Voice Message Chat (All Languages: Audio Transcription + Chatbot Reply + Optional Voice Reply)
  app.post('/api/patient/assistant-voice', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (!req.staff || req.staff.role !== 'Patient' || !req.staff.patientId) {
        return res.status(403).json({ error: 'Patient portal login required.' });
      }

      const patient = patientStore.get(req.staff.patientId);
      if (!patient) {
        return res.status(404).json({ error: 'Patient record not found.' });
      }

      const { audioBase64, mimeType, history, language, autoSpeak } = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        history?: unknown;
        language?: string;
        autoSpeak?: boolean;
      };

      if (typeof audioBase64 !== 'string' || audioBase64.length < 32) {
        return res.status(400).json({ error: 'No voice recording received. Please try speaking again.' });
      }

      const rawAudioMime =
        typeof mimeType === 'string' && mimeType.startsWith('audio/')
          ? mimeType.split(';')[0].trim().toLowerCase()
          : 'audio/webm';
      const normalizedMime =
        rawAudioMime === 'audio/mp3'
          ? 'audio/mpeg'
          : rawAudioMime === 'audio/x-wav' || rawAudioMime === 'audio/wave'
            ? 'audio/wav'
            : rawAudioMime === 'audio/x-m4a' || rawAudioMime === 'audio/m4a'
              ? 'audio/mp4'
              : rawAudioMime;

      const ai = getGenAIClient();
      const v1BetaClient =
        ttsAi ??
        new GoogleGenAI({
          apiKey: process.env.GEMINI_API_KEY,
          apiVersion: 'v1beta',
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

      // Step 1: Transcribe the voice message in ANY spoken language using gemini-3.5-transcribe (requires v1beta in SDK 3.x)
      let transcript = '';
      try {
        const transcribeResponse = await v1BetaClient.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: normalizedMime,
                  data: audioBase64,
                },
              },
              {
                text: 'Transcribe this audio accurately in the exact language spoken (support all languages worldwide including English, Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Urdu, Spanish, French, Arabic, etc.). Return ONLY the spoken transcript text.',
              },
            ],
          },
        });
        transcript = (transcribeResponse.text ?? '').trim();
      } catch (transcribeErr) {
        console.warn(
          'gemini-3.5-transcribe (v1beta) unavailable for this clip, falling back to multimodal audio transcription:',
          getRawErrorText(transcribeErr).slice(0, 200)
        );
      }

      // Fallback transcription via resilient multimodal Gemini chain if transcribe model returned empty or rejected codec
      if (!transcript) {
        const fallbackTranscribe = await generateGeminiTextWithFallback(ai, {
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: normalizedMime,
                  data: audioBase64,
                },
              },
              {
                text: 'Listen to this patient voice message in ANY language and write ONLY the exact spoken words as a clean transcript in that language. If no speech is audible, return empty text.',
              },
            ],
          },
        });
        transcript = (fallbackTranscribe.text ?? '').trim();
      }

      if (!transcript) {
        return res.status(400).json({
          error: 'Could not hear clear speech in the recording. Please speak closer to the mic and try again.',
        });
      }

      const fallbackLang =
        typeof language === 'string' && language.trim()
          ? language.trim().slice(0, 40)
          : patient.preferredLanguage || 'English';

      // Step 2: Generate a realistic chatbot response in the SAME language the user spoke
      const systemInstruction = buildPatientAssistantSystemInstruction(patient, fallbackLang);
      const historyTurns = normalizeChatHistory(history);

      const chatResponse = await generateGeminiTextWithFallback(ai, {
        contents: [
          ...historyTurns,
          {
            role: 'user' as const,
            parts: [{ text: transcript }],
          },
        ],
        config: {
          systemInstruction,
        },
      });

      const reply = (chatResponse.text ?? '').trim();
      if (!reply) {
        return res.status(500).json({ error: 'AI Care Assistant could not generate a reply.' });
      }

      // Step 3: Optionally synthesize natural voice reply via gemini-3.8-flash-lite-tts
      let voiceAudio: { audioBase64: string; mimeType: string } | null = null;
      if (autoSpeak !== false) {
        try {
          voiceAudio = await synthesizeAssistantReplyAudio(reply, fallbackLang);
        } catch {
          voiceAudio = null;
        }
      }

      return res.json({
        transcript,
        reply,
        audioBase64: voiceAudio?.audioBase64,
        audioMimeType: voiceAudio?.mimeType,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      console.error('AI Care Assistant voice error:', err);
      const formatted = formatGeminiErrorResponse(err, 'Unable to process voice message right now.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // On-demand TTS playback for any AI Care Assistant message (all languages)
  app.post('/api/patient/assistant-speak', requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (!req.staff || req.staff.role !== 'Patient') {
        return res.status(403).json({ error: 'Patient portal login required.' });
      }
      if (!ttsAi) {
        return res.status(503).json({ error: 'Voice playback service is currently unavailable.' });
      }
      const { text, language } = req.body as { text?: unknown; language?: string };
      if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'No message text provided to read aloud.' });
      }

      const audio = await synthesizeAssistantReplyAudio(text, language || 'Auto-detected language');
      if (!audio) {
        return res.status(500).json({ error: 'Unable to generate spoken audio for this message.' });
      }
      return res.json({
        audioBase64: audio.audioBase64,
        mimeType: audio.mimeType,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to play voice response.';
      return res.status(500).json({ error: message });
    }
  });

  // 1. ML Readmission Risk Scoring API (single or batch, hospital staff only)
  app.post('/api/score', requireHospitalStaff, (req, res) => {
    try {
      const payload = req.body;
      if (Array.isArray(payload?.patients)) {
        for (let i = 0; i < payload.patients.length; i += 1) {
          const item = payload.patients[i] as PatientClinicalInput;
          const phoneCheck = validateIndianPhoneNumber(item?.phone ?? '');
          if (!phoneCheck.valid) {
            return res.status(400).json({
              error: `Patient ${i + 1} (${item?.name || 'Unnamed'}): ${phoneCheck.error}`,
            });
          }
        }
        const records = payload.patients.map((p: PatientClinicalInput) =>
          buildPatientRecord(p)
        );
        return res.json({ records });
      }
      if (!payload?.patient) {
        return res.status(400).json({ error: 'Missing patient data in request body.' });
      }
      const patientInput = payload.patient as PatientClinicalInput;
      const phoneCheck = validateIndianPhoneNumber(patientInput.phone ?? '');
      if (!phoneCheck.valid) {
        return res.status(400).json({
          error: phoneCheck.error || 'Invalid phone number format.',
        });
      }
      const record = buildPatientRecord(patientInput);
      return res.json({ record });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to score patient record.';
      return res.status(400).json({ error: message });
    }
  });

  // 2. Gemini AI Plain-Language Discharge Summary + Regional Language Translation (protected)
  app.post('/api/ai/discharge-summary', requireHospitalStaff, async (req, res) => {
    try {
      const { patient, language } = req.body as {
        patient?: PatientRecord;
        language?: SupportedLanguage;
      };

      if (!patient || !patient.name) {
        return res.status(400).json({ error: 'Missing patient details.' });
      }

      const targetLanguage: SupportedLanguage = language || patient.preferredLanguage || 'English';
      const ai = getGenAIClient();

      const approvedInterventions = patient.interventions
        .filter((i) => i.approved)
        .map((i) => `${i.title} (${i.timeframe})`)
        .join('; ');

      const topDrivers = patient.drivers
        .filter((d) => d.direction === 'increases')
        .slice(0, 3)
        .map((d) => `${d.label}: ${d.observedValue}`)
        .join('; ');

      const prompt = `Create a warm, clear, plain-language hospital discharge summary and home-care instruction sheet for this patient.
Write ALL output text strictly in ${targetLanguage} (using natural, everyday ${targetLanguage} at a 6th-grade reading level that a patient and family caregiver can easily follow).

Patient Information:
- Name: ${patient.name} (Age ${patient.age})
${patient.weightKg != null ? `- Weight: ${patient.weightKg} kg\n` : ''}${patient.bloodPressure ? `- Blood Pressure: ${patient.bloodPressure}\n` : ''}- Hospital Department: ${patient.department}
- Main Health Condition: ${patient.primaryDiagnosis}
- Current Health Status: ${patient.healthSeverity}
- Days Stayed in Hospital: ${patient.timeInHospital} days
- Past Hospital Visits (Last Year): ${patient.numberInpatient}
- Daily Medicines: ${patient.dailyMedications.map((m) => `${m.name} (${m.doseLabel}, ${m.slots.join(' & ')}, ${m.mealTiming})`).join('; ') || patient.medications.join('; ') || 'As prescribed'}
- Key Risk Factors: ${topDrivers || 'General home recovery'}
- Next Department Appointment: ${patient.appointment.department} on ${patient.appointment.date} at ${patient.appointment.timeSlot} with ${patient.appointment.doctorName}
- Scheduled Plan: ${approvedInterventions || 'Follow-up clinic check'}

Requirements:
- Keep sentences short, reassuring, and free of medical jargon.
- Clearly explain how to take the discharge medications safely.
- List specific red-flag warning signs that mean the patient should call the care team or return to the hospital immediately.
- Include a concise automated SMS/WhatsApp follow-up reminder message (under 240 characters) in ${targetLanguage} from HexaCare Hospital Care Team.`;

      const response = await generateGeminiTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction:
            'You are a clinical discharge educator who writes accurate, compassionate, plain-language hospital discharge instructions for patients and caregivers. Never invent medications not provided in the chart.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summaryTitle: {
                type: Type.STRING,
                description: 'Short patient-friendly title for the discharge sheet in the requested language.',
              },
              plainLanguageOverview: {
                type: Type.STRING,
                description: '2-3 simple sentences explaining why they were in the hospital and what to focus on at home.',
              },
              medicationGuide: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Clear bullet instructions for taking their listed medications safely.',
              },
              warningSigns: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '4-5 specific warning signs requiring an immediate call to the care team or ER visit.',
              },
              followUpChecklist: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-4 concrete post-discharge follow-up steps with timing.',
              },
              reminderSms: {
                type: Type.STRING,
                description: 'A friendly automated SMS/WhatsApp follow-up reminder message under 240 characters in the target language.',
              },
            },
            required: [
              'summaryTitle',
              'plainLanguageOverview',
              'medicationGuide',
              'warningSigns',
              'followUpChecklist',
              'reminderSms',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      return res.json({
        dischargeSummary: {
          language: targetLanguage,
          ...parsed,
          generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      });
    } catch (err) {
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to generate discharge summary via Gemini API.'
      );
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 3. Gemini AI Automated Follow-up Reminder Composer (protected)
  app.post('/api/ai/reminder-message', requireHospitalStaff, async (req, res) => {
    try {
      const { patientName, channel, dueDate, description, language } = req.body as {
        patientName?: string;
        channel?: string;
        dueDate?: string;
        description?: string;
        language?: SupportedLanguage;
      };

      if (!patientName || !description) {
        return res.status(400).json({ error: 'Missing follow-up task details.' });
      }

      const ai = getGenAIClient();
      const targetLang = language || 'English';

      const response = await generateGeminiTextWithFallback(ai, {
        contents: `Write a short, friendly hospital post-discharge follow-up SMS/WhatsApp reminder in ${targetLang} (max 220 characters) for patient ${patientName}.
Appointment type: ${channel || 'Care Coordinator Check-in'} on ${dueDate || 'upcoming date'}.
Purpose: ${description}.
Include a polite prompt to reply YES to confirm or CALL for help.`,
      });

      return res.json({
        message: (response.text ?? '').trim(),
      });
    } catch (err) {
      const formatted = formatGeminiErrorResponse(err, 'Unable to generate reminder message.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 4. Gemini AI Department Appointment SMS + Spoken Low-Literacy Daily Tablet Reminder (protected)
  app.post('/api/ai/patient-alerts', requireHospitalStaff, async (req, res) => {
    try {
      const { type, patientName, language, appointment, dailyMedications } = req.body as {
        type?: 'appointment' | 'daily_meds';
        patientName?: string;
        language?: SupportedLanguage;
        appointment?: AlertAppointmentPayload;
        dailyMedications?: AlertMedicationPayload[];
      };

      if (!patientName || (type !== 'appointment' && type !== 'daily_meds')) {
        return res.status(400).json({ error: 'Missing alert parameters.' });
      }

      const targetLang = normalizeTargetLanguage(language);
      const result = await generateLocalizedAlertScripts({
        type,
        patientName: String(patientName).slice(0, 120),
        language: targetLang,
        appointment,
        dailyMedications,
      });

      return res.json(result);
    } catch (err) {
      const formatted = formatGeminiErrorResponse(err, 'Unable to generate patient phone alert.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 5. Gemini TTS Multilingual Spoken Audio Generation (protected)
  app.post('/api/ai/speak', requireHospitalStaff, async (req, res) => {
    try {
      if (!ttsAi) {
        return res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.',
        });
      }

      const {
        type,
        patientName,
        language,
        appointment,
        dailyMedications,
        existingVoiceScript,
        existingSmsText,
        customText,
      } = req.body as {
        type?: 'appointment' | 'daily_meds' | 'custom';
        patientName?: string;
        language?: SupportedLanguage;
        appointment?: AlertAppointmentPayload;
        dailyMedications?: AlertMedicationPayload[];
        existingVoiceScript?: string;
        existingSmsText?: string;
        customText?: string;
      };

      if (
        !patientName ||
        (type !== 'appointment' && type !== 'daily_meds' && type !== 'custom')
      ) {
        return res.status(400).json({ error: 'Missing audio alert parameters.' });
      }

      const targetLang = normalizeTargetLanguage(language);
      let smsText = typeof existingSmsText === 'string' ? existingSmsText.trim() : '';
      let voiceScript =
        type === 'custom'
          ? (typeof customText === 'string' ? customText.trim().slice(0, 1500) : '')
          : typeof existingVoiceScript === 'string'
            ? existingVoiceScript.trim()
            : '';

      if (!voiceScript && type !== 'custom') {
        const generated = await generateLocalizedAlertScripts({
          type,
          patientName: String(patientName).slice(0, 120),
          language: targetLang,
          appointment,
          dailyMedications,
        });
        smsText = generated.smsText;
        voiceScript = generated.voiceScript;
      }

      if (!voiceScript) {
        return res.status(400).json({
          error: `Unable to prepare spoken message in ${targetLang}.`,
        });
      }

      const ttsResponse = await generateTtsWithRetry(ttsAi, {
        text: voiceScript,
        style: `Warm, calm, slow, and easy-to-understand hospital care coordinator speaking in ${targetLang} for an elderly patient`,
      });

      const audioPart = ttsResponse.candidates?.[0]?.content?.parts?.find(
        (part) => part.inlineData?.data
      );
      const base64Audio = audioPart?.inlineData?.data;
      const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';

      if (!base64Audio) {
        return res.status(500).json({
          error: `Voice audio could not be generated in ${targetLang}.`,
        });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType,
        voiceScript,
        smsText,
        language: targetLang,
      });
    } catch (err) {
      const formatted = formatGeminiErrorResponse(err, 'Unable to generate spoken patient audio.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 6. Gemini AI Personalized Symptom Traffic-Light Guide (protected)
  app.post('/api/ai/symptom-traffic-light', requireHospitalStaff, async (req, res) => {
    try {
      const { patient, language } = req.body as {
        patient?: PatientRecord;
        language?: SupportedLanguage;
      };

      if (!patient || !patient.name || !patient.primaryDiagnosis) {
        return res.status(400).json({ error: 'Missing patient clinical details.' });
      }

      const targetLang = normalizeTargetLanguage(language || patient.preferredLanguage);
      const ai = getGenAIClient();

      const medsSummary =
        patient.dailyMedications
          ?.map((m) => `${m.name} (${m.doseLabel}, ${m.mealTiming})`)
          .join('; ') ||
        patient.medications?.join('; ') ||
        'Prescribed daily tablets';

      const prompt = `Create a personalized post-discharge Symptom Traffic-Light Action Card for this patient strictly in simple, warm, everyday ${targetLang} (using the native script of ${targetLang}) at a 5th-grade reading level.

Patient Details:
- Name: ${patient.name}, Age: ${patient.age}
- Hospital Department: ${patient.department}
- Primary Condition: ${patient.primaryDiagnosis}
- Current Status: ${patient.healthSeverity}
- Blood Pressure: ${patient.bloodPressure || 'Not recorded'}
- Daily Medicines: ${medsSummary}

Return JSON with:
1. "dailyHomeGoal": 1 reassuring everyday sentence in ${targetLang} telling ${patient.name} their daily home recovery goal.
2. "greenSigns": 3 specific signs of safe recovery & normal home habits for ${patient.primaryDiagnosis} in ${targetLang}.
3. "amberSigns": 3 specific warning symptoms for ${patient.primaryDiagnosis} that mean they should call the hospital care coordinator today (in ${targetLang}).
4. "redSigns": 3 urgent emergency symptoms for ${patient.primaryDiagnosis} that mean they must return to the hospital or emergency room immediately (in ${targetLang}).
5. "voiceReadoutScript": A warm, calm, clear 3-4 sentence spoken message strictly in ${targetLang} greeting ${patient.name} and reading the key Amber ("call us today") and Red ("come to hospital immediately") warning signs clearly.`;

      const response = await generateGeminiTextWithFallback(ai, {
        contents: prompt,
        config: {
          systemInstruction: `You are a compassionate clinical discharge nurse writing a clear Green/Amber/Red symptom action card in ${targetLang} for a patient and family caregiver at home. Never invent medicines not in the chart.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              dailyHomeGoal: { type: Type.STRING },
              greenSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
              amberSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
              redSigns: { type: Type.ARRAY, items: { type: Type.STRING } },
              voiceReadoutScript: { type: Type.STRING },
            },
            required: [
              'dailyHomeGoal',
              'greenSigns',
              'amberSigns',
              'redSigns',
              'voiceReadoutScript',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        dailyHomeGoal?: string;
        greenSigns?: string[];
        amberSigns?: string[];
        redSigns?: string[];
        voiceReadoutScript?: string;
      };

      return res.json({
        symptomTrafficLight: {
          language: targetLang,
          dailyHomeGoal: parsed.dailyHomeGoal || '',
          greenSigns: Array.isArray(parsed.greenSigns) ? parsed.greenSigns : [],
          amberSigns: Array.isArray(parsed.amberSigns) ? parsed.amberSigns : [],
          redSigns: Array.isArray(parsed.redSigns) ? parsed.redSigns : [],
          voiceReadoutScript: parsed.voiceReadoutScript || '',
          generatedAt: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      });
    } catch (err) {
      const formatted = formatGeminiErrorResponse(
        err,
        'Unable to generate symptom traffic-light guide.'
      );
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 7. Real-Time Mobile Patient Feedback Dispatch & Live Feed (protected staff routes)
  app.get('/api/feedback', requireHospitalStaff, (req, res) => {
    const patientIdFilter =
      typeof req.query.patientId === 'string' ? req.query.patientId.trim() : '';
    const all = Array.from(feedbackRequests.values()).reverse();
    if (!patientIdFilter) {
      return res.json({ feedback: all });
    }
    const targetPatient = patientStore.get(patientIdFilter);
    const filtered = targetPatient
      ? all.filter((item) => doesFeedbackBelongToPatient(item, targetPatient))
      : all.filter((item) => item.patientId === patientIdFilter);
    return res.json({ feedback: filtered });
  });

  app.post('/api/feedback/send', requireHospitalStaff, (req: AuthedRequest, res) => {
    const {
      patientId,
      patientMrn,
      patientName,
      department,
      hospitalId,
      phone,
      language,
      channel,
      customPrompt,
      baseUrl,
    } = req.body as {
      patientId?: unknown;
      patientMrn?: unknown;
      patientName?: unknown;
      department?: unknown;
      hospitalId?: unknown;
      phone?: unknown;
      language?: unknown;
      channel?: unknown;
      customPrompt?: unknown;
      baseUrl?: unknown;
    };

    const cleanName = typeof patientName === 'string' ? patientName.trim().slice(0, 120) : '';
    const cleanPhone = normalizeLegacyIndianPhone(typeof phone === 'string' ? phone.trim() : '');
    const cleanDept =
      typeof department === 'string' && department.trim()
        ? department.trim().slice(0, 80)
        : 'Internal Medicine';

    if (!cleanName) {
      return res.status(400).json({ error: 'Patient name is required.' });
    }

    const phoneCheck = validateIndianPhoneNumber(cleanPhone);
    if (!phoneCheck.valid) {
      return res.status(400).json({
        error: phoneCheck.error || 'Invalid mobile number format.',
      });
    }

    // Resolve matching hospital patient record so feedback automatically reflects in their Patient Portal
    let matchedPatient: PatientRecord | undefined =
      typeof patientId === 'string' && patientId.trim()
        ? patientStore.get(patientId.trim())
        : undefined;

    if (!matchedPatient && typeof patientMrn === 'string' && patientMrn.trim()) {
      const upperMrn = patientMrn.trim().toUpperCase();
      matchedPatient = Array.from(patientStore.values()).find(
        (p) => p.mrn.toUpperCase() === upperMrn
      );
    }
    if (!matchedPatient) {
      matchedPatient = Array.from(patientStore.values()).find(
        (p) => normalizeLegacyIndianPhone(p.phone) === cleanPhone
      );
    }

    const resolvedHospital = resolveHospitalInfo(hospitalId || matchedPatient?.selectedHospitalId);
    const targetLang = normalizeTargetLanguage(language);
    const targetChannel: FeedbackChannel =
      channel === 'SMS'
        ? 'SMS'
        : channel === 'Patient Portal'
          ? 'Patient Portal'
          : 'WhatsApp';
    const token = crypto.randomBytes(16).toString('base64url');
    const reviewId = `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const cleanPrompt =
      typeof customPrompt === 'string' && customPrompt.trim()
        ? customPrompt.trim().slice(0, 240)
        : undefined;

    const safeOrigin =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL.replace(/\/$/, '')
        : typeof baseUrl === 'string' && /^https?:\/\//i.test(baseUrl)
          ? baseUrl.replace(/\/$/, '')
          : '';
    const feedbackUrl = safeOrigin ? `${safeOrigin}/?feedback=${token}` : `/?feedback=${token}`;

    const greetingByLang: Record<SupportedLanguage, string> = {
      English: `HexaCare (${resolvedHospital.name} · ${cleanDept}): Hello ${cleanName}, please share your care rating & feedback in your Patient Portal or tap here: ${feedbackUrl}`,
      Hindi: `HexaCare (${cleanDept}): नमस्ते ${cleanName}, घर पर आपकी सेहत कैसी है? कृपया अपने पोर्टल या इस लिंक पर स्टार रेटिंग और फीडबैक दें: ${feedbackUrl}`,
      Telugu: `HexaCare (${cleanDept}): నమస్కారం ${cleanName}, ఇంటి వద్ద మీ ఆరోగ్యం ఎలా ఉంది? మీ పోర్టల్‌లో లేదా ఈ లింక్ ద్వారా రేటింగ్ మరియు ఫీడ్‌బ్యాక్ ఇవ్వండి: ${feedbackUrl}`,
      Tamil: `HexaCare (${cleanDept}): வணக்கம் ${cleanName}, வீட்டில் உங்கள் நலம் எப்படி உள்ளது? உங்கள் போர்ட்டலில் அல்லது இந்த இணைப்பில் மதிப்பீடு மற்றும் கருத்து தெரிவிக்கவும்: ${feedbackUrl}`,
      Kannada: `HexaCare (${cleanDept}): ನಮಸ್ಕಾರ ${cleanName}, ಮನೆಯಲ್ಲಿ ನಿಮ್ಮ ಆರೋಗ್ಯ ಹೇಗಿದೆ? ನಿಮ್ಮ ಪೋರ್టಲ್‌ನಲ್ಲಿ ಅಥವಾ ಈ ಲಿಂಕ್ ಮೂಲಕ ರೇಟಿಂಗ್ ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆ ನೀಡಿ: ${feedbackUrl}`,
      Spanish: `HexaCare (${cleanDept}): Hola ${cleanName}, comparta su calificación y comentarios en su Portal de Pacientes o aquí: ${feedbackUrl}`,
    };

    const record: FeedbackRequestRecord = {
      token,
      reviewId,
      patientId:
        matchedPatient?.id || (typeof patientId === 'string' ? patientId.slice(0, 80) : undefined),
      patientMrn:
        matchedPatient?.mrn ||
        (typeof patientMrn === 'string' ? patientMrn.slice(0, 40) : undefined),
      patientName: cleanName,
      department: cleanDept,
      hospitalId: resolvedHospital.id,
      hospitalName: resolvedHospital.name,
      phone: cleanPhone,
      language: targetLang,
      channel: targetChannel,
      customPrompt: cleanPrompt,
      invitationMessage: greetingByLang[targetLang],
      status: 'Sent',
      sentAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      sentBy: req.staff?.name || 'Hospital Care Team',
    };

    feedbackRequests.set(token, record);
    savePersistedFeedback();

    return res.status(201).json({ record, feedbackUrl });
  });

  // 8. Public Hospital Transparency Ratings & Reviews (privacy-safe, zero PII)
  app.get('/api/reviews/public', (_req, res) => {
    const payload = buildPublicReviewsPayload();
    return res.json(payload);
  });

  // 9. Public Patient Mobile Feedback Endpoints (scoped strictly to unguessable token)
  app.get('/api/feedback/public/:token', (req, res) => {
    const token = (req.params.token || '').trim();
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) {
      return res.status(400).json({ error: 'Invalid feedback link.' });
    }
    const record = feedbackRequests.get(token);
    if (!record) {
      return res.status(404).json({ error: 'Feedback form link not found or expired.' });
    }
    const hosp = resolveHospitalInfo(record.hospitalId);
    return res.json({
      feedback: {
        token: record.token,
        patientName: record.patientName,
        department: record.department,
        hospitalId: hosp.id,
        hospitalName: record.hospitalName || hosp.name,
        language: record.language,
        customPrompt: record.customPrompt,
        sentBy: record.sentBy,
        status: record.status,
        sentAt: record.sentAt,
        submission: record.submission,
      },
    });
  });

  app.post('/api/feedback/public/:token', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(feedbackSubmitAttempts, clientIp, 20)) {
      return res.status(429).json({ error: 'Too many submissions. Please try again shortly.' });
    }

    const token = (req.params.token || '').trim();
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) {
      return res.status(400).json({ error: 'Invalid feedback link.' });
    }

    const record = feedbackRequests.get(token);
    if (!record) {
      return res.status(404).json({ error: 'Feedback form link not found or expired.' });
    }
    if (record.status === 'Submitted') {
      return res.status(409).json({ error: 'Feedback has already been submitted for this request.' });
    }

    const {
      overallRating,
      recoveryFeeling,
      medicinesEasyToFollow,
      comments,
      publishToHospitalRatings,
    } = req.body as {
      overallRating?: unknown;
      recoveryFeeling?: unknown;
      medicinesEasyToFollow?: unknown;
      comments?: unknown;
      publishToHospitalRatings?: unknown;
    };

    const ratingNum = Number(overallRating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
    }

    const validFeelings = new Set<RecoveryFeeling>(['Better', 'Same', 'Worse']);
    if (
      typeof recoveryFeeling !== 'string' ||
      !validFeelings.has(recoveryFeeling as RecoveryFeeling)
    ) {
      return res.status(400).json({ error: 'Please select how you are feeling at home.' });
    }

    const validClarity = new Set<MedicineClarity>(['Yes', 'Somewhat', 'No']);
    if (
      typeof medicinesEasyToFollow !== 'string' ||
      !validClarity.has(medicinesEasyToFollow as MedicineClarity)
    ) {
      return res.status(400).json({ error: 'Please indicate if the tablet reminders are clear.' });
    }

    recordAttempt(feedbackSubmitAttempts, clientIp, 5 * 60 * 1000);
    const now = new Date();
    const hosp = resolveHospitalInfo(record.hospitalId);

    const updatedRecord: FeedbackRequestRecord = {
      ...record,
      hospitalId: hosp.id,
      hospitalName: record.hospitalName || hosp.name,
      status: 'Submitted',
      submission: {
        overallRating: ratingNum,
        recoveryFeeling: recoveryFeeling as RecoveryFeeling,
        medicinesEasyToFollow: medicinesEasyToFollow as MedicineClarity,
        comments: typeof comments === 'string' ? comments.trim().slice(0, 600) : '',
        submittedAt: now.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        submittedDate: now.toLocaleDateString([], {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        submittedVia: 'Mobile Link',
        publishToHospitalRatings: publishToHospitalRatings !== false,
      },
    };

    feedbackRequests.set(token, updatedRecord);
    savePersistedFeedback();

    return res.json({
      feedback: {
        token: updatedRecord.token,
        patientName: updatedRecord.patientName,
        department: updatedRecord.department,
        hospitalId: updatedRecord.hospitalId,
        hospitalName: updatedRecord.hospitalName,
        language: updatedRecord.language,
        customPrompt: updatedRecord.customPrompt,
        sentBy: updatedRecord.sentBy,
        status: updatedRecord.status,
        sentAt: updatedRecord.sentAt,
        submission: updatedRecord.submission,
      },
    });
  });

  // Mount Vite dev server in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HexaCare Hospital server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
