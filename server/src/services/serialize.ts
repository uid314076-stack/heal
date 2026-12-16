/**
 * Prisma rows -> legacy ClinicDatabase wire shapes.
 *
 * The React client was written against the localStorage fixture shape, so the
 * API serializers translate enum keys, decimals and dates back into that exact
 * shape while keeping the database normalized.
 */

function iso(value: Date | null | undefined): string | undefined {
  return value ? value.toISOString() : undefined;
}

function dateOnly(value: Date | null | undefined): string | undefined {
  return value ? value.toISOString().slice(0, 10) : undefined;
}

function num(value: unknown): number {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function numOpt(value: unknown): number | undefined {
  if (value === null || value === undefined) return undefined;
  return Number(value);
}

function jsonArray<T = string>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function jsonObject<T>(value: unknown): T | undefined {
  if (value === null || value === undefined) return undefined;
  return value as T;
}

const VISIT_TYPE: Record<string, string> = {
  New_Visit: 'New Visit',
  Revisit: 'Revisit',
  Renewal: 'Renewal',
  Outpatient: 'Outpatient',
};

const APPOINTMENT_VISIT_TYPE: Record<string, string> = {
  ...VISIT_TYPE,
  Follow_up: 'Follow-up',
  Procedure: 'Procedure',
};

const OUTPATIENT_PURPOSE: Record<string, string> = {
  Laboratory: 'Laboratory',
  Pharmacy: 'Pharmacy',
  Procedure_Dressing: 'Procedure / Dressing',
};

const VISIT_SOURCE: Record<string, string> = {
  Walk_in: 'Walk-in',
  Appointment: 'Appointment',
  Phone_Booking: 'Phone Booking',
  WhatsApp_Booking: 'WhatsApp Booking',
  Emergency: 'Emergency',
  Doctor_Referral: 'Doctor Referral',
  Health_Camp: 'Health Camp',
};

const SLOT_BLOCK_TYPE: Record<string, string> = {
  Blocked: 'Blocked',
  Leave_Unavailable: 'Leave / Unavailable',
};

const NURSING_ADVICE_SOURCE: Record<string, string> = {
  EMR_Advice: 'EMR Advice',
  Vitals_Alert: 'Vitals Alert',
  Post_Procedure: 'Post-Procedure',
  Consultation: 'Consultation',
};

const OBSERVATION_SOURCE: Record<string, string> = {
  Doctor_Referral: 'Doctor Referral',
  Nursing_Initiated: 'Nursing Initiated',
  Post_Procedure: 'Post Procedure',
  Emergency_Other: 'Emergency / Other',
};

const DOCTOR_REVIEW: Record<string, string> = {
  Not_Required: 'Not Required',
  Pending_Doctor_Review: 'Pending Doctor Review',
  Reviewed_Cleared: 'Reviewed & Cleared by Doctor',
};

const NOTE_CATEGORY: Record<string, string> = {
  Clinical_Alert: 'Clinical Alert',
  Nursing_Note: 'Nursing Note',
  Front_Desk: 'Front Desk',
  Billing_Credit: 'Billing / Credit',
};

const FOLLOWUP_STATUS: Record<string, string> = {
  Pending: 'Pending',
  Scheduled: 'Scheduled',
  Sent: 'Sent',
  Completed: 'Completed',
  No_Answer: 'No Answer',
};

function formatClockUtc(value: Date): string {
  const hours = value.getUTCHours();
  const minutes = String(value.getUTCMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(h12).padStart(2, '0')}:${minutes} ${suffix}`;
}

export function serializeBranch(b: any) {
  return {
    id: b.id,
    code: b.code,
    name: b.name,
    city: b.city,
    phone: b.phone,
    address: b.address,
    patientAccessMode: b.patientAccessMode,
  };
}

export function serializeDepartment(d: any) {
  return {
    id: d.id,
    code: d.code,
    name: d.name,
    revisitWindowDays: d.revisitWindowDays,
  };
}

/** Explicit allow-list: password and PIN hashes never leave the server. */
export function serializeStaff(s: any) {
  return {
    id: s.id,
    employeeCode: s.employeeCode,
    fullName: s.fullName,
    role: s.role,
    phone: s.phone,
    defaultBranchId: s.defaultBranchId,
    allBranchesAccess: s.allBranchesAccess,
    isSupervisor: s.isSupervisor,
    departmentId: s.departmentId ?? undefined,
    qualification: s.qualification ?? undefined,
    slotDurationMin: s.slotDurationMin ?? undefined,
    consultFeeNew: numOpt(s.consultFeeNew),
    consultFeeRevisit: numOpt(s.consultFeeRevisit),
    consultFeeRenewal: numOpt(s.consultFeeRenewal),
  };
}

export function serializeService(s: any) {
  return {
    id: s.id,
    code: s.code,
    name: s.name,
    billingDept: s.billingDept,
    procedureType: s.procedureType ?? undefined,
    defaultRate: num(s.defaultRate),
    consentRequired: s.consentRequired,
    defaultDurationMin: s.defaultDurationMin ?? undefined,
  };
}

export function serializeConsumable(c: any) {
  return {
    id: c.id,
    sku: c.sku,
    name: c.name,
    unit: c.unit,
    defaultRate: num(c.defaultRate),
    requiresBatchExpiry: c.requiresBatchExpiry,
    batchNo: c.batchNo,
    expiryDate: dateOnly(c.expiryDate),
    qtyOnHand: c.qtyOnHand,
  };
}

export function serializeMedicine(m: any) {
  return {
    id: m.id,
    name: m.name,
    form: m.form,
    displayName: m.displayName,
    defaultStrength: m.defaultStrength,
    defaultFrequency: m.defaultFrequency,
    isChronicRefillable: m.isChronicRefillable,
    requiresObservation: m.requiresObservation,
    unitPrice: num(m.unitPrice),
    ...(m.batches
      ? {
          batches: m.batches.map((b: any) => ({
            batchNo: b.batchNo,
            expiryDate: dateOnly(b.expiryDate),
            qtyAvailable: b.qtyAvailable,
          })),
        }
      : {}),
  };
}

export function serializeMessageTemplate(t: any) {
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    source: t.source,
    channel: t.channel,
    bodyTemplate: t.bodyTemplate,
    containsPhi: t.containsPhi,
  };
}

export function serializePatient(p: any) {
  return {
    id: p.id,
    pid: p.pid,
    latestOpCode: p.latestOpCode,
    fullName: p.fullName,
    mobile: p.mobile,
    alternatePhone: p.alternatePhone ?? undefined,
    place: p.place,
    dob: dateOnly(p.dob),
    dobIsEstimated: p.dobIsEstimated,
    ageValue: p.ageValue,
    ageUnit: p.ageUnit,
    sex: p.sex,
    bloodGroup: p.bloodGroup ?? undefined,
    idProofType: p.idProofType ?? undefined,
    idProofNo: p.idProofNo ?? undefined,
    address: p.address ?? undefined,
    pinCode: p.pinCode ?? undefined,
    guardianName: p.guardianName ?? undefined,
    guardianRelationship: p.guardianRelationship ?? undefined,
    guardianMobile: p.guardianMobile ?? undefined,
    noKnownAllergies: p.noKnownAllergies,
    allergies: (p.allergies ?? []).map((a: any) => a.name),
    noKnownComorbidities: p.noKnownComorbidities,
    comorbidities: (p.comorbidities ?? []).map((c: any) => c.name),
    noCurrentMedicines: p.noCurrentMedicines,
    currentMedicines: (p.medicines ?? []).map((m: any) => ({
      id: m.id,
      medicineLabel: m.medicineLabel,
      strength: m.strength,
      frequency: m.frequency,
      sourceKind: m.sourceKind,
    })),
    clinicalInfoVerified: p.clinicalInfoVerified,
    whatsappOptIn: p.whatsappOptIn,
    documents: (p.documents ?? []).map((d: any) => ({
      id: d.id,
      docType: d.docType,
      title: d.title,
      uploadedAt: iso(d.uploadedAt),
      uploadedBy: d.uploadedBy,
      notes: d.notes ?? undefined,
      fileName: d.fileName ?? undefined,
      mimeType: d.mimeType ?? undefined,
      dataUrl: d.dataUrl ?? undefined,
    })),
    notes: (p.notes ?? []).map((n: any) => ({
      id: n.id,
      category: NOTE_CATEGORY[n.category] ?? n.category,
      text: n.text,
      createdBy: n.createdBy,
      createdAt: iso(n.createdAt),
    })),
    createdAt: iso(p.createdAt),
    createdBy: p.createdBy,
    assignedReceptionistId: p.assignedReceptionistId ?? undefined,
  };
}

export function serializeAppointment(a: any) {
  return {
    id: a.id,
    aptCode: a.aptCode,
    branchId: a.branchId,
    patientId: a.patientId,
    departmentId: a.departmentId,
    doctorId: a.doctorId,
    slotDate: dateOnly(a.slotDate),
    session: a.session,
    slotTime: a.slotTime,
    visitType: APPOINTMENT_VISIT_TYPE[a.visitType] ?? a.visitType,
    status: a.status,
    notes: a.notes ?? undefined,
    bookedBy: a.bookedBy,
    bookedById: a.bookedById ?? undefined,
    createdAt: iso(a.createdAt),
  };
}

export function serializeSlotBlock(b: any) {
  return {
    id: b.id,
    branchId: b.branchId,
    doctorId: b.doctorId,
    blockDate: dateOnly(b.blockDate),
    slotTime: b.slotTime,
    blockType: SLOT_BLOCK_TYPE[b.blockType] ?? b.blockType,
    reason: b.reason,
  };
}

export function serializeVisit(v: any) {
  return {
    id: v.id,
    opCode: v.opCode,
    visitCode: v.visitCode,
    branchId: v.branchId,
    patientId: v.patientId,
    appointmentId: v.appointmentId ?? undefined,
    departmentId: v.departmentId,
    doctorId: v.doctorId,
    visitType: VISIT_TYPE[v.visitType] ?? v.visitType,
    outpatientPurpose: v.outpatientPurpose
      ? OUTPATIENT_PURPOSE[v.outpatientPurpose] ?? v.outpatientPurpose
      : undefined,
    source: VISIT_SOURCE[v.source] ?? v.source,
    reasonForVisit: v.reasonForVisit,
    status: v.status,
    triage: v.triage,
    registeredBy: v.registeredBy,
    registeredById: v.registeredById ?? undefined,
    registeredByCode: v.registeredByCode,
    assignedNurseId: v.assignedNurseId ?? undefined,
    registeredAt: iso(v.registeredAt),
    lastModifiedAt: iso(v.lastModifiedAt),
    completedAt: iso(v.completedAt),
  };
}

export function serializeQueueToken(t: any) {
  return {
    id: t.id,
    visitId: t.visitId,
    branchId: t.branchId,
    queueDate: dateOnly(t.queueDate),
    tokenNumber: t.tokenNumber,
    currentLocation: t.currentLocation,
    status: t.status,
    priorityRank: t.priorityRank,
    holdReason: t.holdReason ?? undefined,
    cancelReason: t.cancelReason ?? undefined,
    notes: (t.notes ?? []).map((n: any) => n.note),
    stageEvents: (t.stageEvents ?? []).map((e: any) => ({
      location: e.location,
      enteredAt: iso(e.enteredAt),
      exitedAt: iso(e.exitedAt),
      handledBy: e.handledBy ?? undefined,
    })),
    issuedAt: iso(t.issuedAt),
  };
}

export function serializeVitals(v: any) {
  return {
    id: v.id,
    visitId: v.visitId,
    patientId: v.patientId,
    branchId: v.branchId,
    bpSystolic: v.bpSystolic ?? undefined,
    bpDiastolic: v.bpDiastolic ?? undefined,
    pulseBpm: v.pulseBpm ?? undefined,
    tempC: numOpt(v.tempC),
    spo2Pct: v.spo2Pct ?? undefined,
    spo2OnOxygen: v.spo2OnOxygen,
    respRate: v.respRate ?? undefined,
    weightKg: numOpt(v.weightKg),
    heightCm: numOpt(v.heightCm),
    bmi: numOpt(v.bmi),
    bloodSugarType: v.bloodSugarType ?? undefined,
    bloodSugarMgdl: v.bloodSugarMgdl ?? undefined,
    painScore: v.painScore ?? undefined,
    gcsEye: v.gcsEye ?? undefined,
    gcsVerbal: v.gcsVerbal ?? undefined,
    gcsMotor: v.gcsMotor ?? undefined,
    fallRisk: v.fallRisk ?? undefined,
    triage: v.triage,
    remarks: v.remarks ?? undefined,
    status: v.status,
    assignedNurseId: v.assignedNurseId ?? undefined,
    recordedBy: v.recordedBy ?? undefined,
    recordedByCode: v.recordedByCode ?? undefined,
    startedAt: iso(v.startedAt),
    savedAt: iso(v.savedAt),
  };
}

export function serializePrescriptionLine(l: any) {
  return {
    id: l.id,
    route: l.route ?? undefined,
    form: l.form ?? undefined,
    medicineName: l.medicineName,
    strength: l.strength,
    dosagePattern: l.dosagePattern,
    frequency: l.frequency,
    durationDays: l.durationDays,
    qty: l.qty,
    isChronicRefillable: l.isChronicRefillable,
    instructions: l.instructions ?? undefined,
    ivfFluid: l.ivfFluid ?? undefined,
    ivfVolumeMl: l.ivfVolumeMl ?? undefined,
    flowRateMlHr: l.flowRateMlHr ?? undefined,
    ivfAddons: l.ivfAddons ?? undefined,
    bottles: l.bottles ?? undefined,
    nebMode: l.nebMode ?? undefined,
    nebAgents: jsonObject(l.nebAgents),
    injRoute: l.injRoute ?? undefined,
    adminMode: l.adminMode ?? undefined,
    adminFluid: l.adminFluid ?? undefined,
    adminNote: l.adminNote ?? undefined,
  };
}

export function serializeConsultation(c: any) {
  return {
    id: c.id,
    visitId: c.visitId,
    patientId: c.patientId,
    doctorId: c.doctorId,
    emrMode: c.emrMode ?? undefined,
    chiefComplaints: c.chiefComplaints,
    complaintList: jsonObject(c.complaintList),
    hpi: c.hpi ?? undefined,
    pastHistory: c.pastHistory ?? undefined,
    examFindings: c.examFindings ?? undefined,
    clinicalNotes: c.clinicalNotes,
    icd10Code: c.icd10Code,
    diagnosisText: c.diagnosisText,
    secondaryDiagnoses: jsonObject(c.secondaryDiagnoses),
    adviceLines: jsonObject(c.adviceLines),
    allergyOverrideReason: c.allergyOverrideReason ?? undefined,
    prescriptions: (c.prescriptions ?? []).map(serializePrescriptionLine),
    orderedLabServiceIds: jsonArray(c.orderedLabServiceIds),
    orderedProcedureServiceIds: jsonArray(c.orderedProcedureServiceIds),
    observationRequested: c.observationRequested,
    observationReason: c.observationReason ?? undefined,
    observationInstruction: c.observationInstruction ?? undefined,
    observationDurationMin: c.observationDurationMin ?? undefined,
    followupDate: dateOnly(c.followupDate),
    status: c.status,
    signedAt: iso(c.signedAt),
  };
}

export function serializeAddendum(a: any) {
  return {
    id: a.id,
    consultationId: a.consultationId,
    text: a.text,
    authorName: a.authorName,
    createdAt: iso(a.createdAt),
  };
}

export function serializeLabOrder(l: any) {
  return {
    id: l.id,
    visitId: l.visitId,
    patientId: l.patientId,
    branchId: l.branchId,
    doctorId: l.doctorId,
    serviceId: l.serviceId,
    testName: l.testName,
    status: l.status,
    resultSummary: l.resultSummary ?? undefined,
    abnormalFlag: l.abnormalFlag ?? undefined,
    completedBy: l.completedBy ?? undefined,
    orderedAt: iso(l.orderedAt),
    completedAt: iso(l.completedAt),
  };
}

export function serializePharmacyOrder(p: any) {
  return {
    id: p.id,
    visitId: p.visitId,
    patientId: p.patientId,
    branchId: p.branchId,
    doctorId: p.doctorId,
    items: (p.items ?? []).map(serializePrescriptionLine),
    totalAmount: num(p.totalAmount),
    status: p.status,
    dispensedBy: p.dispensedBy ?? undefined,
    orderedAt: iso(p.orderedAt),
    dispensedAt: iso(p.dispensedAt),
  };
}

export function serializeNursingMedOrder(o: any) {
  return {
    id: o.id,
    visitId: o.visitId,
    patientId: o.patientId,
    branchId: o.branchId,
    doctorId: o.doctorId,
    route: o.route,
    summary: o.summary,
    medDetails: o.medDetails,
    consumablesUsed: (o.consumablesUsed ?? []).map((c: any) => ({
      id: c.id,
      consumableId: c.consumableId,
      itemName: c.itemName,
      batchNo: c.batchNo,
      qty: c.qty,
      unit: c.unit,
      rate: num(c.rate),
      amount: num(c.amount),
    })),
    status: o.status,
    assignedNurseId: o.assignedNurseId ?? undefined,
    administeredBy: o.administeredBy ?? undefined,
    administeredAt: iso(o.administeredAt),
    adminNotes: o.adminNotes ?? undefined,
    pushedToBilling: o.pushedToBilling,
    orderedAt: iso(o.orderedAt),
  };
}

export function serializeNursingAdvice(a: any) {
  return {
    id: a.id,
    visitId: a.visitId,
    patientId: a.patientId,
    branchId: a.branchId,
    doctorId: a.doctorId ?? undefined,
    doctorName: a.doctorName,
    source: NURSING_ADVICE_SOURCE[a.source] ?? a.source,
    adviceText: a.adviceText,
    priority: a.priority,
    sentAt: iso(a.sentAt),
    acknowledgedBy: a.acknowledgedBy ?? undefined,
    acknowledgedAt: iso(a.acknowledgedAt),
  };
}

export function serializeProcedure(p: any) {
  return {
    id: p.id,
    visitId: p.visitId,
    patientId: p.patientId,
    branchId: p.branchId,
    orderSource: p.orderSource,
    orderedByDoctorId: p.orderedByDoctorId ?? undefined,
    nurseInitiatedReason: p.nurseInitiatedReason ?? undefined,
    instruction: p.instruction ?? undefined,
    procedureType: p.procedureType,
    serviceId: p.serviceId,
    serviceName: p.serviceName,
    procedureRoom: p.procedureRoom,
    reason: p.reason,
    clinicalDiagnosis: p.clinicalDiagnosis,
    consentType: p.consentType,
    consentAcknowledged: p.consentAcknowledged,
    consentSignerName: p.consentSignerName ?? undefined,
    preCondition: p.preCondition,
    postCondition: p.postCondition,
    consumables: (p.consumables ?? []).map((c: any) => ({
      id: c.id,
      consumableId: c.consumableId,
      itemName: c.itemName,
      batchNo: c.batchNo,
      qty: c.qty,
      unit: c.unit,
      rate: num(c.rate),
      amount: num(c.amount),
    })),
    remarks: p.remarks,
    procedureFee: num(p.procedureFee),
    consumablesTotal: num(p.consumablesTotal),
    nextReviewDate: dateOnly(p.nextReviewDate),
    status: p.status,
    assignedNurseId: p.assignedNurseId ?? undefined,
    performedBy: p.performedBy ?? undefined,
    performedByCode: p.performedByCode ?? undefined,
    orderedAt: iso(p.orderedAt),
    completedAt: iso(p.completedAt),
  };
}

export function serializeObservation(o: any) {
  return {
    id: o.id,
    visitId: o.visitId,
    patientId: o.patientId,
    branchId: o.branchId,
    sourceAuth: OBSERVATION_SOURCE[o.sourceAuth] ?? o.sourceAuth,
    referredByDoctorId: o.referredByDoctorId ?? undefined,
    bayNo: o.bayNo,
    reason: o.reason,
    clinicalDiagnosis: o.clinicalDiagnosis,
    doctorInstruction: o.doctorInstruction,
    medicationOrProcedure: o.medicationOrProcedure,
    doseRouteFreq: o.doseRouteFreq,
    consentType: o.consentType,
    consentAcknowledged: o.consentAcknowledged,
    expectedDurationMin: o.expectedDurationMin,
    startedAt: iso(o.startedAt),
    nextReviewAt: iso(o.nextReviewAt),
    endedAt: iso(o.endedAt),
    initialVitals: {
      bp: o.initialBp,
      pulse: o.initialPulse,
      tempC: num(o.initialTempC),
      spo2: o.initialSpo2,
      respRate: o.initialRespRate,
      painScore: o.initialPainScore,
    },
    repeatObservations: (o.repeatObservations ?? []).map((e: any) => ({
      id: e.id,
      time: formatClockUtc(e.time),
      bp: e.bp,
      pulse: e.pulse,
      spo2: e.spo2,
      tempC: num(e.tempC),
      respRate: e.respRate ?? undefined,
      painScore: e.painScore ?? undefined,
      remarks: e.remarks,
    })),
    adverseReaction: o.adverseReaction,
    adverseDetails: o.adverseDetails ?? '',
    finalCondition: o.finalCondition,
    complications: o.complications,
    doctorReviewStatus: DOCTOR_REVIEW[o.doctorReviewStatus] ?? o.doctorReviewStatus,
    disposition: o.disposition ?? undefined,
    observationFee: num(o.observationFee),
    status: o.status,
    assignedNurseId: o.assignedNurseId ?? undefined,
    recordedBy: o.recordedBy ?? undefined,
    recordedByCode: o.recordedByCode ?? undefined,
  };
}

export function serializeInvoice(inv: any) {
  const payments = (inv.payments ?? []).map((p: any) => ({
    id: p.id,
    direction: 'payment' as const,
    method: p.method,
    amount: num(p.amount),
    referenceNo: p.referenceNo ?? undefined,
    approvedBy: p.approvedBy ?? undefined,
    collectedBy: p.collectedBy,
    createdAt: iso(p.createdAt),
  }));
  const refunds = (inv.refunds ?? []).map((r: any) => ({
    id: r.id,
    direction: 'refund' as const,
    method: r.method,
    amount: num(r.amount),
    referenceNo: r.referenceNo ?? undefined,
    approvedBy: r.approvedBy ?? undefined,
    reason: r.reason ?? undefined,
    collectedBy: r.processedBy,
    createdAt: iso(r.createdAt),
  }));
  return {
    id: inv.id,
    invoiceNo: inv.invoiceNo,
    visitId: inv.visitId ?? undefined,
    patientId: inv.patientId,
    branchId: inv.branchId,
    items: (inv.items ?? []).map((i: any) => ({
      id: i.id,
      billingDept: i.billingDept,
      description: i.description,
      qty: i.qty,
      unitPrice: num(i.unitPrice),
      discount: num(i.discount),
      isCancelled: i.isCancelled,
      cancelReason: i.cancelReason ?? undefined,
    })),
    transactions: [...payments, ...refunds].sort((a, b) =>
      String(a.createdAt).localeCompare(String(b.createdAt)),
    ),
    overallDiscount: num(inv.overallDiscount),
    status: inv.status,
    createdAt: iso(inv.createdAt),
  };
}

export function serializeFollowUp(f: any) {
  return {
    id: f.id,
    branchId: f.branchId,
    patientId: f.patientId,
    visitId: f.visitId ?? undefined,
    source: f.source,
    reasonDetails: f.reasonDetails,
    dueDate: dateOnly(f.dueDate),
    priority: f.priority,
    assignedTo: f.assignedTo,
    status: FOLLOWUP_STATUS[f.status] ?? f.status,
    outcome: f.outcome ?? undefined,
    lastContact: dateOnly(f.lastContact),
  };
}

export function serializeMessageLog(m: any) {
  return {
    id: m.id,
    taskId: m.taskId ?? undefined,
    patientId: m.patientId,
    branchId: m.branchId,
    channel: m.channel,
    templateName: m.templateName,
    messageBody: m.messageBody,
    status: m.status,
    sentBy: m.sentBy,
    sentAt: iso(m.sentAt),
  };
}

export function serializeFeedback(f: any) {
  return {
    id: f.id,
    visitId: f.visitId,
    patientId: f.patientId,
    branchId: f.branchId,
    doctorName: f.doctorName,
    rating: f.rating,
    comment: f.comment,
    resolved: f.resolved,
    submittedAt: iso(f.submittedAt),
  };
}

export function serializeCashHandover(h: any) {
  return {
    id: h.id,
    branchId: h.branchId,
    staffId: h.staffId ?? undefined,
    staffName: h.staffName,
    openingFloat: numOpt(h.openingFloat),
    expectedDrawer: num(h.expectedDrawer),
    countedPhysical: num(h.countedPhysical),
    variance: num(h.variance),
    handoverTo: h.handoverTo,
    notes: h.notes ?? undefined,
    denominations: h.denominations ?? undefined,
    createdAt: iso(h.createdAt),
  };
}

export function serializeAudit(a: any) {
  return {
    id: a.id,
    actorName: a.actorName,
    actorRole: a.actorRole ?? 'receptionist',
    action: a.action,
    entityType: a.entityType,
    summary: a.summary,
    timestamp: iso(a.timestamp),
  };
}
