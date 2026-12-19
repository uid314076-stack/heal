import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  Printer,
  Save,
  Search,
  Ticket,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { DobCalendarPicker } from '../components/DobCalendarPicker';
import { calculateAgeFromDob } from '../lib/ageUtils';
import { useScopedData } from '../lib/useScopedData';
import { useClinic } from '../context/clinicContextCore';
import {
  clearHandoverKeys,
  getHandoverContext,
  setHandoverContext,
} from '../lib/sessionDrafts';
import { api, errorMessage } from '../lib/api';
import type {
  AgeUnit,
  OutpatientPurpose,
  PatientMedicineEntry,
  PaymentMethod,
  SexType,
  TriageLevel,
  VisitSource,
  VisitType,
} from '../types/clinic';

interface OpRegDraft {
  existingPatientId?: string;
  appointmentId?: string;
  fullName: string;
  mobile: string;
  place: string;
  ageValue: string;
  ageUnit: AgeUnit;
  dob: string;
  dobIsEstimated: boolean;
  sex: SexType;
  alternatePhone: string;
  bloodGroup: string;
  idProofType: string;
  idProofNo: string;
  address: string;
  pinCode: string;
  guardianName: string;
  guardianRelationship: string;
  guardianMobile: string;
  noKnownAllergies: boolean;
  allergies: string[];
  noKnownComorbidities: boolean;
  comorbidities: string[];
  noCurrentMedicines: boolean;
  currentMedicines: PatientMedicineEntry[];
  visitType: VisitType;
  outpatientPurpose: OutpatientPurpose;
  departmentId: string;
  doctorId: string;
  assignedNurseId: string;
  source: VisitSource;
  reasonForVisit: string;
  triage: TriageLevel;
  consultationDiscount: string;
  pharmacyCharge: string;
  labCharge: string;
  procedureCharge: string;
  discountApprovedBy: string;
  payMethods: Record<PaymentMethod, { checked: boolean; amount: string; ref?: string }>;
}

const EMPTY_DRAFT = (deptId: string, docId: string): OpRegDraft => ({
  fullName: '',
  mobile: '',
  place: '',
  ageValue: '',
  ageUnit: 'Years',
  dob: '',
  dobIsEstimated: true,
  sex: 'Male',
  alternatePhone: '',
  bloodGroup: '',
  idProofType: '',
  idProofNo: '',
  address: '',
  pinCode: '',
  guardianName: '',
  guardianRelationship: '',
  guardianMobile: '',
  noKnownAllergies: false,
  allergies: [],
  noKnownComorbidities: false,
  comorbidities: [],
  noCurrentMedicines: false,
  currentMedicines: [],
  visitType: 'New Visit',
  outpatientPurpose: 'Laboratory',
  departmentId: deptId,
  doctorId: docId,
  assignedNurseId: 'st-nur-1',
  source: 'Walk-in',
  reasonForVisit: '',
  triage: 'routine',
  consultationDiscount: '0',
  pharmacyCharge: '0',
  labCharge: '0',
  procedureCharge: '0',
  discountApprovedBy: '',
  payMethods: {
    cash: { checked: true, amount: '700' },
    upi: { checked: false, amount: '0' },
    card: { checked: false, amount: '0' },
    credit_due: { checked: false, amount: '0' },
  },
});

