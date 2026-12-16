import type { StaffRole } from '@prisma/client';

/**
 * Server-side role policy. Keep the role capabilities aligned with the client
 * matrix in client/src/lib/rbac.ts; the server is the source of truth once
 * business APIs replace localStorage.
 */
export type BranchScopeMode = 'all_branches' | 'assigned_branch';

export interface RolePolicy {
  label: string;
  tier: number;
  tierName: string;
  landingRoute: string;
  branchScope: BranchScopeMode;
  canSwitchBranch: boolean;
  canViewClinicalNotes: boolean;
  canViewBilling: boolean;
  canViewQueuePaymentDots: boolean;
  canViewAuditLogs: boolean;
  maxDiscountPct: number;
  maxDiscountAmount: number;
  canApproveCredit: boolean;
  canApproveRefund: boolean;
  canSignEmr: boolean;
  canSignAdverseDischarge: boolean;
  allowedRoutes: string[];
  dataScopeLabel: string;
}

export type Capability =
  | 'canSwitchBranch'
  | 'canViewClinicalNotes'
  | 'canViewBilling'
  | 'canViewQueuePaymentDots'
  | 'canViewAuditLogs'
  | 'canApproveCredit'
  | 'canApproveRefund'
  | 'canSignEmr'
  | 'canSignAdverseDischarge';

