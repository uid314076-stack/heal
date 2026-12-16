import { useMemo } from 'react';
import { useClinic } from '../context/clinicContextCore';

/**
 * Centralized RBAC row-level scoping hook:
 * - Receptionist (any number of front-desk staff): can view ALL clinic patients, visits, tokens, appointments & bills
 *   (individual registrations/payments remain attributed to the receptionist who handled them for audit & Super Admin)
 * - Nurse: sees only patients, vitals, procedures, observations & tokens assigned to them
 * - Super Admin / Branch Manager: sees ALL records by default, or can filter by ANY staff member
 *   (Receptionist, Nurse, Doctor, Pharmacist, Lab Tech, Cashier, Care Coordinator)
 */
export function useScopedData(adminStaffFilterId = 'all') {
  const { db, currentUser, activeBranchId } = useClinic();

  return useMemo(() => {
    const branchVisits = db.visits.filter((v) => v.branchId === activeBranchId);
    const branchAppointments = db.appointments.filter((a) => a.branchId === activeBranchId);
    const branchVitals = db.vitals.filter((v) => v.branchId === activeBranchId);
    const branchProcs = db.procedures.filter((p) => p.branchId === activeBranchId);
    const branchObs = db.observations.filter((o) => o.branchId === activeBranchId);
    const branchNursingMeds = (db.nursingMedOrders || []).filter((m) => m.branchId === activeBranchId);
    const branchNursingAdvice = (db.nursingAdvice || []).filter((n) => n.branchId === activeBranchId);
    const branchTokens = db.tokens.filter((t) => t.branchId === activeBranchId);
    const branchInvoices = db.invoices.filter((i) => i.branchId === activeBranchId);
    const branchFollowUps = db.followUps.filter((f) => f.branchId === activeBranchId);
    const branchLabOrders = db.labOrders.filter((l) => l.branchId === activeBranchId);
    const branchPharmOrders = db.pharmacyOrders.filter((p) => p.branchId === activeBranchId);
    const branchVisitIdSet = new Set(branchVisits.map((v) => v.id));
    const branchConsultations = db.consultations.filter((c) => branchVisitIdSet.has(c.visitId));

    const isSuperAdmin = currentUser?.role === 'super_admin' || currentUser?.role === 'branch_manager';
    const isReceptionist = currentUser?.role === 'receptionist';
    const isNurse = currentUser?.role === 'nurse';

    const selectedAdminTarget =
      isSuperAdmin && adminStaffFilterId !== 'all'
        ? db.staff.find((s) => s.id === adminStaffFilterId)
        : undefined;

    const effectiveRecId =
      isSuperAdmin && selectedAdminTarget?.role === 'receptionist'
        ? selectedAdminTarget.id
        : null;

    const effectiveNurseId = isNurse
      ? currentUser.id
      : selectedAdminTarget?.role === 'nurse'
      ? selectedAdminTarget.id
      : null;

    const effectiveDoctorId =
      selectedAdminTarget?.role === 'doctor' ? selectedAdminTarget.id : null;

    const effectivePharmacist =
      selectedAdminTarget?.role === 'pharmacist' ? selectedAdminTarget : null;

    const effectiveLabTech =
      selectedAdminTarget?.role === 'lab_tech' ? selectedAdminTarget : null;

    const effectiveCashier =
      selectedAdminTarget?.role === 'cashier' ? selectedAdminTarget : null;

    const effectiveCoordinator =
      selectedAdminTarget?.role === 'coordinator' ? selectedAdminTarget : null;

    let visits = branchVisits;
    let appointments = branchAppointments;
    let vitals = branchVitals;
    let procedures = branchProcs;
    let observations = branchObs;
    let nursingMedOrders = branchNursingMeds;
    let nursingAdvice = branchNursingAdvice;
    let labOrders = branchLabOrders;
    let pharmacyOrders = branchPharmOrders;
    let consultations = branchConsultations;
    let patients = db.patients;
    let invoices = branchInvoices;
    let followUps = branchFollowUps;

    if (effectiveRecId) {
      visits = branchVisits.filter((v) => v.registeredById === effectiveRecId);
      appointments = branchAppointments.filter((a) => a.bookedById === effectiveRecId);
      const visitIds = new Set(visits.map((v) => v.id));
      const patIds = new Set<string>([
        ...db.patients.filter((p) => p.assignedReceptionistId === effectiveRecId).map((p) => p.id),
        ...visits.map((v) => v.patientId),
        ...appointments.map((a) => a.patientId),
      ]);
      patients = db.patients.filter((p) => patIds.has(p.id));
      vitals = branchVitals.filter((vt) => visitIds.has(vt.visitId));
      procedures = branchProcs.filter((pr) => visitIds.has(pr.visitId));
      observations = branchObs.filter((ob) => visitIds.has(ob.visitId));
      labOrders = branchLabOrders.filter((l) => visitIds.has(l.visitId));
      pharmacyOrders = branchPharmOrders.filter((p) => visitIds.has(p.visitId));
      consultations = branchConsultations.filter((c) => visitIds.has(c.visitId));
    } else if (effectiveNurseId) {
      vitals = branchVitals.filter((vt) => vt.assignedNurseId === effectiveNurseId);
      procedures = branchProcs.filter((pr) => pr.assignedNurseId === effectiveNurseId);
      observations = branchObs.filter((ob) => ob.assignedNurseId === effectiveNurseId);
      nursingMedOrders = branchNursingMeds.filter((nm) => !nm.assignedNurseId || nm.assignedNurseId === effectiveNurseId);

      const visitIds = new Set<string>([
        ...branchVisits.filter((v) => v.assignedNurseId === effectiveNurseId).map((v) => v.id),
        ...vitals.map((v) => v.visitId),
        ...procedures.map((p) => p.visitId),
        ...observations.map((o) => o.visitId),
      ]);
      visits = branchVisits.filter((v) => visitIds.has(v.id));
      const patIds = new Set(visits.map((v) => v.patientId));
      patients = db.patients.filter((p) => patIds.has(p.id));
      appointments = branchAppointments.filter((a) => patIds.has(a.patientId));
      labOrders = branchLabOrders.filter((l) => visitIds.has(l.visitId));
      pharmacyOrders = branchPharmOrders.filter((p) => visitIds.has(p.visitId));
      consultations = branchConsultations.filter((c) => visitIds.has(c.visitId));
    } else if (effectiveDoctorId) {
      visits = branchVisits.filter((v) => v.doctorId === effectiveDoctorId);
      appointments = branchAppointments.filter((a) => a.doctorId === effectiveDoctorId);
      const visitIds = new Set(visits.map((v) => v.id));
      const patIds = new Set<string>([
        ...visits.map((v) => v.patientId),
        ...appointments.map((a) => a.patientId),
      ]);
      patients = db.patients.filter((p) => patIds.has(p.id));
      vitals = branchVitals.filter((vt) => visitIds.has(vt.visitId));
      procedures = branchProcs.filter((pr) => visitIds.has(pr.visitId) || pr.orderedByDoctorId === effectiveDoctorId);
      observations = branchObs.filter((ob) => visitIds.has(ob.visitId) || ob.referredByDoctorId === effectiveDoctorId);
      labOrders = branchLabOrders.filter((l) => l.doctorId === effectiveDoctorId);
      pharmacyOrders = branchPharmOrders.filter((p) => p.doctorId === effectiveDoctorId);
      consultations = branchConsultations.filter((c) => c.doctorId === effectiveDoctorId);
    } else if (effectivePharmacist) {
      pharmacyOrders = branchPharmOrders.filter(
        (p) => p.dispensedBy === effectivePharmacist.fullName || p.status === 'pending'
      );
      const visitIds = new Set(pharmacyOrders.map((p) => p.visitId));
      visits = branchVisits.filter((v) => visitIds.has(v.id));
      const patIds = new Set(pharmacyOrders.map((p) => p.patientId));
      patients = db.patients.filter((p) => patIds.has(p.id));
      appointments = branchAppointments.filter((a) => patIds.has(a.patientId));
      vitals = branchVitals.filter((vt) => visitIds.has(vt.visitId));
      procedures = branchProcs.filter((pr) => visitIds.has(pr.visitId));
      observations = branchObs.filter((ob) => visitIds.has(ob.visitId));
      labOrders = branchLabOrders.filter((l) => visitIds.has(l.visitId));
      consultations = branchConsultations.filter((c) => visitIds.has(c.visitId));
    } else if (effectiveLabTech) {
      labOrders = branchLabOrders.filter(
        (l) => l.completedBy === effectiveLabTech.fullName || l.status !== 'completed'
      );
      const visitIds = new Set(labOrders.map((l) => l.visitId));
      visits = branchVisits.filter((v) => visitIds.has(v.id));
      const patIds = new Set(labOrders.map((l) => l.patientId));
      patients = db.patients.filter((p) => patIds.has(p.id));
      appointments = branchAppointments.filter((a) => patIds.has(a.patientId));
      vitals = branchVitals.filter((vt) => visitIds.has(vt.visitId));
      procedures = branchProcs.filter((pr) => visitIds.has(pr.visitId));
      observations = branchObs.filter((ob) => visitIds.has(ob.visitId));
      pharmacyOrders = branchPharmOrders.filter((p) => visitIds.has(p.visitId));
      consultations = branchConsultations.filter((c) => visitIds.has(c.visitId));
    } else if (effectiveCashier) {
      invoices = branchInvoices.filter(
        (inv) =>
          inv.transactions.some((tx) => tx.collectedBy === effectiveCashier.fullName) ||
          inv.status !== 'paid'
      );
      const visitIds = new Set(invoices.map((i) => i.visitId).filter(Boolean) as string[]);
      const patIds = new Set(invoices.map((i) => i.patientId));
      visits = branchVisits.filter((v) => visitIds.has(v.id));
      patients = db.patients.filter((p) => patIds.has(p.id));
      appointments = branchAppointments.filter((a) => patIds.has(a.patientId));
      vitals = branchVitals.filter((vt) => visitIds.has(vt.visitId));
      procedures = branchProcs.filter((pr) => visitIds.has(pr.visitId));
      observations = branchObs.filter((ob) => visitIds.has(ob.visitId));
      labOrders = branchLabOrders.filter((l) => visitIds.has(l.visitId));
      pharmacyOrders = branchPharmOrders.filter((p) => visitIds.has(p.visitId));
      consultations = branchConsultations.filter((c) => visitIds.has(c.visitId));
    } else if (effectiveCoordinator) {
      const patIds = new Set(branchFollowUps.map((f) => f.patientId));
      patients = db.patients.filter((p) => patIds.has(p.id));
      visits = branchVisits.filter((v) => patIds.has(v.patientId));
      appointments = branchAppointments.filter((a) => patIds.has(a.patientId));
      const visitIds = new Set(visits.map((v) => v.id));
      vitals = branchVitals.filter((vt) => visitIds.has(vt.visitId));
      procedures = branchProcs.filter((pr) => visitIds.has(pr.visitId));
      observations = branchObs.filter((ob) => visitIds.has(ob.visitId));
      labOrders = branchLabOrders.filter((l) => visitIds.has(l.visitId));
      pharmacyOrders = branchPharmOrders.filter((p) => visitIds.has(p.visitId));
      consultations = branchConsultations.filter((c) => visitIds.has(c.visitId));
    }

    const scopedVisitIds = new Set(visits.map((v) => v.id));
    const scopedPatientIds = new Set(patients.map((p) => p.id));
    const hasFilter = Boolean(
      effectiveRecId ||
        effectiveNurseId ||
        effectiveDoctorId ||
        effectivePharmacist ||
        effectiveLabTech ||
        effectiveCashier ||
        effectiveCoordinator
    );

    const tokens = hasFilter
      ? branchTokens.filter((t) => scopedVisitIds.has(t.visitId))
      : branchTokens;

    if (!effectiveCashier) {
      invoices = hasFilter
        ? branchInvoices.filter((i) => (i.visitId && scopedVisitIds.has(i.visitId)) || scopedPatientIds.has(i.patientId))
        : branchInvoices;
    }

    if (!effectiveCoordinator) {
      followUps = hasFilter
        ? branchFollowUps.filter((f) => scopedPatientIds.has(f.patientId))
        : branchFollowUps;
    }

    return {
      isSuperAdmin,
      isReceptionist,
      isNurse,
      isScoped: hasFilter,
      selectedStaffName: selectedAdminTarget?.fullName || null,
      patients,
      visits,
      appointments,
      tokens,
      vitals,
      procedures,
      observations,
      nursingMedOrders,
      nursingAdvice,
      consultations,
      labOrders,
      pharmacyOrders,
      invoices,
      followUps,
    };
  }, [db, currentUser, activeBranchId, adminStaffFilterId]);
}
