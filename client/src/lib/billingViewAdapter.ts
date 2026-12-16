import type { Invoice, Patient, Visit, StaffUser } from '../types/clinic';
import { computeInvoiceTotals } from './billingUtils';
import React from 'react';

export interface BillingUIPatient {
  id: number;
  token: string;
  name: string;
  opId: string;
  visitId: string;
  age: number;
  sex: 'M' | 'F';
  genderFull: string;
  phone: string;
  avatar: string;
  visitType: string;
  consultedDoctor: string;
  departments: string[];
  visitStatus: string;
  visitDate: string;
  charges: {
    reg: number | null;
    doctor: number | null;
    lab: number | null;
    proc: number | null;
    nursing: number | null;
    pharmacy: number | null;
  };
  lineItems: BillingUILineItem[];
  totalBill: number;
  paid: number;
  balance: number;
  paymentMode: string;
  status: 'Pending' | 'Partial' | 'Paid';
}

export interface BillingUILineItem {
  id: string;
  dept: string;
  details: string;
  amount: number;
  icon: React.ReactNode;
}

const DEPT_KEY_MAP: Record<string, keyof BillingUIPatient['charges']> = {
  registration: 'reg',
  doctor: 'doctor',
  laboratory: 'lab',
  procedure: 'proc',
  nursing: 'nursing',
  pharmacy: 'pharmacy',
};

const DEPT_LABEL_MAP: Record<string, string> = {
  registration: 'Registration',
  doctor: 'Doctor',
  laboratory: 'Laboratory',
  procedure: 'Procedure',
  nursing: 'Nursing',
  pharmacy: 'Pharmacy',
};

const DEPT_ICON_MAP: Record<string, string> = {
  registration: 'clipboard',
  doctor: 'stethoscope',
  laboratory: 'flask-conical',
  procedure: 'syringe',
  nursing: 'heart-pulse',
  pharmacy: 'pill',
};

function getDeptIcon(dept: string): string {
  return DEPT_ICON_MAP[dept.toLowerCase()] || 'circle';
}

function getDeptLabel(dept: string): string {
  return DEPT_LABEL_MAP[dept.toLowerCase()] || dept;
}

function formatPaymentMethod(method: string): string {
  switch (method) {
    case 'cash': return 'Cash';
    case 'upi': return 'UPI';
    case 'card': return 'Card';
    case 'credit_due': return 'Credit / Due';
    default: return method;
  }
}

export function mapInvoiceToBillingUI(
  invoice: Invoice,
  patient: Patient,
  visit: Visit,
  staffMap: Map<string, string>
): BillingUIPatient {
  const totals = computeInvoiceTotals(invoice);

  const charges: BillingUIPatient['charges'] = {
    reg: null,
    doctor: null,
    lab: null,
    proc: null,
    nursing: null,
    pharmacy: null,
  };

  const lineItems: BillingUILineItem[] = invoice.items.map((item) => {
    if (item.isCancelled) return null;
    const deptKey = DEPT_KEY_MAP[item.billingDept] || 'doctor';
    const amount = item.qty * item.unitPrice - item.discount;
    if (deptKey) {
      charges[deptKey] = (charges[deptKey] || 0) + amount;
    }
    return {
      id: item.id,
      dept: getDeptLabel(item.billingDept),
      details: item.description,
      amount,
      icon: getDeptIcon(item.billingDept),
    };
  }).filter(Boolean) as BillingUILineItem[];

  const departments = Array.from(
    new Set(invoice.items.filter(i => !i.isCancelled).map((item) => getDeptLabel(item.billingDept)))
  );

  const doctorName = staffMap.get(visit.doctorId) || 'Dr. Unknown';

  const paymentMethods = invoice.transactions
    .filter((t) => t.direction === 'payment')
    .map((t) => formatPaymentMethod(t.method));

  return {
    id: parseInt(patient.id.slice(-4)) || 1,
    token: visit.visitCode || `T${patient.id.slice(-3)}`,
    name: patient.fullName,
    opId: patient.latestOpCode || patient.pid,
    visitId: visit.visitCode || visit.id,
    age: patient.ageValue,
    sex: patient.sex === 'Female' ? 'F' : 'M',
    genderFull: patient.sex,
    phone: patient.mobile,
    avatar: '',
    visitType: visit.visitType,
    consultedDoctor: doctorName,
    departments,
    visitStatus: visit.status === 'in_checkout' ? 'In Checkout' : visit.status,
    visitDate: visit.registeredAt.split('T')[0],
    charges,
    lineItems,
    totalBill: totals.netPayable,
    paid: totals.paid,
    balance: totals.balanceDue,
    paymentMode: paymentMethods.length > 0 ? paymentMethods.join(' + ') : '-',
    status:
      totals.balanceDue === 0 ? 'Paid'
      : totals.paid > 0 ? 'Partial'
      : 'Pending',
  };
}

export function mapInvoicesToBillingUI(
  invoices: Invoice[],
  patients: Patient[],
  visits: Visit[],
  staff: StaffUser[]
): BillingUIPatient[] {
  const patientMap = new Map(patients.map((p) => [p.id, p]));
  const visitMap = new Map(visits.map((v) => [v.id, v]));
  const staffMap = new Map(staff.map((s) => [s.id, s.fullName]));

  return invoices
    .filter((invoice) => {
      const patient = patientMap.get(invoice.patientId);
      const visit = invoice.visitId ? visitMap.get(invoice.visitId) : undefined;
      return patient && visit;
    })
    .map((invoice) => {
      const patient = patientMap.get(invoice.patientId)!;
      const visit = invoice.visitId ? visitMap.get(invoice.visitId)! : visitMap.values().next().value!;
      return mapInvoiceToBillingUI(invoice, patient, visit, staffMap);
    });
}