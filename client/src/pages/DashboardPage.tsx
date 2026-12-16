import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CreditCard,
  ListOrdered,
  MessageSquareHeart,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { computeInvoiceTotals } from '../lib/billingUtils';
import { canAccessRoute } from '../lib/rbac';
import { TODAY_ISO } from '../data/seedData';
import { HealWatermarkPattern } from '../components/HealBrand';
import { useScopedData } from '../lib/useScopedData';

export const DashboardPage: React.FC = () => {
  const { db, currentUser, activeBranchId, toggleDoctorDuty } = useClinic();
  const navigate = useNavigate();
  const [staffFilter, setStaffFilter] = useState('all');

  const scoped = useScopedData(staffFilter);

  const activeCount = scoped.tokens.filter(
    (t) => t.queueDate === TODAY_ISO && !['completed', 'cancelled', 'no_show'].includes(t.status)
  ).length;
  const totalRevenue = scoped.invoices.reduce((s, inv) => s + computeInvoiceTotals(inv).netPayable, 0);
  const totalOutstanding = scoped.invoices.reduce((s, inv) => s + computeInvoiceTotals(inv).balanceDue, 0);
  const obsCount = scoped.observations.filter((o) => o.status !== 'completed').length;
  const dueFollowUps = scoped.followUps.filter((f) => f.status === 'Pending').length;
  const todayBookings = scoped.appointments.filter((a) => a.slotDate === TODAY_ISO && a.status !== 'cancelled').length;

  const receptionists = db.staff.filter((s) => s.role === 'receptionist');
  const nurses = db.staff.filter((s) => s.role === 'nurse');
  const doctors = db.staff.filter((s) => s.role === 'doctor');
  const pharmacists = db.staff.filter((s) => s.role === 'pharmacist');
  const labTechs = db.staff.filter((s) => s.role === 'lab_tech');
  const cashiers = db.staff.filter((s) => s.role === 'cashier');
  const coordinators = db.staff.filter((s) => s.role === 'coordinator');
  const managers = db.staff.filter((s) => s.role === 'branch_manager');

  const quickCards = [
    { label: 'OP Registration', desc: 'Register patient & generate token', path: '/op-registration', icon: UserPlus, color: 'from-[#8B5A2B] to-[#B87B3E]' },
    { label: 'Token & Queue', desc: 'Live patient flow & journey timers', path: '/token-queue', icon: ListOrdered, color: 'from-[#6E451E] to-[#9B6633]' },
    { label: 'Doctor Calendar', desc: 'Morning/Evening 15-min slots', path: '/appointments', icon: Calendar, color: 'from-[#A16B35] to-[#D9984A]' },
    { label: 'Patient 360°', desc: 'Clinical history, labs & documents', path: '/patients', icon: Users, color: 'from-[#5C3A1B] to-[#8B5A2B]' },
    { label: 'Nursing Station', desc: 'Vitals, dressings & observation', path: '/nursing/vitals', icon: Activity, color: 'from-[#754922] to-[#B07439]' },
    { label: 'Doctor (EMR)', desc: 'Consultations, ICD-10, Rx & orders', path: '/doctor-emr', icon: Stethoscope, color: 'from-[#4E3016] to-[#8B5A2B]' },
    { label: 'Billing & Checkout', desc: 'Unified split payments & receipts', path: '/billing', icon: CreditCard, color: 'from-[#C8843A] to-[#F5B461]' },
    { label: 'Follow-Up & Feedback', desc: 'WhatsApp reminders & retention', path: '/follow-up', icon: MessageSquareHeart, color: 'from-[#8B5A2B] to-[#C8843A]' },
  ].filter((c) => currentUser && canAccessRoute(currentUser.role, c.path));

  return (
    <AppShell
      title="HEAL Aesthetic Clinic — Operations Overview"
      subtitle="Real-time pulse across Reception, Nursing, Doctor EMR, Ancillary Stations & Billing"
    >
      <div className="space-y-5">
        {/* Warm Brand Welcome Hero Strip */}
        <div className="bg-white rounded-2xl border border-[#E9DFCE] p-5 relative overflow-hidden flex flex-wrap items-center justify-between gap-4 shadow-xs">
          <div className="absolute right-0 top-0 bottom-0 w-1/2 opacity-40 pointer-events-none">
            <HealWatermarkPattern />
          </div>
          <div className="relative z-10 max-w-2xl">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#8B5A2B]">
              Welcome back, {currentUser?.fullName}
            </div>
            <h2 className="font-heal-display text-xl sm:text-2xl lg:text-3xl font-semibold text-[#24160C] mt-1 leading-snug">
              {scoped.isSuperAdmin
                ? scoped.selectedStaffName
                  ? `Oversight Slice — ${scoped.selectedStaffName}`
                  : `All-Clinic Rollup (${db.staff.length} Staff Across All Departments)`
                : scoped.isReceptionist
                ? 'Front Desk Operations — All Clinic Clients'
                : 'My Assigned Station Operations & Clients'}
            </h2>
            <p className="text-xs text-[#6E5641] mt-1">
              Showing <strong>{scoped.patients.length}</strong> client(s) • <strong>{activeCount}</strong> active in clinic •{' '}
              <strong>{todayBookings}</strong> bookings today • <strong>₹{totalRevenue.toLocaleString('en-IN')}</strong> billed
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {canAccessRoute(currentUser?.role || 'super_admin', '/op-registration') && (
                <button
                  onClick={() => navigate('/op-registration')}
                  className="px-5 py-2 rounded-full bg-[#F5B461] hover:bg-[#EDA64B] text-white font-bold text-xs uppercase tracking-wider shadow-xs cursor-pointer"
                >
                  + New OP Registration
                </button>
              )}
              {canAccessRoute(currentUser?.role || 'super_admin', '/token-queue') && (
                <button
                  onClick={() => navigate('/token-queue')}
                  className="px-5 py-2 rounded-full border border-[#D8C5AA] bg-white hover:bg-[#FAF4EA] text-[#5C3A1B] font-bold text-xs cursor-pointer"
                >
                  Open Live Queue
                </button>
              )}
            </div>
          </div>
          <img
            src="/images/heal-doctor-hero.jpg"
            alt="HEAL Clinician"
            className="relative z-10 hidden md:block h-36 w-auto object-contain rounded-xl mix-blend-multiply"
          />
        </div>

        {/* KPI Strip (Scoped to Role or Full Super Admin) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="bg-white rounded-2xl p-4 border border-[#E9DFCE] shadow-xs">
            <div className="text-xs font-medium text-[#7A5C43]">{scoped.isScoped ? 'My Clients' : 'Total Clients'}</div>
            <div className="text-2xl font-extrabold text-[#24160C] mt-1">{scoped.patients.length}</div>
            <div className="text-[11px] text-[#8B5A2B] mt-0.5">{scoped.visits.length} visits</div>
          </div>
          <div className="bg-[#FAF4EA] rounded-2xl p-4 border border-[#E6D5BA] shadow-xs">
            <div className="text-xs font-medium text-[#6E451E]">Active Queue</div>
            <div className="text-2xl font-extrabold text-[#24160C] mt-1">{activeCount}</div>
            <div className="text-[11px] text-[#8B5A2B] mt-0.5">In clinic right now</div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-[#E9DFCE] shadow-xs">
            <div className="text-xs font-medium text-[#7A5C43]">Today's Bookings</div>
            <div className="text-2xl font-extrabold text-[#24160C] mt-1">{todayBookings}</div>
            <div className="text-[11px] text-[#8B5A2B] mt-0.5">Doctor Calendar</div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-[#E9DFCE] shadow-xs">
            <div className="text-xs font-medium text-[#7A5C43]">In Observation</div>
            <div className="text-2xl font-extrabold text-[#24160C] mt-1">{obsCount}</div>
            <div className="text-[11px] text-[#8B5A2B] mt-0.5">Monitored bays</div>
          </div>
          <div className="bg-[#FFF7EA] rounded-2xl p-4 border border-[#F5D09B] shadow-xs">
            <div className="text-xs font-medium text-[#754922]">Billing Total</div>
            <div className="text-2xl font-extrabold text-[#24160C] mt-1">₹{totalRevenue.toLocaleString('en-IN')}</div>
            <div className="text-[11px] text-rose-600 font-semibold mt-0.5">Due: ₹{totalOutstanding.toLocaleString('en-IN')}</div>
          </div>
          <div className="bg-white rounded-2xl p-4 border border-[#E9DFCE] shadow-xs">
            <div className="text-xs font-medium text-[#7A5C43]">Follow-Ups Pending</div>
            <div className="text-2xl font-extrabold text-[#24160C] mt-1">{dueFollowUps}</div>
            <div className="text-[11px] text-[#8B5A2B] mt-0.5">Refills &amp; reviews</div>
          </div>
        </div>

        {/* SUPER ADMIN ONLY: Live Rollup Across ALL Doctors, Receptionists, Nurses, Pharmacy, Lab, Billing & Care Coordination */}
        {scoped.isSuperAdmin && (
          <div className="bg-white rounded-2xl border border-[#E9DFCE] p-4 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE6D8] pb-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#8B5A2B]" />
                <div>
                  <h2 className="font-heal-display text-lg font-bold text-[#24160C]">
                    Super Admin Oversight — Full Clinic Team ({doctors.length} Doctors • {receptionists.length} Receptionists • {nurses.length} Nurses • {pharmacists.length} Pharmacists • {labTechs.length} Lab • Billing &amp; Care)
                  </h2>
                  <p className="text-xs text-[#7A5C43]">
                    All receptionists can see &amp; manage all clinic patients (with desk attribution tracked per registration); Nurses remain scoped to their assigned station patients. Click any staff card to inspect their slice.
                  </p>
                </div>
              </div>
              {staffFilter !== 'all' && (
                <button
                  onClick={() => setStaffFilter('all')}
                  className="px-3 py-1.5 rounded-full bg-[#8B5A2B] text-white text-xs font-bold cursor-pointer"
                >
                  Show ALL Staff Data
                </button>
              )}
            </div>

            {/* Doctors Row */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#8B5A2B]">
                Consultant Physicians — {doctors.length} Doctors
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {doctors.map((doc) => {
                  const dept = db.departments.find((d) => d.id === doc.departmentId)?.name || 'Aesthetics';
                  const docVisits = db.visits.filter((v) => v.branchId === activeBranchId && v.doctorId === doc.id);
                  const docConsults = db.consultations.filter((c) => c.doctorId === doc.id);
                  const docSigned = docConsults.filter((c) => c.status === 'completed').length;
                  const docBookings = db.appointments.filter(
                    (a) => a.branchId === activeBranchId && a.doctorId === doc.id && a.slotDate === TODAY_ISO && a.status !== 'cancelled'
                  ).length;
                  const docBill = db.invoices
                    .filter((i) => i.visitId && docVisits.some((v) => v.id === i.visitId))
                    .reduce((s, inv) => s + computeInvoiceTotals(inv).netPayable, 0);
                  const docPatNames = db.patients
                    .filter((p) => docVisits.some((v) => v.patientId === p.id))
                    .map((p) => p.fullName);
                  const active = staffFilter === doc.id;
                  const inConsultTok = db.tokens.find(
                    (t) =>
                      t.branchId === activeBranchId &&
                      t.currentLocation === 'doctor_room' &&
                      t.status === 'in_progress' &&
                      db.visits.find((v) => v.id === t.visitId)?.doctorId === doc.id
                  );
                  const dutyState = inConsultTok
                    ? `In-Consult #${inConsultTok.tokenNumber}`
                    : (db.doctorDutyStatus || {})[doc.id] || 'Available';

                  return (
                    <div
                      key={doc.id}
                      onClick={() => setStaffFilter(active ? 'all' : doc.id)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        active ? 'bg-[#FAF4EA] border-[#8B5A2B] ring-1 ring-[#8B5A2B]' : 'bg-[#FAF7F2] border-[#E9DFCE] hover:border-[#8B5A2B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="font-bold text-xs text-[#24160C] truncate">{doc.fullName}</div>
                        <button
                          type="button"
                          disabled={Boolean(inConsultTok)}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleDoctorDuty(doc.id);
                          }}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 cursor-pointer disabled:cursor-default ${
                            inConsultTok
                              ? 'bg-teal-100 text-teal-800'
                              : dutyState === 'Break'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                          title={inConsultTok ? 'Currently in consultation' : 'Click to toggle Available / Break'}
                        >
                          {dutyState}
                        </button>
                      </div>
                      <div className="text-[10px] font-semibold text-[#8B5A2B] truncate">{dept} • {doc.employeeCode}</div>
                      <div className="mt-2 text-[11px] space-y-0.5 text-[#5C3A1B]">
                        <div>
                          Visits: <strong>{docVisits.length}</strong> • Signed EMR: <strong>{docSigned}</strong>
                        </div>
                        <div>
                          Bookings: <strong>{docBookings}</strong> • Billed: <strong>₹{docBill.toLocaleString('en-IN')}</strong>
                        </div>
                      </div>
                      <div className="mt-1.5 text-[10px] text-[#7A5C43] truncate">
                        {docPatNames.length ? docPatNames.join(', ') : 'Available for consults'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* 3 Receptionists Rollup */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#8B5A2B]">
                  Front Desk — {receptionists.length} Receptionists
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {receptionists.map((rec) => {
                    const recVisits = db.visits.filter((v) => v.registeredById === rec.id);
                    const recPatIds = new Set(recVisits.map((v) => v.patientId));
                    const recPatients = db.patients.filter(
                      (p) => p.assignedReceptionistId === rec.id || recPatIds.has(p.id)
                    );
                    const recBill = db.invoices
                      .filter((i) => i.visitId && recVisits.some((v) => v.id === i.visitId))
                      .reduce((s, inv) => s + computeInvoiceTotals(inv).netPayable, 0);
                    const active = staffFilter === rec.id;

                    return (
                      <button
                        key={rec.id}
                        onClick={() => setStaffFilter(active ? 'all' : rec.id)}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          active ? 'bg-[#FAF4EA] border-[#8B5A2B] ring-1 ring-[#8B5A2B]' : 'bg-[#FAF7F2] border-[#E9DFCE] hover:border-[#8B5A2B]'
                        }`}
                      >
                        <div className="font-bold text-xs text-[#24160C]">{rec.fullName}</div>
                        <div className="text-[10px] font-mono text-[#8B5A2B]">{rec.employeeCode}</div>
                        <div className="mt-2 text-xs space-y-0.5 text-[#5C3A1B]">
                          <div>Clients: <strong>{recPatients.length}</strong> ({recVisits.length} visits)</div>
                          <div>Billed: <strong>₹{recBill.toLocaleString('en-IN')}</strong></div>
                        </div>
                        <div className="mt-1.5 text-[10px] text-[#7A5C43] truncate">
                          {recPatients.map((p) => p.fullName).join(', ')}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3 Nurses Rollup */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#8B5A2B]">
                  Nursing Station — {nurses.length} Nurses
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {nurses.map((nur) => {
                    const nVitals = db.vitals.filter((v) => v.assignedNurseId === nur.id);
                    const nProcs = db.procedures.filter((p) => p.assignedNurseId === nur.id);
                    const nObs = db.observations.filter((o) => o.assignedNurseId === nur.id);
                    const nPatIds = new Set([
                      ...nVitals.map((v) => v.patientId),
                      ...nProcs.map((p) => p.patientId),
                      ...nObs.map((o) => o.patientId),
                    ]);
                    const nNames = db.patients.filter((p) => nPatIds.has(p.id)).map((p) => p.fullName);
                    const active = staffFilter === nur.id;

                    return (
                      <button
                        key={nur.id}
                        onClick={() => setStaffFilter(active ? 'all' : nur.id)}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                          active ? 'bg-[#FAF4EA] border-[#8B5A2B] ring-1 ring-[#8B5A2B]' : 'bg-[#FAF7F2] border-[#E9DFCE] hover:border-[#8B5A2B]'
                        }`}
                      >
                        <div className="font-bold text-xs text-[#24160C]">{nur.fullName}</div>
                        <div className="text-[10px] font-mono text-[#8B5A2B]">{nur.employeeCode}</div>
                        <div className="mt-2 text-[11px] space-y-0.5 text-[#5C3A1B]">
                          <div>Vitals: <strong>{nVitals.length}</strong> • Proc: <strong>{nProcs.length}</strong></div>
                          <div>Observation Bays: <strong>{nObs.length}</strong></div>
                        </div>
                        <div className="mt-1.5 text-[10px] text-[#7A5C43] truncate">
                          {nNames.join(', ')}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Pharmacy, Laboratory, Billing Cashier, Care Coordinator & Branch Manager */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-[#8B5A2B]">
                Pharmacy ({pharmacists.length}), Laboratory ({labTechs.length}), Billing, Care Coordination &amp; Branch Management
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {pharmacists.map((phm) => {
                  const dispensed = db.pharmacyOrders.filter(
                    (o) => o.branchId === activeBranchId && o.status === 'dispensed' && o.dispensedBy === phm.fullName
                  );
                  const pendingRx = db.pharmacyOrders.filter((o) => o.branchId === activeBranchId && o.status === 'pending');
                  const dispensedTotal = dispensed.reduce((s, o) => s + o.totalAmount, 0);
                  const active = staffFilter === phm.id;

                  return (
                    <button
                      key={phm.id}
                      onClick={() => setStaffFilter(active ? 'all' : phm.id)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        active ? 'bg-[#FAF4EA] border-[#8B5A2B] ring-1 ring-[#8B5A2B]' : 'bg-[#FAF7F2] border-[#E9DFCE] hover:border-[#8B5A2B]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#8B5A2B]">Pharmacist</span>
                        <span className="text-[10px] font-mono text-[#9A8068]">{phm.employeeCode}</span>
                      </div>
                      <div className="font-bold text-xs text-[#24160C] mt-0.5">{phm.fullName}</div>
                      <div className="mt-2 text-[11px] space-y-0.5 text-[#5C3A1B]">
                        <div>Dispensed: <strong>{dispensed.length}</strong> (₹{dispensedTotal.toLocaleString('en-IN')})</div>
                        <div>Queue Pending: <strong>{pendingRx.length}</strong> Rx</div>
                      </div>
                    </button>
                  );
                })}

                {labTechs.map((lab) => {
                  const completed = db.labOrders.filter(
                    (l) => l.branchId === activeBranchId && l.status === 'completed' && l.completedBy === lab.fullName
                  );
                  const pendingLab = db.labOrders.filter((l) => l.branchId === activeBranchId && l.status !== 'completed');
                  const active = staffFilter === lab.id;

                  return (
                    <button
                      key={lab.id}
                      onClick={() => setStaffFilter(active ? 'all' : lab.id)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        active ? 'bg-[#FAF4EA] border-[#8B5A2B] ring-1 ring-[#8B5A2B]' : 'bg-[#FAF7F2] border-[#E9DFCE] hover:border-[#8B5A2B]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#8B5A2B]">Lab Technician</span>
                        <span className="text-[10px] font-mono text-[#9A8068]">{lab.employeeCode}</span>
                      </div>
                      <div className="font-bold text-xs text-[#24160C] mt-0.5">{lab.fullName}</div>
                      <div className="mt-2 text-[11px] space-y-0.5 text-[#5C3A1B]">
                        <div>Published Reports: <strong>{completed.length}</strong></div>
                        <div>Active Samples: <strong>{pendingLab.length}</strong></div>
                      </div>
                    </button>
                  );
                })}

                {cashiers.map((csh) => {
                  const collectedTx = db.invoices
                    .filter((i) => i.branchId === activeBranchId)
                    .flatMap((i) => i.transactions)
                    .filter((tx) => tx.direction === 'payment' && tx.collectedBy === csh.fullName);
                  const collectedAmt = collectedTx.reduce((s, t) => s + t.amount, 0);
                  const openInvoices = db.invoices.filter((i) => i.branchId === activeBranchId && i.status !== 'paid').length;
                  const active = staffFilter === csh.id;

                  return (
                    <button
                      key={csh.id}
                      onClick={() => setStaffFilter(active ? 'all' : csh.id)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        active ? 'bg-[#FAF4EA] border-[#8B5A2B] ring-1 ring-[#8B5A2B]' : 'bg-[#FAF7F2] border-[#E9DFCE] hover:border-[#8B5A2B]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#8B5A2B]">Billing Cashier</span>
                        <span className="text-[10px] font-mono text-[#9A8068]">{csh.employeeCode}</span>
                      </div>
                      <div className="font-bold text-xs text-[#24160C] mt-0.5">{csh.fullName}</div>
                      <div className="mt-2 text-[11px] space-y-0.5 text-[#5C3A1B]">
                        <div>Collected: <strong>₹{collectedAmt.toLocaleString('en-IN')}</strong> ({collectedTx.length} tx)</div>
                        <div>Open Bills: <strong>{openInvoices}</strong></div>
                      </div>
                    </button>
                  );
                })}

                {coordinators.map((crd) => {
                  const branchFu = db.followUps.filter((f) => f.branchId === activeBranchId);
                  const pendingFu = branchFu.filter((f) => f.status === 'Pending').length;
                  const openFb = db.feedbacks.filter((f) => f.branchId === activeBranchId && !f.resolved).length;
                  const active = staffFilter === crd.id;

                  return (
                    <button
                      key={crd.id}
                      onClick={() => setStaffFilter(active ? 'all' : crd.id)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        active ? 'bg-[#FAF4EA] border-[#8B5A2B] ring-1 ring-[#8B5A2B]' : 'bg-[#FAF7F2] border-[#E9DFCE] hover:border-[#8B5A2B]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-[#8B5A2B]">Care Coordinator</span>
                        <span className="text-[10px] font-mono text-[#9A8068]">{crd.employeeCode}</span>
                      </div>
                      <div className="font-bold text-xs text-[#24160C] mt-0.5">{crd.fullName}</div>
                      <div className="mt-2 text-[11px] space-y-0.5 text-[#5C3A1B]">
                        <div>Follow-Ups: <strong>{branchFu.length}</strong> ({pendingFu} due)</div>
                        <div>Feedback Reviews: <strong>{openFb}</strong></div>
                      </div>
                    </button>
                  );
                })}

                {managers.map((mgr) => (
                  <div
                    key={mgr.id}
                    className="text-left p-3 rounded-xl border bg-[#FAF7F2] border-[#E9DFCE]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase text-[#8B5A2B]">Branch Manager</span>
                      <span className="text-[10px] font-mono text-[#9A8068]">{mgr.employeeCode}</span>
                    </div>
                    <div className="font-bold text-xs text-[#24160C] mt-0.5">{mgr.fullName}</div>
                    <div className="mt-2 text-[11px] space-y-0.5 text-[#5C3A1B]">
                      <div>Scope: <strong>Full Branch</strong></div>
                      <div>Approvals: <strong>50% / Credit / Refund</strong></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Module Launchpad */}
        <div>
          <h2 className="font-heal-display text-lg font-bold text-[#24160C] mb-3">Quick Launch Modules (Filtered by Your Role)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {quickCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.path}
                  onClick={() => navigate(card.path)}
                  className="bg-white rounded-2xl p-4 border border-[#E9DFCE] hover:border-[#8B5A2B] hover:shadow-md transition-all text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${card.color} text-white flex items-center justify-center shadow-xs`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#CBB89E] group-hover:text-[#8B5A2B] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div className="font-bold text-sm text-[#24160C] mt-3">{card.label}</div>
                  <div className="text-xs text-[#7A5C43] mt-0.5">{card.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Alerts + Audit Trail */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-[#E9DFCE] p-4">
            <h3 className="text-sm font-bold text-[#24160C] mb-3 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#C8843A]" />
              Active Clinical &amp; Operational Alerts
            </h3>
            <div className="space-y-2 text-xs">
              {scoped.observations
                .filter((o) => o.status !== 'completed')
                .map((o) => {
                  const pat = db.patients.find((p) => p.id === o.patientId);
                  return (
                    <div key={o.id} className="p-2.5 rounded-xl bg-[#FAF4EA] border border-[#E6D5BA] flex items-center justify-between">
                      <div>
                        <span className="font-bold text-[#24160C]">{pat?.fullName}</span> • {o.bayNo} ({o.reason})
                      </div>
                      <button
                        onClick={() => navigate('/nursing/observation')}
                        className="px-3 py-1 rounded-full bg-[#F5B461] text-white font-bold text-[11px] cursor-pointer"
                      >
                        Open
                      </button>
                    </div>
                  );
                })}
              {db.feedbacks
                .filter((f) => f.branchId === activeBranchId && f.rating <= 2 && !f.resolved)
                .map((f) => (
                  <div key={f.id} className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-rose-900">Negative Feedback ({f.rating}/5):</span> {f.comment}
                    </div>
                    <button
                      onClick={() => navigate('/follow-up')}
                      className="px-3 py-1 rounded-full bg-rose-600 text-white font-bold text-[11px] cursor-pointer"
                    >
                      Review
                    </button>
                  </div>
                ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E9DFCE] p-4">
            <h3 className="text-sm font-bold text-[#24160C] mb-3">Recent System Audit Trail</h3>
            <div className="space-y-2 max-h-52 overflow-y-auto text-xs">
              {db.auditLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="p-2 rounded-lg bg-[#FAF7F2] border border-[#EFE6D8] flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-[#24160C]">{log.actorName}</span>{' '}
                    <span className="text-[#8B5A2B]">({log.action})</span> — {log.summary}
                  </div>
                  <span className="text-[10px] text-[#9A8068] shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
};