export const OpRegistrationPage: React.FC = () => {
  const { db, currentUser, registerVisit, notify } = useClinic();
  const scoped = useScopedData();
  const navigate = useNavigate();
  const location = useLocation();

  const doctors = useMemo(() => db.staff.filter((s) => s.role === 'doctor'), [db.staff]);
  const nurses = useMemo(() => db.staff.filter((s) => s.role === 'nurse'), [db.staff]);
  const defaultDeptId = db.departments[0]?.id || 'dept-skin';
  const defaultDocId = doctors[0]?.id || 'st-doc-1';

  const [form, setForm] = useState<OpRegDraft>(() => {
    const base = EMPTY_DRAFT(defaultDeptId, defaultDocId);
    return base;
  });
  const [savedDrafts, setSavedDrafts] = useState<{ id: string; label: string; savedAt: string; data: OpRegDraft }[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [showAdditional, setShowAdditional] = useState(false);
  const [showMedical, setShowMedical] = useState(true);
  const [newAllergyInput, setNewAllergyInput] = useState('');
  const [newComorbInput, setNewComorbInput] = useState('');
  const [medSearch, setMedSearch] = useState('');
  const [customMed, setCustomMed] = useState('');
  const [medStrength, setMedStrength] = useState('500 mg');
  const [medFreq, setMedFreq] = useState('Twice daily (BD)');
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printPaperSize, setPrintPaperSize] = useState<'A4' | 'A5'>('A4');
  const [reviewPendingWithToken, setReviewPendingWithToken] = useState<boolean | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<{ patientName: string; tokenNumber?: string; withToken: boolean } | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const authorizers = useMemo(
    () => db.staff.filter((s) => ['super_admin', 'branch_manager', 'doctor'].includes(s.role)),
    [db.staff]
  );

  const phoneLookupMatches = useMemo(() => {
    const clean = form.mobile.replace(/\D/g, '');
    if (clean.length !== 10 || form.existingPatientId) return [];
    return scoped.patients.filter((p) => p.mobile.replace(/\D/g, '') === clean);
  }, [form.mobile, form.existingPatientId, scoped.patients]);

  // Load live + saved registration drafts from the server
  const draftHydrated = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await api.listRegistrationDrafts();
        if (cancelled) return;
        const live = res.drafts.find((d) => d.kind === 'live');
        if (live) {
          const data = (live.data ?? {}) as Partial<OpRegDraft>;
          setForm((prev) => ({ ...prev, ...data, payMethods: { ...prev.payMethods, ...(data.payMethods || {}) } }));
        }
        setSavedDrafts(
          res.drafts
            .filter((d) => d.kind === 'saved')
            .map((d) => ({ id: d.id, label: d.label || 'Unnamed Draft', savedAt: d.updatedAt, data: d.data as OpRegDraft }))
        );
        draftHydrated.current = true;
      } catch {
        // Drafts are a convenience; ignore load failures.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync in-progress draft to the server (only after the initial draft load)
  useEffect(() => {
    if (!draftHydrated.current) return;
    void api.upsertLiveRegistrationDraft({ data: form as unknown as Record<string, unknown> }).catch(() => {});
  }, [form]);

  const loadPatientIntoForm = (patientId: string, overrides?: Partial<OpRegDraft>) => {
    const pat = db.patients.find((p) => p.id === patientId);
    if (!pat) return;
    // Auto-determine Visit Type from history
    const prevVisits = db.visits.filter((v) => v.patientId === pat.id && v.status !== 'cancelled');
    const autoVisitType: VisitType = prevVisits.length > 0 ? 'Revisit' : 'New Visit';

    setForm((prev) => ({
      ...prev,
      existingPatientId: pat.id,
      fullName: pat.fullName,
      mobile: pat.mobile,
      place: pat.place,
      ageValue: String(pat.ageValue),
      ageUnit: pat.ageUnit,
      dob: pat.dob,
      dobIsEstimated: pat.dobIsEstimated,
      sex: pat.sex,
      alternatePhone: pat.alternatePhone || '',
      bloodGroup: pat.bloodGroup || '',
      idProofType: pat.idProofType || '',
      idProofNo: pat.idProofNo || '',
      address: pat.address || '',
      pinCode: pat.pinCode || '',
      guardianName: pat.guardianName || '',
      guardianRelationship: pat.guardianRelationship || '',
      guardianMobile: pat.guardianMobile || '',
      noKnownAllergies: pat.noKnownAllergies,
      allergies: pat.allergies,
      noKnownComorbidities: pat.noKnownComorbidities,
      comorbidities: pat.comorbidities,
      noCurrentMedicines: pat.noCurrentMedicines,
      currentMedicines: pat.currentMedicines,
      visitType: overrides?.visitType || autoVisitType,
      ...overrides,
    }));
    setSearchQuery('');
  };

  // Handle incoming handover from Doctor Calendar (Check-in) or Patient 360 (Edit/Visit)
  useEffect(() => {
    const routerState = location.state as { checkinAppointmentId?: string; selectedPatientId?: string } | null;
    const handover = getHandoverContext();
    const checkinAptId = routerState?.checkinAppointmentId || handover.checkinAppointmentId;
    const selectedPatId = routerState?.selectedPatientId || handover.selectedPatientId;

    if (checkinAptId) {
      const apt = db.appointments.find((a) => a.id === checkinAptId);
      const pat = apt ? db.patients.find((p) => p.id === apt.patientId) : undefined;
      if (apt && pat) {
        loadPatientIntoForm(pat.id, {
          appointmentId: apt.id,
          departmentId: apt.departmentId,
          doctorId: apt.doctorId,
          source: 'Appointment',
          visitType: apt.visitType === 'Follow-up' || apt.visitType === 'Procedure' ? 'Revisit' : apt.visitType,
          reasonForVisit: apt.notes || 'Scheduled Appointment',
        });
        notify(`Loaded booked appointment ${apt.aptCode} for ${pat.fullName}. Click Generate Token to check in.`);
      }
      clearHandoverKeys(['checkinAppointmentId']);
    } else if (selectedPatId && !form.fullName) {
      loadPatientIntoForm(selectedPatId);
      clearHandoverKeys(['selectedPatientId']);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return scoped.patients
      .filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.mobile.includes(q) ||
          p.pid.toLowerCase().includes(q) ||
          p.latestOpCode.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [searchQuery, scoped.patients]);

  const deptDoctors = useMemo(
    () => doctors.filter((d) => !form.departmentId || d.departmentId === form.departmentId),
    [doctors, form.departmentId]
  );

  const selectedDoctor = doctors.find((d) => d.id === form.doctorId) || doctors[0];

  const baseConsultFee = useMemo(() => {
    if (form.visitType === 'Outpatient') return 0;
    if (!selectedDoctor) return 500;
    if (form.visitType === 'Revisit') return selectedDoctor.consultFeeRevisit ?? 300;
    if (form.visitType === 'Renewal') return selectedDoctor.consultFeeRenewal ?? 400;
    return selectedDoctor.consultFeeNew ?? 500;
  }, [selectedDoctor, form.visitType]);

  const consultDiscount = Math.max(0, Number(form.consultationDiscount) || 0);
  const consultPayable = Math.max(0, baseConsultFee - consultDiscount);
  const pharmFee = Math.max(0, Number(form.pharmacyCharge) || 0);
  const labFee = Math.max(0, Number(form.labCharge) || 0);
  const procFee = Math.max(0, Number(form.procedureCharge) || 0);
  const netPayable = consultPayable + pharmFee + labFee + procFee;

  const totalReceived = (Object.keys(form.payMethods) as PaymentMethod[]).reduce((sum, m) => {
    const entry = form.payMethods[m];
    return entry.checked ? sum + (Number(entry.amount) || 0) : sum;
  }, 0);
  const balanceDue = Math.max(0, netPayable - totalReceived);

  const handleAgeChange = (val: string, unit: AgeUnit = form.ageUnit) => {
    const num = parseInt(val, 10);
    let nextDob = form.dob;
    if (!isNaN(num) && num >= 0) {
      const now = new Date();
      if (unit === 'Years') now.setFullYear(now.getFullYear() - num);
      else if (unit === 'Months') now.setMonth(now.getMonth() - num);
      else now.setDate(now.getDate() - num);
      nextDob = now.toISOString().slice(0, 10);
    } else if (val === '') {
      nextDob = '';
    }
    setForm((p) => ({ ...p, ageValue: val, ageUnit: unit, dob: nextDob, dobIsEstimated: true }));
  };

  const handleDobChange = (dobStr: string) => {
    if (!dobStr) {
      setForm((p) => ({ ...p, dob: dobStr, dobIsEstimated: true }));
      return;
    }
    const calc = calculateAgeFromDob(dobStr);
    if (!calc) {
      setForm((p) => ({ ...p, dob: dobStr }));
      return;
    }
    setForm((p) => ({
      ...p,
      dob: dobStr,
      ageValue: String(calc.value),
      ageUnit: calc.unit,
      dobIsEstimated: false,
    }));
  };

  const exactAgeInfo = useMemo(() => calculateAgeFromDob(form.dob), [form.dob]);

  const handleNewPatientReset = () => {
    setForm(EMPTY_DRAFT(defaultDeptId, defaultDocId));
    setSearchQuery('');
    notify('Cleared form for New Patient registration.');
  };

  const handleSaveDraft = async () => {
    try {
      const label = form.fullName || form.mobile || 'Unnamed Draft';
      const { draft } = await api.saveRegistrationDraft({
        data: form as unknown as Record<string, unknown>,
        label,
      });
      setSavedDrafts((prev) => [
        { id: draft.id, label: draft.label || label, savedAt: draft.updatedAt, data: form },
        ...prev.filter((d) => d.id !== draft.id),
      ].slice(0, 10));
      notify(`Saved draft "${draft.label || label}"`);
    } catch (error) {
      notify(errorMessage(error));
    }
  };

  const runValidation = (withToken: boolean): boolean => {
    const errs: string[] = [];
    const cleanPhone = form.mobile.replace(/\D/g, '');
    const ageNum = Number(form.ageValue);

    if (form.fullName.trim().length < 2) errs.push('Full Name is required (at least 2 characters).');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) errs.push('Enter a valid 10-digit mobile number starting with 6–9.');
    if (form.place.trim().length < 2) errs.push('Place / City is required.');
    if (!form.ageValue || !Number.isInteger(ageNum) || ageNum < 0 || ageNum > 120) {
      errs.push('Age must be a whole number between 0 and 120.');
    }
    if (form.dob) {
      const dobCalc = calculateAgeFromDob(form.dob);
      if (!dobCalc) errs.push('Date of Birth must be a valid past date.');
    }

    // Guardian mandatory under 18 Years
    const isMinor = form.ageUnit === 'Years' && form.ageValue !== '' && ageNum < 18;
    if (isMinor) {
      if (form.guardianName.trim().length < 2) errs.push('Guardian Name is required for patients under 18.');
      if (!form.guardianRelationship) errs.push('Guardian Relationship is required for patients under 18.');
      if (!/^[6-9]\d{9}$/.test(form.guardianMobile.replace(/\D/g, ''))) {
        errs.push('Valid 10-digit Guardian Mobile is required for patients under 18.');
      }
      setShowAdditional(true);
    }

    // ID Proof & PIN validations
    if (form.idProofNo && !form.idProofType) errs.push('Select an ID Proof Type.');
    if (form.idProofType && !form.idProofNo.trim()) {
      errs.push(`Enter the ${form.idProofType} number.`);
      setShowAdditional(true);
    } else if (form.idProofType && form.idProofNo.trim()) {
      const idVal = form.idProofNo.trim().toUpperCase().replace(/\s/g, '');
      const idChecks: Record<string, [RegExp, string]> = {
        'Aadhaar Card': [/^\d{12}$/, 'Aadhaar must be 12 digits'],
        'PAN Card': [/^[A-Z]{5}\d{4}[A-Z]$/, 'PAN must match format ABCDE1234F'],
        'Voter ID': [/^[A-Z]{3}\d{7}$/, 'Voter ID must match format ABC1234567'],
        Passport: [/^[A-Z]\d{7}$/, 'Passport must match format A1234567'],
        'Driving License': [/^[A-Z0-9-]{8,16}$/, 'Driving License must be 8–16 letters/digits'],
      };
      const rule = idChecks[form.idProofType];
      if (rule && !rule[0].test(idVal)) {
        errs.push(rule[1] + '.');
        setShowAdditional(true);
      }
    }
    if (form.pinCode.trim() && !/^[1-9]\d{5}$/.test(form.pinCode.trim())) {
      errs.push('PIN Code must be a valid 6-digit number.');
      setShowAdditional(true);
    }

    // Medical allergy status check when Medical Information is ON
    if (showMedical && !form.noKnownAllergies && form.allergies.length === 0) {
      errs.push('Medical Information: add known allergies or tick "No known allergies".');
    }

    // Visit & Duplicate / Already-in-Queue checks
    if (!form.existingPatientId) {
      const dup = db.patients.find(
        (p) => p.mobile.replace(/\D/g, '') === cleanPhone && p.fullName.trim().toLowerCase() === form.fullName.trim().toLowerCase()
      );
      if (dup) {
        errs.push(`Duplicate patient detected: ${dup.fullName} (${dup.pid}) already exists with this mobile. Select from Search Patient instead.`);
      }
    } else if (withToken) {
      const activeTok = db.tokens.find((t) => {
        const v = db.visits.find((vi) => vi.id === t.visitId);
        return v?.patientId === form.existingPatientId && !['completed', 'cancelled', 'no_show'].includes(t.status);
      });
      if (activeTok) {
        errs.push(`${form.fullName} already has an active token (${activeTok.tokenNumber}) in today's queue.`);
      }
    }

    // Payment & Authorizer rules
    if (consultDiscount > baseConsultFee) errs.push('Consultation discount cannot exceed Consultation Fee.');
    if (totalReceived > netPayable + 0.01) errs.push(`Payments entered (₹${totalReceived}) exceed Net Payable (₹${netPayable}).`);
    const discPct = baseConsultFee > 0 ? (consultDiscount / baseConsultFee) * 100 : 0;
    const creditChecked = form.payMethods.credit_due.checked && Number(form.payMethods.credit_due.amount) > 0;
    if ((discPct > 20 || creditChecked) && !form.discountApprovedBy) {
      errs.push('Authorization required: select Authorizer for Credit Sale or Consultation Discount above 20%.');
    }

    if (errs.length > 0) {
      setFormErrors(errs);
      notify(`Please fix ${errs.length} validation item(s) before continuing.`);
      return false;
    }
    setFormErrors([]);
    return true;
  };

  const openReviewStep = (withToken: boolean) => {
    if (!runValidation(withToken)) return;
    setReviewPendingWithToken(withToken);
  };

  const handleSubmit = async (withToken: boolean) => {
    if (submitting) return;
    if (!runValidation(withToken)) return;
    setSubmitting(true);
    const cleanPhone = form.mobile.replace(/\D/g, '');
    const ageNum = Number(form.ageValue);

    const payments = (Object.keys(form.payMethods) as PaymentMethod[])
      .filter((m) => form.payMethods[m].checked && Number(form.payMethods[m].amount) > 0)
      .map((m) => ({
        method: m,
        amount: Number(form.payMethods[m].amount),
        referenceNo: form.payMethods[m].ref,
        approvedBy: m === 'credit_due' ? form.discountApprovedBy || undefined : undefined,
      }));

    const isOutpatient = form.visitType === 'Outpatient';
    let result;
    try {
      result = await registerVisit({
        existingPatientId: form.existingPatientId,
        appointmentId: form.appointmentId,
        patient: {
          fullName: form.fullName.trim(),
          mobile: cleanPhone,
          alternatePhone: form.alternatePhone || undefined,
          place: form.place.trim(),
          dob: form.dob || '1990-01-01',
          dobIsEstimated: form.dobIsEstimated,
          ageValue: ageNum || 0,
          ageUnit: form.ageUnit,
          sex: form.sex,
          bloodGroup: form.bloodGroup || undefined,
          idProofType: form.idProofType || undefined,
          idProofNo: form.idProofNo ? form.idProofNo.trim().toUpperCase() : undefined,
          address: form.address || undefined,
          pinCode: form.pinCode || undefined,
          guardianName: form.guardianName || undefined,
          guardianRelationship: form.guardianRelationship || undefined,
          guardianMobile: form.guardianMobile || undefined,
          noKnownAllergies: form.noKnownAllergies,
          allergies: form.noKnownAllergies ? [] : form.allergies,
          noKnownComorbidities: form.noKnownComorbidities,
          comorbidities: form.noKnownComorbidities ? [] : form.comorbidities,
          noCurrentMedicines: form.noCurrentMedicines,
          currentMedicines: form.noCurrentMedicines ? [] : form.currentMedicines,
          clinicalInfoVerified: false,
          whatsappOptIn: true,
        },
        visitType: form.visitType,
        outpatientPurpose: isOutpatient ? form.outpatientPurpose : undefined,
        departmentId: form.departmentId,
        doctorId: form.doctorId,
        assignedNurseId: form.assignedNurseId,
        source: form.source,
        reasonForVisit: form.reasonForVisit.trim(),
        triage: form.triage,
        charges: {
          consultationFee: baseConsultFee,
          consultationDiscount: isOutpatient ? 0 : consultDiscount,
          pharmacyCharge: pharmFee,
          labCharge: labFee,
          procedureCharge: procFee,
        },
        payments,
        discountApprovedBy: form.discountApprovedBy || undefined,
        generateToken: withToken,
      });
    } catch (err) {
      setSubmitting(false);
      setReviewPendingWithToken(null);
      setFormErrors([err instanceof Error ? err.message : 'Registration failed. Please check your entries.']);
      return;
    }

    setSubmitting(false);

    const savedName = form.fullName.trim();
    setReviewPendingWithToken(null);
    setHandoverContext({ activeVisitId: result.visitId, selectedPatientId: result.patientId, activeToken: result.tokenNumber });
    setForm(EMPTY_DRAFT(defaultDeptId, defaultDocId));
    setCreatedBanner({ patientName: savedName, tokenNumber: result.tokenNumber, withToken });
    if (withToken) {
      setTimeout(() => navigate('/token-queue'), 1200);
    }
  };

  // Visible IDs (PID, OP code, etc.) are generated by the server; no client guess.
  const previewOpId = 'Server-generated';

  return (
    <AppShell
      title="OP Registration"
      subtitle="Register new OP patient, route to department/doctor and collect consultation payment"
    >
      <div className="space-y-4">
        {createdBanner && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-100">
                ✓ {createdBanner.withToken ? 'OP Created & Queued' : 'OP Visit Created'}
              </div>
              <div className="text-sm font-bold">
                {createdBanner.patientName}
                {createdBanner.tokenNumber ? ` — Token ${createdBanner.tokenNumber} assigned to Queue` : ' — Registered cleanly'}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/token-queue')}
                className="px-4 py-2 rounded-xl bg-white text-emerald-800 font-extrabold text-xs hover:bg-emerald-50 cursor-pointer"
              >
                View Token &amp; Queue →
              </button>
              <button
                type="button"
                onClick={() => setCreatedBanner(null)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
        {/* Breadcrumb + Drafts Pill */}
        <div className="bg-white rounded-xl px-4 py-2 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-slate-500">
            Reception &amp; Outpatient &gt; <span className="font-bold text-slate-900">OP Registration</span>
          </div>
          {savedDrafts.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Session Drafts:</span>
              {savedDrafts.slice(0, 3).map((d) => (
                <button
                  key={d.id}
                  onClick={() => {
                    setForm(d.data);
                    notify(`Restored draft "${d.label}"`);
                  }}
                  className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 font-semibold"
                >
                  {d.label} ({d.savedAt})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Main 2-Column Registration Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* LEFT 7 COLS: Search + Patient Info + Additional + Medical Info */}
          <div className="xl:col-span-7 space-y-4">
            {/* Search Patient */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs relative">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-2.5">
                <Search className="w-4 h-4 text-emerald-600" />
                <span>Search Patient</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by Patient ID / Mobile No. / Name (try Amit, Bindu, 9847...)"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleNewPatientReset}
                  className="px-3.5 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Patient
                </button>
              </div>
              {searchResults.length > 0 && (
                <div className="mt-2 border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white shadow-lg">
                  {searchResults.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => loadPatientIntoForm(p.id)}
                      className="w-full text-left px-3 py-2 hover:bg-emerald-50 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{p.fullName}</span>{' '}
                        <span className="text-slate-500">
                          ({p.ageValue} {p.ageUnit} • {p.sex}) — {p.mobile}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                        {p.pid}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Patient Registration Card */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-visible shadow-xs">
              <div className="bg-[#FAF4EA] px-4 py-2.5 border-b border-[#E9DFCE] rounded-t-2xl flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <UserPlus className="w-4 h-4 text-emerald-600" />
                  <span>Patient Registration</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500">Auto Patient ID:</span>
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold font-mono">
                    {form.existingPatientId
                      ? db.patients.find((p) => p.id === form.existingPatientId)?.pid
                      : previewOpId}
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      value={form.fullName}
                      onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                      placeholder="Enter patient name"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mobile Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      value={form.mobile}
                      maxLength={10}
                      onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value.replace(/\D/g, ''), existingPatientId: undefined }))}
                      placeholder="10-digit mobile"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                    {phoneLookupMatches.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {phoneLookupMatches.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => loadPatientIntoForm(m.id)}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-100 cursor-pointer"
                          >
                            Load: {m.fullName} ({m.ageValue}{m.sex[0]} · {m.pid})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Place <span className="text-rose-500">*</span>
                    </label>
                    <input
                      list="heal-places-list"
                      value={form.place}
                      onChange={(e) => setForm((p) => ({ ...p, place: e.target.value }))}
                      placeholder="Enter place / city"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                    <datalist id="heal-places-list">
                      {['Kozhikode', 'Kunnamangalam', 'West Hill', 'Beach Road', 'Feroke', 'Thamarassery', 'Koyilandy'].map((pl) => (
                        <option key={pl} value={pl} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-12 gap-3 items-start">
                  <div className="2xl:col-span-5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Age <span className="text-rose-500">*</span>
                      </label>
                      {exactAgeInfo && !form.dobIsEstimated && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold whitespace-nowrap">
                          Exact: {exactAgeInfo.summary}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={form.ageValue}
                        onChange={(e) => handleAgeChange(e.target.value)}
                        placeholder="35"
                        className="w-16 sm:w-20 shrink-0 px-2.5 py-2 rounded-xl border border-[#DFD1BC] bg-white text-sm font-semibold focus:ring-2 focus:ring-[#8B5A2B] focus:outline-none"
                      />
                      <div className="flex flex-1 min-w-0 rounded-xl border border-[#DFD1BC] overflow-hidden text-xs">
                        {(['Years', 'Months', 'Days'] as AgeUnit[]).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => handleAgeChange(form.ageValue, u)}
                            className={`flex-1 px-2 py-2 font-semibold whitespace-nowrap cursor-pointer ${
                              form.ageUnit === u ? 'bg-[#8B5A2B] text-white' : 'bg-white text-slate-600 hover:bg-[#FAF4EA]'
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="2xl:col-span-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                      <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">Date of Birth (DOB)</label>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-medium whitespace-nowrap ${
                          form.dob && !form.dobIsEstimated
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-[#FAF4EA] text-[#8B5A2B]'
                        }`}
                      >
                        {form.dob && !form.dobIsEstimated ? 'Verified DOB' : 'Auto from Age'}
                      </span>
                    </div>
                    <DobCalendarPicker value={form.dob} onChange={handleDobChange} />
                  </div>

                  <div className="sm:col-span-2 2xl:col-span-3 min-w-0">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sex <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['Male', 'Female', 'Other'] as SexType[]).map((sx) => (
                        <button
                          key={sx}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, sex: sx }))}
                          className={`py-2 px-1 rounded-xl text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                            form.sex === sx
                              ? 'bg-[#8B5A2B] text-white border-[#8B5A2B]'
                              : 'bg-white text-slate-700 border-[#DFD1BC] hover:bg-[#FAF4EA]'
                          }`}
                        >
                          {sx}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Additional Details Collapsible */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setShowAdditional((v) => !v)}
                className="w-full bg-blue-50/60 px-4 py-2.5 flex items-center justify-between text-sm font-bold text-slate-800 cursor-pointer"
              >
                <span>Additional Details (Blood Group, ID Proof, Address &amp; Guardian)</span>
                {showAdditional ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showAdditional && (
                <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Alternate Phone No.</label>
                    <input
                      value={form.alternatePhone}
                      onChange={(e) => setForm((p) => ({ ...p, alternatePhone: e.target.value }))}
                      placeholder="Enter alternate number"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
                    <select
                      value={form.bloodGroup}
                      onChange={(e) => setForm((p) => ({ ...p, bloodGroup: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">Select blood group</option>
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ID Proof Type</label>
                    <select
                      value={form.idProofType}
                      onChange={(e) => setForm((p) => ({ ...p, idProofType: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">Select ID proof</option>
                      {['Aadhaar Card', 'ABHA ID', 'PAN Card', 'Driving License', 'Voter ID', 'Passport'].map((id) => (
                        <option key={id} value={id}>{id}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">ID Proof No.</label>
                    <input
                      value={form.idProofNo}
                      onChange={(e) => setForm((p) => ({ ...p, idProofNo: e.target.value }))}
                      placeholder="Enter ID number"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Address</label>
                    <input
                      value={form.address}
                      onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                      placeholder="House / Street / Landmark"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">PIN Code</label>
                    <input
                      value={form.pinCode}
                      maxLength={6}
                      onChange={(e) => setForm((p) => ({ ...p, pinCode: e.target.value.replace(/\D/g, '') }))}
                      placeholder="6-digit PIN"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Guardian Name</label>
                    <input
                      value={form.guardianName}
                      onChange={(e) => setForm((p) => ({ ...p, guardianName: e.target.value }))}
                      placeholder="Enter guardian name"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Relationship</label>
                    <select
                      value={form.guardianRelationship}
                      onChange={(e) => setForm((p) => ({ ...p, guardianRelationship: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="">Select relationship</option>
                      {['Father', 'Mother', 'Spouse', 'Son', 'Daughter', 'Brother', 'Sister', 'Guardian', 'Other'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Guardian Mobile No.</label>
                    <input
                      value={form.guardianMobile}
                      maxLength={10}
                      onChange={(e) => setForm((p) => ({ ...p, guardianMobile: e.target.value.replace(/\D/g, '') }))}
                      placeholder="Enter guardian mobile"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Medical Information */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="bg-emerald-50/70 px-4 py-2.5 border-b border-emerald-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-800">Medical Information</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                    Reception-reported (Nurse/Doctor verifies)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMedical((v) => !v)}
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold cursor-pointer ${
                    showMedical ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {showMedical ? 'ON' : 'OFF'}
                </button>
              </div>

              {showMedical && (
                <div className="p-4 space-y-4 text-xs">
                  {/* Allergies */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-slate-700">Known Allergies</span>
                      <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.noKnownAllergies}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              noKnownAllergies: e.target.checked,
                              allergies: e.target.checked ? [] : p.allergies,
                            }))
                          }
                        />
                        No known allergies
                      </label>
                    </div>
                    {!form.noKnownAllergies && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {form.allergies.map((a) => (
                          <span key={a} className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 font-semibold flex items-center gap-1">
                            {a}
                            <button
                              type="button"
                              onClick={() => setForm((p) => ({ ...p, allergies: p.allergies.filter((x) => x !== a) }))}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                        <select
                          value=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val && !form.allergies.includes(val)) {
                              setForm((p) => ({ ...p, allergies: [...p.allergies, val] }));
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg border border-blue-300 bg-blue-50 text-blue-800 font-semibold"
                        >
                          <option value="">+ Add Allergy</option>
                          {db.allergiesMaster.map((a) => (
                            <option key={a} value={a}>{a}</option>
                          ))}
                        </select>
                        <div className="inline-flex items-center gap-1">
                          <input
                            value={newAllergyInput}
                            onChange={(e) => setNewAllergyInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const val = newAllergyInput.trim();
                                if (val && !form.allergies.includes(val)) {
                                  setForm((p) => ({ ...p, allergies: [...p.allergies, val] }));
                                }
                                setNewAllergyInput('');
                              }
                            }}
                            placeholder="Custom allergy..."
                            className="w-32 px-2 py-1 rounded-lg border border-slate-300 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const val = newAllergyInput.trim();
                              if (val && !form.allergies.includes(val)) {
                                setForm((p) => ({ ...p, allergies: [...p.allergies, val] }));
                              }
                              setNewAllergyInput('');
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-800 text-white font-bold cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Comorbidities */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-slate-700">Comorbidities (Chronic Conditions)</span>
                      <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.noKnownComorbidities}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              noKnownComorbidities: e.target.checked,
                              comorbidities: e.target.checked ? [] : p.comorbidities,
                            }))
                          }
                        />
                        No known comorbidities
                      </label>
                    </div>
                    {!form.noKnownComorbidities && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {form.comorbidities.map((c) => (
                          <span key={c} className="px-2.5 py-1 rounded-full bg-teal-100 text-teal-900 font-semibold flex items-center gap-1">
                            {c}
                            <button
                              type="button"
                              onClick={() => setForm((p) => ({ ...p, comorbidities: p.comorbidities.filter((x) => x !== c) }))}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                        <select
                          value=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val && !form.comorbidities.includes(val)) {
                              setForm((p) => ({ ...p, comorbidities: [...p.comorbidities, val] }));
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg border border-blue-300 bg-blue-50 text-blue-800 font-semibold"
                        >
                          <option value="">+ Add Condition</option>
                          {db.comorbiditiesMaster.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        <div className="inline-flex items-center gap-1">
                          <input
                            value={newComorbInput}
                            onChange={(e) => setNewComorbInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const val = newComorbInput.trim();
                                if (val && !form.comorbidities.includes(val)) {
                                  setForm((p) => ({ ...p, comorbidities: [...p.comorbidities, val] }));
                                }
                                setNewComorbInput('');
                              }
                            }}
                            placeholder="Custom condition..."
                            className="w-36 px-2 py-1 rounded-lg border border-slate-300 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const val = newComorbInput.trim();
                              if (val && !form.comorbidities.includes(val)) {
                                setForm((p) => ({ ...p, comorbidities: [...p.comorbidities, val] }));
                              }
                              setNewComorbInput('');
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-800 text-white font-bold cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Current Medicines */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-slate-700">Current Medicines</span>
                      <label className="flex items-center gap-1.5 text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.noCurrentMedicines}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              noCurrentMedicines: e.target.checked,
                              currentMedicines: e.target.checked ? [] : p.currentMedicines,
                            }))
                          }
                        />
                        No current medicines
                      </label>
                    </div>

                    {!form.noCurrentMedicines && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <select
                            value={medSearch}
                            onChange={(e) => {
                              const found = db.medicines.find((m) => m.displayName === e.target.value);
                              setMedSearch(e.target.value);
                              if (found) {
                                setMedStrength(found.defaultStrength);
                                setMedFreq(found.defaultFrequency);
                              }
                            }}
                            className="w-full sm:w-auto sm:flex-1 sm:min-w-44 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="">Search medicine (e.g. Metformin TAB)</option>
                            {db.medicines.map((m) => (
                              <option key={m.id} value={m.displayName}>{m.displayName}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={customMed}
                            onChange={(e) => setCustomMed(e.target.value)}
                            placeholder="Custom medicine…"
                            className="w-full sm:w-44 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400"
                          />
                          <select
                            value={medFreq}
                            onChange={(e) => setMedFreq(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          >
                            {['Once daily (OD)', 'Twice daily (BD)', 'Three times daily (TID)', 'Once daily Night (HS)', 'As needed (SOS)'].map((f) => (
                              <option key={f} value={f}>{f}</option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const label = customMed.trim() || medSearch;
                              if (!label) return;
                              setForm((p) => ({
                                ...p,
                                currentMedicines: [
                                  ...p.currentMedicines,
                                  {
                                    id: `cm-${Date.now()}`,
                                    medicineLabel: label,
                                    strength: customMed.trim() ? '' : medStrength,
                                    frequency: medFreq,
                                    sourceKind: 'patient_reported',
                                  },
                                ],
                              }));
                              setMedSearch('');
                              setCustomMed('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold"
                          >
                            + Add Medicine
                          </button>
                        </div>

                        {form.currentMedicines.length > 0 && (
                          <table className="w-full text-left border border-slate-200 rounded-lg overflow-hidden">
                            <thead className="bg-slate-50 text-[11px] text-slate-500">
                              <tr>
                                <th className="px-2.5 py-1.5">#</th>
                                <th className="px-2.5 py-1.5">Medicine (with Form)</th>
                                <th className="px-2.5 py-1.5">Strength</th>
                                <th className="px-2.5 py-1.5">Frequency</th>
                                <th className="px-2.5 py-1.5 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {form.currentMedicines.map((cm, idx) => (
                                <tr key={cm.id}>
                                  <td className="px-2.5 py-1.5">{idx + 1}</td>
                                  <td className="px-2.5 py-1.5 font-semibold">{cm.medicineLabel}</td>
                                  <td className="px-2.5 py-1.5">{cm.strength}</td>
                                  <td className="px-2.5 py-1.5">{cm.frequency}</td>
                                  <td className="px-2.5 py-1.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setForm((p) => ({
                                          ...p,
                                          currentMedicines: p.currentMedicines.filter((x) => x.id !== cm.id),
                                        }))
                                      }
                                      className="text-rose-500 hover:text-rose-700"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 inline" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT 5 COLS: Visit & Department Routing + Billing & Payment */}
          <div className="xl:col-span-5 space-y-4">
            {/* Visit & Department Routing */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="bg-blue-50/70 px-4 py-2.5 border-b border-blue-100 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-800">Visit &amp; Department Routing</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-semibold">
                  Auto (Based on history)
                </span>
              </div>

              <div className="p-4 space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">Visit Type *</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                    {(['New Visit', 'Revisit', 'Renewal', 'Outpatient'] as VisitType[]).map((vt) => (
                      <button
                        key={vt}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, visitType: vt }))}
                        className={`py-2 px-2 rounded-xl border font-semibold whitespace-nowrap cursor-pointer ${
                          form.visitType === vt
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {vt}
                      </button>
                    ))}
                  </div>
                </div>

                {form.visitType === 'Outpatient' && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                    <label className="block font-bold text-amber-900">Outpatient Direct Service Purpose *</label>
                    <select
                      value={form.outpatientPurpose}
                      onChange={(e) => setForm((p) => ({ ...p, outpatientPurpose: e.target.value as OutpatientPurpose }))}
                      className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-sm font-semibold"
                    >
                      <option value="Laboratory">Laboratory (Skips Vitals &amp; Doctor Queue → Lab)</option>
                      <option value="Pharmacy">Pharmacy Direct Pickup (→ Billing / Pharmacy)</option>
                      <option value="Procedure / Dressing">Procedure / Dressing Only (→ Procedure Suite)</option>
                    </select>
                    <div className="text-[11px] text-amber-800">Consultation fee is ₹0. Patient bypasses Nurse Vitals and Doctor Room.</div>
                  </div>
                )}

                {form.visitType !== 'Outpatient' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Department *</label>
                        <select
                          value={form.departmentId}
                          onChange={(e) => {
                            const deptId = e.target.value;
                            const firstDoc = doctors.find((d) => d.departmentId === deptId) || doctors[0];
                            setForm((p) => ({ ...p, departmentId: deptId, doctorId: firstDoc?.id || p.doctorId }));
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                        >
                          {db.departments.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Doctor *</label>
                        <select
                          value={form.doctorId}
                          onChange={(e) => setForm((p) => ({ ...p, doctorId: e.target.value }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                        >
                          {(deptDoctors.length > 0 ? deptDoctors : doctors).map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.fullName} ({d.qualification})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Assign Nurse *</label>
                        <select
                          value={form.assignedNurseId}
                          onChange={(e) => setForm((p) => ({ ...p, assignedNurseId: e.target.value }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                        >
                          {nurses.map((n) => (
                            <option key={n.id} value={n.id}>{n.fullName}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Source *</label>
                        <select
                          value={form.source}
                          onChange={(e) => setForm((p) => ({ ...p, source: e.target.value as VisitSource }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                        >
                          {['Walk-in', 'Appointment', 'Phone Booking', 'WhatsApp Booking', 'Emergency', 'Doctor Referral', 'Health Camp'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2 2xl:col-span-1">
                        <label className="block font-semibold text-slate-700 mb-1">Front-Desk Triage Flag</label>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((p) => ({ ...p, triage: p.triage === 'emergency' ? 'routine' : 'emergency' }))
                          }
                          className={`w-full py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            form.triage === 'emergency'
                              ? 'bg-rose-600 text-white border-rose-600'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-rose-50'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {form.triage === 'emergency' ? 'EMERGENCY ON' : 'Normal (Flag?)'}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Billing & Payment */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="bg-emerald-50/70 px-4 py-2.5 border-b border-emerald-100 font-bold text-sm text-slate-800">
                Billing &amp; Payment
              </div>
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Consultation Fee</span>
                    <span className="font-bold text-sm">₹ {baseConsultFee.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Consultation Discount</span>
                    <input
                      type="number"
                      min={0}
                      max={baseConsultFee}
                      value={form.consultationDiscount}
                      onChange={(e) => setForm((p) => ({ ...p, consultationDiscount: e.target.value }))}
                      className="w-24 px-2 py-1 rounded border border-slate-300 text-right font-semibold"
                    />
                  </div>
                  <div className="flex items-center justify-between bg-emerald-50 px-2.5 py-1.5 rounded-lg font-bold text-emerald-800">
                    <span>Consultation Payable</span>
                    <span>₹ {consultPayable.toFixed(2)}</span>
                  </div>

                  <div className="mt-2 p-3 rounded-xl bg-emerald-100/80 border border-emerald-200">
                    <div className="text-[11px] font-semibold text-emerald-800">Net Payable</div>
                    <div className="text-xl font-extrabold text-emerald-900">₹ {netPayable.toFixed(2)}</div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="font-bold text-slate-700">Payment Method &amp; Amount *</div>
                  {(
                    [
                      ['cash', 'Cash'],
                      ['upi', 'UPI'],
                      ['card', 'Card (Debit / Credit)'],
                      ['credit_due', 'Credit Sale (Authorized)'],
                    ] as [PaymentMethod, string][]
                  ).map(([method, label]) => {
                    const entry = form.payMethods[method];
                    return (
                      <div key={method} className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={entry.checked}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                payMethods: {
                                  ...p.payMethods,
                                  [method]: { ...entry, checked: e.target.checked },
                                },
                              }))
                            }
                            className="rounded text-emerald-600"
                          />
                          <span className="font-medium text-slate-700">{label}</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          disabled={!entry.checked}
                          value={entry.amount}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              payMethods: {
                                ...p.payMethods,
                                [method]: { ...entry, amount: e.target.value },
                              },
                            }))
                          }
                          className="w-24 px-2 py-1 rounded border border-slate-300 text-right font-semibold disabled:bg-slate-100"
                        />
                      </div>
                    );
                  })}

                  {((baseConsultFee > 0 && (consultDiscount / baseConsultFee) * 100 > 20) ||
                    (form.payMethods.credit_due.checked && Number(form.payMethods.credit_due.amount) > 0)) && (
                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 space-y-1">
                      <label className="block font-bold text-amber-900 text-[11px]">
                        Discount (&gt;20%) / Credit Authorized By *
                      </label>
                      <select
                        value={form.discountApprovedBy}
                        onChange={(e) => setForm((p) => ({ ...p, discountApprovedBy: e.target.value }))}
                        className="w-full px-2 py-1.5 rounded border border-amber-300 bg-white text-xs"
                      >
                        <option value="">— Select Authorizer —</option>
                        {authorizers.map((a) => (
                          <option key={a.id} value={a.fullName}>
                            {a.fullName} ({a.role.replace('_', ' ')})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex justify-between font-bold text-slate-800">
                      <span>Total Received:</span>
                      <span>₹ {totalReceived.toFixed(2)}</span>
                    </div>
                    <div className={`flex justify-between font-bold ${balanceDue > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      <span>Balance Due:</span>
                      <span>₹ {balanceDue.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {formErrors.length > 0 && (
          <div className="bg-rose-50 border border-rose-300 text-rose-900 rounded-2xl p-3.5 text-xs space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-rose-800">
              <AlertTriangle className="w-4 h-4 shrink-0" /> Please fix the following before saving:
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {formErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 4 Bottom Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={handleSaveDraft}
            className="bg-white hover:bg-slate-50 border border-slate-300 rounded-2xl p-3.5 text-left flex items-center gap-3 shadow-xs cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Save className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-slate-900">Save as Draft</div>
              <div className="text-[11px] text-slate-500">Save details in session &amp; continue later</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openReviewStep(false)}
            className="bg-gradient-to-r from-blue-600 to-blue-700 hover:opacity-95 text-white rounded-2xl p-3.5 text-left flex items-center gap-3 shadow-md cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm">Register</div>
              <div className="text-[11px] text-blue-100">Review &amp; confirm OP visit registration</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="bg-white hover:bg-slate-50 border border-emerald-300 rounded-2xl p-3.5 text-left flex items-center gap-3 shadow-xs cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm text-slate-900">Print OP Sheet</div>
              <div className="text-[11px] text-slate-500">Print patient registration sheet</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openReviewStep(true)}
            className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-white rounded-2xl p-3.5 text-left flex items-center gap-3 shadow-md cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm">Generate Token</div>
              <div className="text-[11px] text-emerald-100">Review, confirm &amp; route to Queue</div>
            </div>
          </button>
        </div>

        {/* Bottom Audit Strip */}
        <div className="bg-white rounded-xl px-4 py-2.5 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div>
            Registration by: <strong className="text-slate-900">{currentUser?.fullName} ({currentUser?.employeeCode})</strong> | Date &amp; Time:{' '}
            <strong>{new Date().toLocaleString('en-IN')}</strong>
          </div>
          <button
            type="button"
            onClick={() => setShowHistoryModal(true)}
            className="px-3 py-1 rounded-lg border border-slate-300 hover:bg-slate-50 font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-blue-600" />
            View Registration History ({scoped.visits.length})
          </button>
        </div>
      </div>

      {/* Registration History Modal */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full p-5 space-y-3">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="font-bold text-sm">Recent OP Registrations ({scoped.isScoped ? 'My Desk' : 'All Clinic'})</h3>
              <button onClick={() => setShowHistoryModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-2">OP Code</th>
                    <th className="p-2">Patient</th>
                    <th className="p-2">Doctor</th>
                    <th className="p-2">Visit Type</th>
                    <th className="p-2">Registered By</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {scoped.visits.map((v) => {
                      const pat = db.patients.find((p) => p.id === v.patientId);
                      const doc = db.staff.find((s) => s.id === v.doctorId);
                      return (
                        <tr key={v.id}>
                          <td className="p-2 font-mono font-semibold">{v.opCode}</td>
                          <td className="p-2 font-semibold">{pat?.fullName}</td>
                          <td className="p-2">{doc?.fullName}</td>
                          <td className="p-2">{v.visitType}</td>
                          <td className="p-2">{v.registeredBy} ({v.registeredByCode})</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Centered Validation / Missing Fields Modal */}
      {formErrors.length > 0 && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-rose-200 text-xs">
            <div className="flex items-start justify-between gap-2 border-b border-rose-100 pb-3">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <div>
                  <h3 className="text-sm font-extrabold text-rose-900">Cannot Submit Registration</h3>
                  <p className="text-[11px] text-rose-600">Please fix the following {formErrors.length} item(s):</p>
                </div>
              </div>
              <button type="button" onClick={() => setFormErrors([])} className="p-1 rounded hover:bg-rose-50 text-rose-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="list-disc pl-5 space-y-1.5 text-rose-900 max-h-60 overflow-y-auto">
              {formErrors.map((err, idx) => (
                <li key={idx} className="font-medium">{err}</li>
              ))}
            </ul>
            <div className="flex justify-end pt-2 border-t border-rose-100">
              <button
                type="button"
                onClick={() => setFormErrors([])}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                Review &amp; Fix
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review / Edit / Confirm Modal before OP Visit + Token Creation */}
      {reviewPendingWithToken !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-5 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Review / Edit / Confirm Visit Registration</h3>
                <p className="text-slate-500">
                  {form.existingPatientId
                    ? `Existing Patient Profile (${db.patients.find((p) => p.id === form.existingPatientId)?.pid})`
                    : `New Patient Profile • Will assign ${previewOpId}`}
                </p>
              </div>
              <button type="button" onClick={() => setReviewPendingWithToken(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-slate-800 border-b pb-1 mb-1">1. Patient Profile</div>
                <div><strong>Name:</strong> {form.fullName}</div>
                <div><strong>Age / Sex:</strong> {form.ageValue} {form.ageUnit} • {form.sex}</div>
                <div><strong>Mobile:</strong> {form.mobile}</div>
                <div><strong>Place:</strong> {form.place}</div>
                <div><strong>Allergies:</strong> {form.noKnownAllergies ? 'No Known Allergies' : form.allergies.join(', ')}</div>
              </div>

              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
                <div className="font-bold text-blue-950 border-b border-blue-200 pb-1 mb-1">2. Doctor &amp; Visit Routing</div>
                <div><strong>Visit Type:</strong> {form.visitType} {form.visitType === 'Outpatient' ? `(${form.outpatientPurpose})` : ''}</div>
                <div><strong>Department:</strong> {db.departments.find((d) => d.id === form.departmentId)?.name}</div>
                <div><strong>Doctor:</strong> {selectedDoctor?.fullName} ({selectedDoctor?.qualification})</div>
                <div><strong>Assigned Nurse:</strong> {nurses.find((n) => n.id === form.assignedNurseId)?.fullName || 'Default'}</div>
                <div><strong>Complaint:</strong> {form.reasonForVisit || 'Outpatient Direct Service'}</div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-emerald-950">3. Billing &amp; Token Outcome</div>
                <div className="text-emerald-800">
                  Net Payable: <strong>₹{netPayable.toFixed(2)}</strong> • Collected Now: <strong>₹{totalReceived.toFixed(2)}</strong> • Balance:{' '}
                  <strong>₹{balanceDue.toFixed(2)}</strong>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-white border border-emerald-300 font-extrabold text-emerald-900">
                {reviewPendingWithToken
                  ? form.visitType === 'Outpatient'
                    ? `Creates OP + Direct Token (${form.outpatientPurpose})`
                    : 'Creates OP + Token + Routes to Nursing / Queue'
                  : 'Creates OP Visit Record Only'}
              </span>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                onClick={() => setReviewPendingWithToken(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold cursor-pointer"
              >
                ← Back to Edit
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(reviewPendingWithToken)}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                {submitting
                  ? 'Creating...'
                  : reviewPendingWithToken
                  ? 'Confirm & Create OP + Token'
                  : 'Confirm & Register OP'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable OP Sheet Modal (A4 / A5 Offline Printer Ready) */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <style>{`@media print { @page { size: ${printPaperSize} portrait; margin: 10mm; } }`}</style>
          <div className={`bg-white rounded-2xl shadow-xl w-full p-6 space-y-4 ${printPaperSize === 'A5' ? 'max-w-md' : 'max-w-2xl'}`}>
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <div className="text-lg font-extrabold text-slate-900">HEAL Aesthetic Clinic — OP Registration Sheet</div>
                <div className="text-xs text-slate-500">
                  {db.branches[0]?.name} • {printPaperSize} Print Format
                </div>
              </div>
              <div className="no-print flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5 text-xs font-bold">
                  {(['A4', 'A5'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPrintPaperSize(sz)}
                      className={`px-2.5 py-1 rounded-md cursor-pointer ${
                        printPaperSize === sz ? 'bg-emerald-700 text-white' : 'text-slate-600'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => setShowPrintModal(false)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs border-b pb-3">
              <div><strong>OP / PID:</strong> {form.existingPatientId ? db.patients.find((p) => p.id === form.existingPatientId)?.pid : previewOpId}</div>
              <div><strong>Date:</strong> {new Date().toLocaleDateString('en-IN')}</div>
              <div><strong>Patient:</strong> {form.fullName || '—'}</div>
              <div><strong>Age / Sex:</strong> {form.ageValue || '—'} {form.ageUnit} / {form.sex}</div>
              <div><strong>Mobile:</strong> {form.mobile || '—'}</div>
              <div><strong>Place:</strong> {form.place || '—'}</div>
              <div><strong>Visit Type:</strong> {form.visitType}</div>
              <div><strong>Doctor:</strong> {selectedDoctor?.fullName || '—'}</div>
              <div className="col-span-2"><strong>Allergies:</strong> {form.noKnownAllergies ? 'No Known Allergies' : form.allergies.join(', ') || 'Not specified'}</div>
              <div className="col-span-2"><strong>Conditions:</strong> {form.noKnownComorbidities ? 'None' : form.comorbidities.join(', ') || 'None'}</div>
              <div className="col-span-2"><strong>Chief Complaint:</strong> {form.reasonForVisit || '—'}</div>
              <div><strong>Net Payable:</strong> ₹ {netPayable.toFixed(2)}</div>
              <div><strong>Paid / Balance:</strong> ₹ {totalReceived.toFixed(2)} / ₹ {balanceDue.toFixed(2)}</div>
            </div>

            {/* Medium-Large Blank Space for Doctor / Nurse Handwritten Pen Notes */}
            <div className={`border border-slate-300 rounded-xl p-3 ${printPaperSize === 'A5' ? 'min-h-[130px]' : 'min-h-[200px]'} flex flex-col justify-between`}>
              <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Clinical / Vitals / Doctor &amp; Nurse Notes (For Handwritten Pen Entries)
              </div>
            </div>

            <div className="pt-4 grid grid-cols-2 gap-6 text-[11px] text-slate-500">
              <div className="border-t border-dashed pt-1">Vitals / Nurse Notes</div>
              <div className="border-t border-dashed pt-1 text-right">Doctor Signature</div>
            </div>

            <div className="no-print flex justify-end gap-2 pt-2 border-t">
              <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> Print ({printPaperSize})
              </button>
              <button type="button" onClick={() => setShowPrintModal(false)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