export const ROLE_POLICIES: Record<StaffRole, RolePolicy> = {
  super_admin: {
    label: 'Super Admin / Owner',
    tier: 1,
    tierName: 'Tier 1 — Organization Top',
    landingRoute: '/dashboard',
    branchScope: 'all_branches',
    canSwitchBranch: true,
    canViewClinicalNotes: true,
    canViewBilling: true,
    canViewQueuePaymentDots: true,
    canViewAuditLogs: true,
    maxDiscountPct: 100,
    maxDiscountAmount: 999999,
    canApproveCredit: true,
    canApproveRefund: true,
    canSignEmr: false,
    canSignAdverseDischarge: false,
    allowedRoutes: [
      '/dashboard',
      '/op-registration',
      '/appointments',
      '/token-queue',
      '/patients',
      '/follow-up',
      '/nursing/vitals',
      '/nursing/med-admin',
      '/nursing/advice',
      '/nursing/procedures',
      '/nursing/observation',
      '/doctor-emr',
      '/laboratory',
      '/pharmacy',
      '/billing',
      '/reports',
      '/settings',
    ],
    dataScopeLabel: 'ALL Clinic Data (Doctors, Nurses, Reception, Pharmacy, Lab, Billing)',
  },
  branch_manager: {
    label: 'Branch Manager / Medical Director',
    tier: 2,
    tierName: 'Tier 2 — Branch Head',
    landingRoute: '/dashboard',
    branchScope: 'assigned_branch',
    canSwitchBranch: false,
    canViewClinicalNotes: true,
    canViewBilling: true,
    canViewQueuePaymentDots: true,
    canViewAuditLogs: true,
    maxDiscountPct: 50,
    maxDiscountAmount: 10000,
    canApproveCredit: true,
    canApproveRefund: true,
    canSignEmr: false,
    canSignAdverseDischarge: false,
    allowedRoutes: [
      '/dashboard',
      '/op-registration',
      '/appointments',
      '/token-queue',
      '/patients',
      '/follow-up',
      '/nursing/vitals',
      '/nursing/med-admin',
      '/nursing/advice',
      '/nursing/procedures',
      '/nursing/observation',
      '/billing',
      '/reports',
      '/settings',
    ],
    dataScopeLabel: 'ALL Clinic Data',
  },
  doctor: {
    label: 'Doctor (Consultant)',
    tier: 3,
    tierName: 'Tier 3 — Clinical Authority',
    landingRoute: '/doctor-emr',
    branchScope: 'assigned_branch',
    canSwitchBranch: false,
    canViewClinicalNotes: true,
    canViewBilling: false,
    canViewQueuePaymentDots: false,
    canViewAuditLogs: false,
    maxDiscountPct: 20,
    maxDiscountAmount: 500,
    canApproveCredit: false,
    canApproveRefund: false,
    canSignEmr: true,
    canSignAdverseDischarge: true,
    allowedRoutes: [
      '/doctor-emr',
      '/patients',
      '/appointments',
      '/token-queue',
      '/nursing/vitals',
      '/nursing/med-admin',
      '/nursing/advice',
      '/nursing/observation',
      '/laboratory',
      '/follow-up',
    ],
    dataScopeLabel: 'My Doctor Queue & Clinical Records',
  },
  nurse: {
    label: 'Staff Nurse (RN)',
    tier: 4,
    tierName: 'Tier 4 — Nursing Station',
    landingRoute: '/nursing/vitals',
    branchScope: 'assigned_branch',
    canSwitchBranch: false,
    canViewClinicalNotes: true,
    canViewBilling: false,
    canViewQueuePaymentDots: false,
    canViewAuditLogs: false,
    maxDiscountPct: 0,
    maxDiscountAmount: 0,
    canApproveCredit: false,
    canApproveRefund: false,
    canSignEmr: false,
    canSignAdverseDischarge: false,
    allowedRoutes: [
      '/nursing/vitals',
      '/nursing/med-admin',
      '/nursing/advice',
      '/nursing/procedures',
      '/nursing/observation',
      '/token-queue',
      '/patients',
      '/follow-up',
    ],
    dataScopeLabel: 'My Assigned Nursing Patients Only',
  },
  receptionist: {
    label: 'Receptionist / Front Desk',
    tier: 4,
    tierName: 'Tier 4 — Front Office',
    landingRoute: '/op-registration',
    branchScope: 'assigned_branch',
    canSwitchBranch: false,
    canViewClinicalNotes: false,
    canViewBilling: true,
    canViewQueuePaymentDots: true,
    canViewAuditLogs: false,
    maxDiscountPct: 10,
    maxDiscountAmount: 100,
    canApproveCredit: false,
    canApproveRefund: false,
    canSignEmr: false,
    canSignAdverseDischarge: false,
    allowedRoutes: [
      '/dashboard',
      '/op-registration',
      '/appointments',
      '/token-queue',
      '/patients',
      '/follow-up',
      '/billing',
    ],
    dataScopeLabel: 'All Clinic Patients & Front Desk Queue',
  },
  cashier: {
    label: 'Billing Cashier',
    tier: 4,
    tierName: 'Tier 4 — Billing Counter',
    landingRoute: '/billing',
    branchScope: 'assigned_branch',
    canSwitchBranch: false,
    canViewClinicalNotes: false,
    canViewBilling: true,
    canViewQueuePaymentDots: true,
    canViewAuditLogs: false,
    maxDiscountPct: 10,
    maxDiscountAmount: 200,
    canApproveCredit: false,
    canApproveRefund: false,
    canSignEmr: false,
    canSignAdverseDischarge: false,
    allowedRoutes: ['/billing', '/token-queue', '/patients', '/reports'],
    dataScopeLabel: 'All Billing Checkout Accounts',
  },
  lab_tech: {
    label: 'Lab Technician',
    tier: 4,
    tierName: 'Tier 4 — Laboratory',
    landingRoute: '/laboratory',
    branchScope: 'assigned_branch',
    canSwitchBranch: false,
    canViewClinicalNotes: false,
    canViewBilling: false,
    canViewQueuePaymentDots: false,
    canViewAuditLogs: false,
    maxDiscountPct: 0,
    maxDiscountAmount: 0,
    canApproveCredit: false,
    canApproveRefund: false,
    canSignEmr: false,
    canSignAdverseDischarge: false,
    allowedRoutes: ['/laboratory', '/token-queue', '/patients', '/follow-up'],
    dataScopeLabel: 'Laboratory Orders & Reports',
  },
  pharmacist: {
    label: 'Pharmacist',
    tier: 4,
    tierName: 'Tier 4 — Pharmacy',
    landingRoute: '/pharmacy',
    branchScope: 'assigned_branch',
    canSwitchBranch: false,
    canViewClinicalNotes: false,
    canViewBilling: false,
    canViewQueuePaymentDots: false,
    canViewAuditLogs: false,
    maxDiscountPct: 0,
    maxDiscountAmount: 0,
    canApproveCredit: false,
    canApproveRefund: false,
    canSignEmr: false,
    canSignAdverseDischarge: false,
    allowedRoutes: ['/pharmacy', '/token-queue', '/patients', '/follow-up'],
    dataScopeLabel: 'Pharmacy Prescriptions & Refills',
  },
  coordinator: {
    label: 'Care Coordinator',
    tier: 4,
    tierName: 'Tier 4 — Outreach & Retention',
    landingRoute: '/follow-up',
    branchScope: 'assigned_branch',
    canSwitchBranch: false,
    canViewClinicalNotes: false,
    canViewBilling: false,
    canViewQueuePaymentDots: false,
    canViewAuditLogs: false,
    maxDiscountPct: 0,
    maxDiscountAmount: 0,
    canApproveCredit: false,
    canApproveRefund: false,
    canSignEmr: false,
    canSignAdverseDischarge: false,
    allowedRoutes: ['/follow-up', '/appointments', '/patients'],
    dataScopeLabel: 'Outreach, Reminders & Feedback',
  },
};

export function hasCapability(role: StaffRole, capability: Capability): boolean {
  return ROLE_POLICIES[role][capability];
}
