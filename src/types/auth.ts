export type PortalRoleTab = 'patient' | 'doctor' | 'nurse_staff';

export type StaffRole =
  | 'Patient'
  | 'Physician / Doctor'
  | 'Care Coordinator'
  | 'Discharge Nurse'
  | 'Department Admin';

export interface StaffProfile {
  staffId: string;
  name: string;
  role: StaffRole;
  portalType?: PortalRoleTab;
  department: string;
  signedInAt: string;
  patientId?: string;
  patientMrn?: string;
  phone?: string;
}

export interface AuthStatusResponse {
  hasRegisteredAccounts: boolean;
  usesEnvPasscode: boolean;
}
