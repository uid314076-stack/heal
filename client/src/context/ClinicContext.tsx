import React, { useEffect, useState } from 'react';
import type {
  BillingDept,
  ClinicDatabase,
  NursingObservation,
  NursingPrefs,
  NursingProcedure,
  ObservationVitalsEntry,
  Patient,
  PaymentMethod,
  QueueDisplayPrefs,
  QueueLocation,
  StaffUser,
  TriageLevel,
  VitalsRecord,
} from '../types/clinic';
import { api, ApiError, errorMessage, type AuthSessionPayload, type BootstrapPayload } from '../lib/api';
import { emptyDatabase } from '../lib/emptyDb';
import { clearLegacyBrowserState } from '../lib/legacyStorage';
import { DEFAULT_NURSING_PREFS, DEFAULT_QUEUE_PREFS, TODAY_ISO } from '../data/seedData';
import { ROLE_HIERARCHY } from '../lib/rbac';
import { computeInvoiceTotals } from '../lib/billingUtils';
import { ClinicContext, type ClinicContextValue, type LoginResult } from './clinicContextCore';

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

export const ClinicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<ClinicDatabase>(() => emptyDatabase());
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [activeBranchId, setActiveBranchId] = useState<string>('');
  const [queuePrefs, setQueuePrefs] = useState<QueueDisplayPrefs>(DEFAULT_QUEUE_PREFS);
  const [nursingPrefs, setNursingPrefs] = useState<NursingPrefs>(DEFAULT_NURSING_PREFS);
  const [toast, setToast] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
  };

  const applyBootstrap = (payload: BootstrapPayload) => {
    setDb({
      ...payload.db,
      doctorDutyStatus: payload.db.doctorDutyStatus || {},
      nursingMedOrders: payload.db.nursingMedOrders || [],
      nursingAdvice: payload.db.nursingAdvice || [],
      recycleBinPatients: payload.db.recycleBinPatients || [],
    });
    setActiveBranchId(payload.activeBranchId);
    setQueuePrefs(payload.queuePrefs ?? DEFAULT_QUEUE_PREFS);
    setNursingPrefs(payload.nursingPrefs ?? DEFAULT_NURSING_PREFS);
  };

  const refreshData = async () => {
    const payload = await api.bootstrap();
    applyBootstrap(payload);
  };

  useEffect(() => {
    let cancelled = false;
    clearLegacyBrowserState();

    void (async () => {
      try {
        const config = await api.config();
        if (!cancelled) {
          setDemoMode(config.demoMode);
        }
      } catch {
        // Public config is optional; keep secure defaults.
      }

      try {
        const me = await api.me();
        if (cancelled) return;
        setCurrentUser(me.user);
        setActiveBranchId(me.session.activeBranchId);
        const bootstrap = await api.bootstrap();
        if (!cancelled) applyBootstrap(bootstrap);
      } catch (error) {
        if (!cancelled && !(error instanceof ApiError && error.status === 401)) {
          notify(errorMessage(error));
        }
      } finally {
        if (!cancelled) setSessionReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Runs once on application start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const mutateDb = (updater: (prev: ClinicDatabase) => ClinicDatabase, audit?: { action: string; entityType: string; summary: string }) => {
    setDb((prev) => {
      const next = updater(prev);
      if (audit && currentUser) {
        return {
          ...next,
          auditLogs: [
            {
              id: uid('aud'),
              actorName: currentUser.fullName,
              actorRole: currentUser.role,
              action: audit.action,
              entityType: audit.entityType,
              summary: audit.summary,
              timestamp: new Date().toISOString(),
            },
            ...next.auditLogs.slice(0, 99),
          ],
        };
      }
      return next;
    });
  };

  const applyAuthSession = (session: AuthSessionPayload) => {
    setCurrentUser(session.user);
    setActiveBranchId(session.session.activeBranchId);
  };

  const completeLogin = async (session: AuthSessionPayload): Promise<LoginResult> => {
    applyAuthSession(session);
    void api.bootstrap().then(applyBootstrap).catch(() => {});
    notify(`Signed in as ${session.user.fullName} (${ROLE_HIERARCHY[session.user.role].label})`);
    return { ok: true, user: session.user };
  };

  const login = async (
    employeeCode: string,
    password: string,
    remember: boolean,
    branchId?: string
  ): Promise<LoginResult> => {
    try {
      return await completeLogin(await api.login(employeeCode, password, remember, branchId));
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  };

  const demoLogin = async (employeeCode: string, remember = true): Promise<LoginResult> => {
    try {
      return await completeLogin(await api.demoLogin(employeeCode, remember));
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  };

  /**
   * Demo-only convenience kept for the persona picker. It signs in through the
   * demo endpoint, which the server rejects unless DEMO_MODE=true.
   */
  const loginAs = (staffId: string, branchId?: string, remember = true) => {
    const persona = db.staff.find((s: StaffUser) => s.id === staffId);
    if (!persona) return;
    void (async () => {
      try {
        let session = await api.demoLogin(persona.employeeCode, remember);
        if (branchId && branchId !== session.session.activeBranchId) {
          session = await api.switchBranch(branchId);
        }
        await completeLogin(session);
      } catch (error) {
        notify(errorMessage(error));
      }
    })();
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // The server session may already be gone; clear local state regardless.
    }
    setCurrentUser(null);
    setDb(emptyDatabase());
    setActiveBranchId('');
    setQueuePrefs(DEFAULT_QUEUE_PREFS);
    setNursingPrefs(DEFAULT_NURSING_PREFS);
  };

  const switchBranch = async (branchId: string) => {
    try {
      const session = await api.switchBranch(branchId);
      applyAuthSession(session);
      applyBootstrap(await api.bootstrap());
      const branch = session.branches.find((b) => b.id === branchId);
      if (branch) notify(`Switched branch to ${branch.name}`);
    } catch (error) {
      notify(errorMessage(error));
    }
  };

  const resetDemoDatabase = () => {
    notify('Resetting MongoDB clinic database to fresh seed data...');
    void api
      .resetDatabase()
      .then(() => refreshData())
      .then(() => notify('Database reset to fresh clinic seed data.'))
      .catch((err) => notify(errorMessage(err)));
  };

  const updateQueuePrefs = (next: QueueDisplayPrefs) => {
    setQueuePrefs(next);
    void api
      .saveQueuePrefs(next)
      .then(() => notify('Queue display & payment tracking settings saved.'))
      .catch((error) => notify(errorMessage(error)));
  };

  const updateNursingPrefs = (next: NursingPrefs) => {
    setNursingPrefs(next);
    void api.saveNursingPrefs(next).catch((error) => notify(errorMessage(error)));
  };

  const quickCreatePatient = async (
    fullName: string,
    mobile: string,
    ageValue: number,
    sex: Patient['sex'],
    place: string
  ): Promise<Patient> => {
    const { patient } = await api.quickCreatePatient({ fullName, mobile, ageValue, sex, place });
    setDb((prev) => ({
      ...prev,
      patients: [patient, ...prev.patients.filter((p) => p.id !== patient.id)],
    }));
    return patient;
  };

  const registerVisit: ClinicContextValue['registerVisit'] = async (payload) => {
    try {
      const result = await api.registerVisit(payload);
      await refreshData();
      notify(
        result.token?.tokenNumber
          ? `Token ${result.token.tokenNumber} generated for ${payload.patient.fullName} — sent to Nursing Vitals & Live Queue.`
          : `Visit ${result.opCode} registered for ${payload.patient.fullName}.`
      );
      return {
        patientId: result.patientId,
        visitId: result.visitId,
        tokenNumber: result.token?.tokenNumber,
      };
    } catch (error) {
      notify(errorMessage(error));
      throw error;
    }
  };

  const bookAppointment: ClinicContextValue['bookAppointment'] = async (payload) => {
    try {
      const result = await api.bookAppointment(payload);
      await refreshData();
      notify(`Appointment ${result.appointment.aptCode} booked for ${payload.slotTime} (${payload.slotDate}).`);
      return { ok: true, apt: result.appointment };
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  };

  const cancelAppointment = (aptId: string, reason?: string) => {
    void (async () => {
      try {
        await api.patchAppointment(aptId, { status: 'cancelled', reason });
        await refreshData();
        notify('Appointment cancelled.');
      } catch (error) {
        notify(errorMessage(error));
      }
    })();
  };

  const markAppointmentNoShow = (aptId: string) => {
    void (async () => {
      try {
        await api.patchAppointment(aptId, { status: 'no_show' });
        await refreshData();
        notify('Appointment marked No-Show; missed-appointment follow-up queued.');
      } catch (error) {
        notify(errorMessage(error));
      }
    })();
  };

  const toggleDoctorDuty = (doctorId: string) => {
    void (async () => {
      try {
        const result = await api.toggleDoctorDuty(doctorId);
        setDb((prev) => ({
          ...prev,
          doctorDutyStatus: { ...(prev.doctorDutyStatus || {}), [doctorId]: result.status },
        }));
        const doc = db.staff.find((s) => s.id === doctorId);
        notify(`${doc?.fullName || 'Doctor'} is now ${result.status}.`);
      } catch (error) {
        notify(errorMessage(error));
      }
    })();
  };

  const blockDoctorSlots = (
    doctorId: string,
    blockDate: string,
    slotTime: string,
    blockType: 'Blocked' | 'Leave / Unavailable',
    reason: string
  ) => {
    void (async () => {
      try {
        await api.createSlotBlock({ doctorId, blockDate, slotTime, blockType, reason });
        await refreshData();
        notify(`${blockType} saved for ${blockDate} (${slotTime}).`);
      } catch (error) {
        notify(errorMessage(error));
      }
    })();
  };

  const saveVitals: ClinicContextValue['saveVitals'] = (visitId, data, moveToDoctor) => {
    const nowIso = new Date().toISOString();
    const nurseName = currentUser?.fullName || 'Sini P. (RN)';
    const nurseCode = currentUser?.employeeCode || 'SINI001';
    const visit = db.visits.find((v) => v.id === visitId);
    if (!visit) return;

    const triage: TriageLevel = data.triage || 'routine';
    const priorityRank = triage === 'emergency' ? 1 : triage === 'urgent' ? 10 : triage === 'vip' ? 20 : 100;

    mutateDb(
      (prev) => {
        const existingVitals = prev.vitals.find((v) => v.visitId === visitId);
        const updatedRecord: VitalsRecord = {
          ...(existingVitals || {
            id: uid('vit'),
            visitId,
            patientId: visit.patientId,
            branchId: visit.branchId,
            spo2OnOxygen: false,
            startedAt: nowIso,
          }),
          ...data,
          triage,
          status: 'completed',
          recordedBy: nurseName,
          recordedByCode: nurseCode,
          savedAt: nowIso,
        };

        const vitalsList = existingVitals
          ? prev.vitals.map((v) => (v.visitId === visitId ? updatedRecord : v))
          : [updatedRecord, ...prev.vitals];

        const nextPatients = prev.patients.map((p) =>
          p.id === visit.patientId ? { ...p, clinicalInfoVerified: true } : p
        );

        const nextVisits = prev.visits.map((v) => (v.id === visitId ? { ...v, triage } : v));

        const nextTokens = moveToDoctor
          ? prev.tokens.map((t) => {
              if (t.visitId !== visitId) return t;
              const events = t.stageEvents.map((e, i) =>
                i === t.stageEvents.length - 1 && !e.exitedAt ? { ...e, exitedAt: nowIso, handledBy: nurseName } : e
              );
              return {
                ...t,
                currentLocation: 'doctor_room' as QueueLocation,
                status: 'waiting' as const,
                priorityRank,
                stageEvents: [...events, { location: 'doctor_room' as QueueLocation, enteredAt: nowIso }],
              };
            })
          : prev.tokens;

        const hasConsult = prev.consultations.some((c) => c.visitId === visitId);
        const nextConsults =
          moveToDoctor && !hasConsult
            ? [
                {
                  id: uid('con'),
                  visitId,
                  patientId: visit.patientId,
                  doctorId: visit.doctorId,
                  chiefComplaints: visit.reasonForVisit,
                  clinicalNotes: '',
                  icd10Code: '',
                  diagnosisText: '',
                  prescriptions: [],
                  orderedLabServiceIds: [],
                  orderedProcedureServiceIds: [],
                  observationRequested: false,
                  status: 'pending' as const,
                },
                ...prev.consultations,
              ]
            : prev.consultations;

        return {
          ...prev,
          vitals: vitalsList,
          patients: nextPatients,
          visits: nextVisits,
          tokens: nextTokens,
          consultations: nextConsults,
        };
      },
      { action: moveToDoctor ? 'VITALS_MOVE_DOCTOR' : 'SAVE_VITALS', entityType: 'vitals', summary: `Vitals saved for visit ${visit.opCode}` }
    );

    notify(moveToDoctor ? 'Vitals saved and patient moved to Doctor Queue.' : 'Vitals & Triage saved.');
  };

  const requestRepeatVitals: ClinicContextValue['requestRepeatVitals'] = async (visitId, reason) => {
    try {
      await api.requestRepeatVitals(visitId, reason);
      await refreshData();
      notify('Repeat Vitals alert sent to Nursing Station.');
    } catch (error) {
      notify(errorMessage(error));
    }
  };

  const sendTreatmentAdviceToNursing: ClinicContextValue['sendTreatmentAdviceToNursing'] = async (
    visitId,
    _patientId,
    adviceText,
    source = 'EMR Advice',
    priority = 'Routine'
  ) => {
    if (!adviceText.trim()) return;
    try {
      await api.sendAdvice(visitId, { adviceText: adviceText.trim(), source, priority });
      await refreshData();
      notify('Treatment & Advice sent live to Nursing Station.');
    } catch (error) {
      notify(errorMessage(error));
    }
  };

  const acknowledgeNursingAdvice: ClinicContextValue['acknowledgeNursingAdvice'] = (adviceId) => {
    const nowIso = new Date().toISOString();
    mutateDb(
      (prev) => ({
        ...prev,
        nursingAdvice: prev.nursingAdvice.map((n) =>
          n.id === adviceId ? { ...n, acknowledgedBy: currentUser?.fullName || 'Nurse', acknowledgedAt: nowIso } : n
        ),
      }),
      { action: 'ACK_NURSING_ADVICE', entityType: 'nursingAdvice', summary: `Nurse acknowledged treatment advice ${adviceId}` }
    );
    notify('Treatment advice marked as read.');
  };

  const administerNursingMed: ClinicContextValue['administerNursingMed'] = (
    orderId,
    consumablesUsed,
    adminNotes,
    pushToBilling
  ) => {
    const nowIso = new Date().toISOString();
    const target = db.nursingMedOrders.find((o) => o.id === orderId);
    if (!target) return;

    mutateDb(
      (prev) => {
        const nextOrders = prev.nursingMedOrders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                consumablesUsed,
                adminNotes,
                administeredBy: currentUser?.fullName || 'Nurse',
                administeredAt: nowIso,
                pushedToBilling: pushToBilling,
                status: pushToBilling ? ('pushed_to_billing' as const) : ('administered' as const),
              }
            : o
        );

        const billTotal = consumablesUsed.reduce((s, c) => s + c.amount, 0);
        const nextInvoices = pushToBilling
          ? prev.invoices.map((inv) => {
              if (inv.visitId !== target.visitId) return inv;
              const itemsToPush =
                consumablesUsed.length > 0
                  ? consumablesUsed.map((c) => ({
                      id: uid('ii'),
                      billingDept: 'nursing' as BillingDept,
                      description: `${target.route} Med/Consumable: ${c.itemName} (${c.qty} ${c.unit})`,
                      qty: 1,
                      unitPrice: c.amount,
                      discount: 0,
                      isCancelled: false,
                    }))
                  : [
                      {
                        id: uid('ii'),
                        billingDept: 'nursing' as BillingDept,
                        description: `${target.route} Administration Fee (${target.medDetails.medicineName})`,
                        qty: 1,
                        unitPrice: billTotal > 0 ? billTotal : 150,
                        discount: 0,
                        isCancelled: false,
                      },
                    ];
              const updated = { ...inv, items: [...inv.items, ...itemsToPush] };
              const totals = computeInvoiceTotals(updated);
              return { ...updated, status: totals.balanceDue === 0 ? ('paid' as const) : totals.paid > 0 ? ('partial' as const) : ('pending' as const) };
            })
          : prev.invoices;

        return {
          ...prev,
          nursingMedOrders: nextOrders,
          invoices: nextInvoices,
        };
      },
      {
        action: pushToBilling ? 'ADMINISTER_PUSH_BILLING' : 'ADMINISTER_NURSING_MED',
        entityType: 'nursingMedOrders',
        summary: `${target.route} order ${target.medDetails.medicineName} ${pushToBilling ? 'administered & pushed to billing' : 'administered'}`,
      }
    );
    notify(pushToBilling ? 'Medication administered and consumables pushed to Billing.' : 'Medication administration saved.');
  };

  const pushNursingMedToBilling: ClinicContextValue['pushNursingMedToBilling'] = (orderId) => {
    const target = db.nursingMedOrders.find((o) => o.id === orderId);
    if (!target || target.pushedToBilling) return;
    administerNursingMed(orderId, target.consumablesUsed, target.adminNotes || '', true);
  };

  const signConsultation: ClinicContextValue['signConsultation'] = async (payload) => {
    try {
      await api.signConsultation(payload.visitId, payload);
      await refreshData();
      notify('Consultation signed and orders dispatched to Nursing / Lab / Pharmacy / Follow-Up.');
      return true;
    } catch (error) {
      notify(errorMessage(error));
      return false;
    }
  };

  const completeProcedure: ClinicContextValue['completeProcedure'] = (procIdOrNew, payload, nextStep) => {
    const nowIso = new Date().toISOString();
    const nurseName = currentUser?.fullName || 'Sini P. (RN)';
    const nurseCode = currentUser?.employeeCode || 'SINI001';

    mutateDb((prev) => {
      const completedProc: NursingProcedure = {
        ...payload,
        id: procIdOrNew || uid('proc'),
        status: 'completed',
        performedBy: nurseName,
        performedByCode: nurseCode,
        orderedAt: prev.procedures.find((p) => p.id === procIdOrNew)?.orderedAt || nowIso,
        completedAt: nowIso,
      };

      const nextProcedures = procIdOrNew
        ? prev.procedures.map((p) => (p.id === procIdOrNew ? completedProc : p))
        : [completedProc, ...prev.procedures];

      // Deduct consumable inventory
      const nextConsumables = prev.consumables.map((c) => {
        const used = payload.consumables.filter((line) => line.consumableId === c.id).reduce((s, l) => s + l.qty, 0);
        return used > 0 ? { ...c, qtyOnHand: Math.max(0, c.qtyOnHand - used) } : c;
      });

      // Push Procedure + Consumables to Invoice
      const nextInvoices = prev.invoices.map((inv) => {
        if (inv.visitId !== payload.visitId) return inv;
        const newItems = [
          {
            id: uid('ii'),
            billingDept: 'procedure' as BillingDept,
            description: `${payload.serviceName}`,
            qty: 1,
            unitPrice: payload.procedureFee,
            discount: 0,
            isCancelled: false,
          },
          ...payload.consumables.map((c) => ({
            id: uid('ii'),
            billingDept: 'nursing' as BillingDept,
            description: `Consumable: ${c.itemName} (${c.qty} ${c.unit})`,
            qty: 1,
            unitPrice: c.amount,
            discount: 0,
            isCancelled: false,
          })),
        ];
        const updated = { ...inv, items: [...inv.items, ...newItems] };
        const totals = computeInvoiceTotals(updated);
        return { ...updated, status: totals.balanceDue === 0 ? ('paid' as const) : totals.paid > 0 ? ('partial' as const) : ('pending' as const) };
      });

      // Optional Post-Procedure Observation handoff!
      let nextObservations = prev.observations;
      if (nextStep === 'observation') {
        const obs: NursingObservation = {
          id: uid('obs'),
          visitId: payload.visitId,
          patientId: payload.patientId,
          branchId: payload.branchId,
          sourceAuth: 'Post Procedure',
          referredByDoctorId: payload.orderedByDoctorId,
          bayNo: `Obs Bed ${prev.observations.filter((o) => o.status !== 'completed').length + 1}`,
          reason: 'Post-Procedure / Injection Observation',
          clinicalDiagnosis: payload.clinicalDiagnosis,
          doctorInstruction: payload.instruction || 'Monitor vitals for 30 minutes post procedure.',
          medicationOrProcedure: payload.serviceName,
          doseRouteFreq: payload.procedureType,
          consentType: payload.consentType,
          consentAcknowledged: payload.consentAcknowledged,
          expectedDurationMin: 30,
          startedAt: nowIso,
          nextReviewAt: new Date(Date.now() + 15 * 60_000).toISOString(),
          initialVitals: { bp: '122 / 80', pulse: 78, tempC: 37.0, spo2: 98, respRate: 18, painScore: 2 },
          repeatObservations: [],
          adverseReaction: false,
          adverseDetails: '',
          finalCondition: 'Stable',
          complications: 'None',
          doctorReviewStatus: 'Not Required',
          observationFee: 100,
          status: 'in_observation',
          recordedBy: nurseName,
          recordedByCode: nurseCode,
        };
        nextObservations = [obs, ...prev.observations];
      }

      // Optional Follow-Up Dressing Review
      let nextFollowUps = prev.followUps;
      if (payload.nextReviewDate) {
        nextFollowUps = [
          {
            id: uid('fu'),
            branchId: payload.branchId,
            patientId: payload.patientId,
            visitId: payload.visitId,
            source: 'nursing',
            reasonDetails: `${payload.serviceName} follow-up dressing`,
            dueDate: payload.nextReviewDate,
            priority: 'High',
            assignedTo: 'Nursing',
            status: 'Scheduled',
          },
          ...prev.followUps,
        ];
      }

      const targetLoc: QueueLocation = nextStep === 'observation' ? 'observation' : 'billing';
      const nextTokens = prev.tokens.map((t) => {
        if (t.visitId !== payload.visitId) return t;
        const events = t.stageEvents.map((e, i) =>
          i === t.stageEvents.length - 1 && !e.exitedAt ? { ...e, exitedAt: nowIso, handledBy: nurseName } : e
        );
        return {
          ...t,
          currentLocation: targetLoc,
          status: nextStep === 'observation' ? ('in_progress' as const) : ('waiting' as const),
          stageEvents: [...events, { location: targetLoc, enteredAt: nowIso }],
        };
      });

      return {
        ...prev,
        procedures: nextProcedures,
        consumables: nextConsumables,
        invoices: nextInvoices,
        observations: nextObservations,
        followUps: nextFollowUps,
        tokens: nextTokens,
      };
    });

    notify(
      nextStep === 'observation'
        ? 'Procedure completed, billed, and patient moved to Nursing Observation.'
        : 'Procedure completed and ₹ charges pushed to Billing Checkout.'
    );
  };

  const startObservation = (obsId: string, bayNo: string) => {
    const nowIso = new Date().toISOString();
    mutateDb((prev) => ({
      ...prev,
      observations: prev.observations.map((o) =>
        o.id === obsId
          ? {
              ...o,
              bayNo,
              status: 'in_observation',
              startedAt: nowIso,
              nextReviewAt: new Date(Date.now() + 15 * 60_000).toISOString(),
            }
          : o
      ),
    }));
    notify(`Observation timer started in ${bayNo}.`);
  };

  const addObservationVitals = (obsId: string, entry: Omit<ObservationVitalsEntry, 'id' | 'time'>) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    mutateDb((prev) => ({
      ...prev,
      observations: prev.observations.map((o) =>
        o.id === obsId
          ? {
              ...o,
              nextReviewAt: new Date(Date.now() + 15 * 60_000).toISOString(),
              repeatObservations: [...o.repeatObservations, { ...entry, id: uid('ro'), time: timeStr }],
            }
          : o
      ),
    }));
    notify('Repeat observation vitals recorded.');
  };

  const reportObservationAdverse = (obsId: string, details: string) => {
    mutateDb((prev) => ({
      ...prev,
      observations: prev.observations.map((o) =>
        o.id === obsId
          ? {
              ...o,
              adverseReaction: true,
              adverseDetails: details,
              complications: 'Moderate (Intervention Given)',
              doctorReviewStatus: 'Pending Doctor Review',
            }
          : o
      ),
    }));
    notify('Adverse event logged! Doctor review required before discharge.');
  };

  const clearObservationByDoctor = async (obsId: string) => {
    const obs = db.observations.find((o) => o.id === obsId);
    if (!obs) return;
    try {
      await api.clearAdverseObservation(obs.visitId, obsId);
      await refreshData();
      notify('Observation cleared by Doctor for discharge.');
    } catch (error) {
      notify(errorMessage(error));
    }
  };

  const completeObservation = (obsId: string, updates: Partial<NursingObservation>) => {
    const nowIso = new Date().toISOString();
    const obs = db.observations.find((o) => o.id === obsId);
    if (!obs) return;

    mutateDb((prev) => {
      const nextObs = prev.observations.map((o) =>
        o.id === obsId ? { ...o, ...updates, endedAt: nowIso, status: 'completed' as const } : o
      );

      const nextInvoices = prev.invoices.map((inv) => {
        if (inv.visitId !== obs.visitId) return inv;
        const already = inv.items.some((i) => i.billingDept === 'nursing' && i.description.includes('Observation'));
        if (already) return inv;
        const updated = {
          ...inv,
          items: [
            ...inv.items,
            {
              id: uid('ii'),
              billingDept: 'nursing' as BillingDept,
              description: `Observation Care (${obs.expectedDurationMin} min)`,
              qty: 1,
              unitPrice: obs.observationFee,
              discount: 0,
              isCancelled: false,
            },
          ],
        };
        const totals = computeInvoiceTotals(updated);
        return { ...updated, status: totals.balanceDue === 0 ? ('paid' as const) : totals.paid > 0 ? ('partial' as const) : ('pending' as const) };
      });

      const nextTokens = prev.tokens.map((t) => {
        if (t.visitId !== obs.visitId) return t;
        const events = t.stageEvents.map((e, i) =>
          i === t.stageEvents.length - 1 && !e.exitedAt ? { ...e, exitedAt: nowIso } : e
        );
        return {
          ...t,
          currentLocation: 'billing' as QueueLocation,
          status: 'waiting' as const,
          stageEvents: [...events, { location: 'billing' as QueueLocation, enteredAt: nowIso }],
        };
      });

      return { ...prev, observations: nextObs, invoices: nextInvoices, tokens: nextTokens };
    });

    notify('Observation completed & pushed to Billing Checkout.');
  };

  const publishLabResult = (labOrderId: string, resultSummary: string, abnormalFlag: boolean) => {
    const nowIso = new Date().toISOString();
    const tech = currentUser?.fullName || 'Binsha R.';
    const order = db.labOrders.find((l) => l.id === labOrderId);
    if (!order) return;

    mutateDb((prev) => ({
      ...prev,
      labOrders: prev.labOrders.map((l) =>
        l.id === labOrderId
          ? { ...l, status: 'completed', resultSummary, abnormalFlag, completedBy: tech, completedAt: nowIso }
          : l
      ),
      tokens: prev.tokens.map((t) => {
        if (t.visitId !== order.visitId || t.currentLocation !== 'laboratory') return t;
        const events = t.stageEvents.map((e, i) =>
          i === t.stageEvents.length - 1 && !e.exitedAt ? { ...e, exitedAt: nowIso, handledBy: tech } : e
        );
        const nextLoc: QueueLocation = prev.pharmacyOrders.some((p) => p.visitId === order.visitId && p.status === 'pending')
          ? 'pharmacy'
          : 'billing';
        return {
          ...t,
          currentLocation: nextLoc,
          status: 'waiting',
          stageEvents: [...events, { location: nextLoc, enteredAt: nowIso }],
        };
      }),
    }));
    notify(`Lab report published for ${order.testName} (visible in Patient 360° & Doctor EMR).`);
  };

  const dispensePharmacyOrder = (orderId: string) => {
    const nowIso = new Date().toISOString();
    const pharm = currentUser?.fullName || 'Latha N.';
    const order = db.pharmacyOrders.find((p) => p.id === orderId);
    if (!order) return;

    mutateDb((prev) => {
      const nextInvoices = prev.invoices.map((inv) => {
        if (inv.visitId !== order.visitId) return inv;
        const desc = order.items.map((i) => `${i.medicineName} x${i.qty}`).join(', ');
        const updated = {
          ...inv,
          items: [
            ...inv.items,
            {
              id: uid('ii'),
              billingDept: 'pharmacy' as BillingDept,
              description: desc || 'Pharmacy Medicines',
              qty: 1,
              unitPrice: order.totalAmount,
              discount: 0,
              isCancelled: false,
            },
          ],
        };
        const totals = computeInvoiceTotals(updated);
        return { ...updated, status: totals.balanceDue === 0 ? ('paid' as const) : totals.paid > 0 ? ('partial' as const) : ('pending' as const) };
      });

      const chronicItems = order.items.filter((i) => i.isChronicRefillable);
      const refillTasks = chronicItems.map((ci) => {
        const due = new Date();
        due.setDate(due.getDate() + Math.max(1, (ci.durationDays || 30) - 3));
        return {
          id: uid('fu'),
          branchId: order.branchId,
          patientId: order.patientId,
          visitId: order.visitId,
          source: 'pharmacy' as const,
          reasonDetails: `${ci.medicineName} ${ci.strength} ${ci.frequency} (${ci.durationDays} days supply)`,
          dueDate: due.toISOString().slice(0, 10),
          priority: 'Medium' as const,
          assignedTo: 'Pharmacy',
          status: 'Pending' as const,
        };
      });

      const nextTokens = prev.tokens.map((t) => {
        if (t.visitId !== order.visitId || t.currentLocation !== 'pharmacy') return t;
        const events = t.stageEvents.map((e, i) =>
          i === t.stageEvents.length - 1 && !e.exitedAt ? { ...e, exitedAt: nowIso, handledBy: pharm } : e
        );
        return {
          ...t,
          currentLocation: 'billing' as QueueLocation,
          status: 'waiting' as const,
          stageEvents: [...events, { location: 'billing' as QueueLocation, enteredAt: nowIso }],
        };
      });

      return {
        ...prev,
        pharmacyOrders: prev.pharmacyOrders.map((p) =>
          p.id === orderId ? { ...p, status: 'dispensed', dispensedBy: pharm, dispensedAt: nowIso } : p
        ),
        invoices: nextInvoices,
        followUps: [...refillTasks, ...prev.followUps],
        tokens: nextTokens,
      };
    });
    notify('Prescription dispensed & charges pushed to Billing Checkout.');
  };

  const performQueueAction: ClinicContextValue['performQueueAction'] = async (tokenId, action, meta) => {
    try {
      await api.queueAction(tokenId, {
        action,
        reason: meta?.reason,
        targetLocation: meta?.targetLocation,
        targetDeptId: meta?.targetDeptId,
        targetDoctorId: meta?.targetDoctorId,
        triage: meta?.triage,
        note: meta?.note,
      });
      await refreshData();
      notify(`Queue action "${action.replace('_', ' ')}" applied.`);
    } catch (error) {
      notify(errorMessage(error));
    }
  };

  const updateDeptAssignment = (stationName: string, staffName: string) => {
    mutateDb((prev) => ({
      ...prev,
      deptAssignments: {
        ...prev.deptAssignments,
        [activeBranchId]: {
          ...(prev.deptAssignments[activeBranchId] || {}),
          [stationName]: staffName,
        },
      },
    }));
    notify(`Updated ${stationName} assignment to ${staffName}.`);
  };

  const collectInvoicePayment: ClinicContextValue['collectInvoicePayment'] = (
    invoiceId,
    payments,
    extraDiscount,
    completeCheckout
  ) => {
    const nowIso = new Date().toISOString();
    const actor = currentUser?.fullName || 'Pradeep K.';
    const invObj = db.invoices.find((i) => i.id === invoiceId);
    if (!invObj) return;

    mutateDb((prev) => {
      const nextInvoices = prev.invoices.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        const newTxns = payments
          .filter((p) => p.amount > 0)
          .map((p) => ({
            id: uid('tx'),
            direction: 'payment' as const,
            method: p.method,
            amount: p.amount,
            referenceNo: p.referenceNo,
            approvedBy: p.approvedBy,
            collectedBy: actor,
            createdAt: nowIso,
          }));
        const updated = {
          ...inv,
          overallDiscount: inv.overallDiscount + Math.max(0, extraDiscount),
          transactions: [...inv.transactions, ...newTxns],
        };
        const totals = computeInvoiceTotals(updated);
        return {
          ...updated,
          status: totals.balanceDue === 0 ? ('paid' as const) : totals.paid > 0 ? ('partial' as const) : ('pending' as const),
        };
      });

      let nextVisits = prev.visits;
      let nextTokens = prev.tokens;
      let nextFollowUps = prev.followUps;

      if (completeCheckout && invObj.visitId) {
        nextVisits = prev.visits.map((v) =>
          v.id === invObj.visitId ? { ...v, status: 'completed' as const, completedAt: nowIso } : v
        );
        nextTokens = prev.tokens.map((t) => {
          if (t.visitId !== invObj.visitId) return t;
          const events = t.stageEvents.map((e, i) =>
            i === t.stageEvents.length - 1 && !e.exitedAt ? { ...e, exitedAt: nowIso, handledBy: actor } : e
          );
          return { ...t, currentLocation: 'completed' as QueueLocation, status: 'completed' as const, stageEvents: events };
        });

        const hasFeedbackTask = prev.followUps.some((f) => f.visitId === invObj.visitId && f.source === 'feedback');
        if (!hasFeedbackTask) {
          nextFollowUps = [
            {
              id: uid('fu'),
              branchId: invObj.branchId,
              patientId: invObj.patientId,
              visitId: invObj.visitId,
              source: 'feedback',
              reasonDetails: 'Post-visit satisfaction feedback request',
              dueDate: TODAY_ISO,
              priority: 'Low',
              assignedTo: 'Reception',
              status: 'Pending',
            },
            ...prev.followUps,
          ];
        }
      }

      return { ...prev, invoices: nextInvoices, visits: nextVisits, tokens: nextTokens, followUps: nextFollowUps };
    });

    notify(completeCheckout ? 'Payment collected & checkout completed!' : 'Payment recorded on invoice.');
  };

  const addManualBillItem = (invoiceId: string, billingDept: BillingDept, description: string, amount: number) => {
    mutateDb((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        const updated = {
          ...inv,
          items: [
            ...inv.items,
            { id: uid('ii'), billingDept, description, qty: 1, unitPrice: amount, discount: 0, isCancelled: false },
          ],
        };
        const totals = computeInvoiceTotals(updated);
        return { ...updated, status: totals.balanceDue === 0 ? ('paid' as const) : totals.paid > 0 ? ('partial' as const) : ('pending' as const) };
      }),
    }));
    notify('Manual charge added to invoice.');
  };

  const cancelInvoiceItem = (invoiceId: string, itemId: string, reason: string) => {
    mutateDb((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        const updated = {
          ...inv,
          items: inv.items.map((it) => (it.id === itemId ? { ...it, isCancelled: true, cancelReason: reason } : it)),
        };
        const totals = computeInvoiceTotals(updated);
        return { ...updated, status: totals.balanceDue === 0 ? ('paid' as const) : totals.paid > 0 ? ('partial' as const) : ('pending' as const) };
      }),
    }));
    notify(`Charge cancelled (${reason}).`);
  };

  const processInvoiceRefund = (invoiceId: string, amount: number, method: PaymentMethod, reason: string) => {
    const actor = currentUser?.fullName || 'Branch Manager';
    mutateDb((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        const updated = {
          ...inv,
          transactions: [
            ...inv.transactions,
            {
              id: uid('tx'),
              direction: 'refund' as const,
              method,
              amount,
              reason,
              approvedBy: actor,
              collectedBy: actor,
              createdAt: new Date().toISOString(),
            },
          ],
          status: 'refunded' as const,
        };
        return updated;
      }),
    }));
    notify(`Refund of ₹${amount.toFixed(2)} processed.`);
  };

  const sendFollowUpMessage: ClinicContextValue['sendFollowUpMessage'] = (
    taskIds,
    channel,
    renderedMessage,
    templateName
  ) => {
    const nowIso = new Date().toISOString();
    const sender = currentUser?.fullName || 'Anjali P';
    mutateDb((prev) => {
      const targetTasks = prev.followUps.filter((f) => taskIds.includes(f.id));
      const newLogs = targetTasks.map((t) => {
        const pat = prev.patients.find((p) => p.id === t.patientId);
        const branch = prev.branches.find((b) => b.id === t.branchId);
        const personalized = renderedMessage
          .replace(/\{\{PatientName\}\}/g, pat?.fullName || 'Patient')
          .replace(/\{\{Medicine\}\}/g, t.reasonDetails)
          .replace(/\{\{Branch\}\}/g, branch?.name || 'HEAL Aesthetic Clinic')
          .replace(/\{\{ClinicPhone\}\}/g, branch?.phone || '+91 495 280 5200')
          .replace(/\{\{FollowUpDate\}\}/g, t.dueDate);

        return {
          id: uid('cl'),
          taskId: t.id,
          patientId: t.patientId,
          branchId: t.branchId,
          channel,
          templateName,
          messageBody: personalized,
          status: 'Delivered' as const,
          sentBy: sender,
          sentAt: nowIso,
        };
      });

      return {
        ...prev,
        followUps: prev.followUps.map((f) =>
          taskIds.includes(f.id) ? { ...f, status: 'Sent' as const, lastContact: TODAY_ISO } : f
        ),
        commLogs: [...newLogs, ...prev.commLogs],
      };
    });
    notify(`Sent ${taskIds.length} ${channel.toUpperCase()} reminder(s) and logged to Communication Logs.`);
  };

  const updateFollowUpStatus: ClinicContextValue['updateFollowUpStatus'] = (taskId, status, outcome) => {
    mutateDb((prev) => ({
      ...prev,
      followUps: prev.followUps.map((f) => (f.id === taskId ? { ...f, status, outcome } : f)),
    }));
    notify(`Follow-up task updated to ${status}.`);
  };

  const resolveFeedback = (feedbackId: string) => {
    mutateDb((prev) => ({
      ...prev,
      feedbacks: prev.feedbacks.map((fb) => (fb.id === feedbackId ? { ...fb, resolved: true } : fb)),
    }));
    notify('Feedback marked resolved.');
  };

  const addPatientDocument: ClinicContextValue['addPatientDocument'] = (patientId, docType, title, fileMeta) => {
    mutateDb((prev) => ({
      ...prev,
      patients: prev.patients.map((p) =>
        p.id === patientId
          ? {
              ...p,
              documents: [
                {
                  id: uid('doc'),
                  docType,
                  title,
                  uploadedAt: TODAY_ISO,
                  uploadedBy: currentUser?.fullName || 'Staff',
                  ...fileMeta,
                },
                ...p.documents,
              ],
            }
          : p
      ),
    }));
    notify('Document added to Patient 360°.');
  };

  const addPatientNote = async (patientId: string, category: Patient['notes'][number]['category'], text: string) => {
    try {
      await api.addPatientNote(patientId, category, text);
      await refreshData();
      notify('Note saved to Patient 360°.');
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  const updatePatientProfile: ClinicContextValue['updatePatientProfile'] = async (patientId, patch, amendmentReason) => {
    try {
      await api.updatePatientProfile(patientId, patch, amendmentReason);
      await refreshData();
      const updated = db.patients.find((p) => p.id === patientId);
      if (updated) {
        notify(`Updated profile for ${updated.fullName} with amendment history.`);
      }
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  const softDeletePatient: ClinicContextValue['softDeletePatient'] = async (patientId, reason) => {
    try {
      const target = db.patients.find((p) => p.id === patientId);
      if (!target) return;
      await api.softDeletePatient(patientId, reason);
      await refreshData();
      notify(`${target.fullName} moved to Recycle Bin.`);
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  const restorePatient: ClinicContextValue['restorePatient'] = async (patientId) => {
    try {
      const target = (db.recycleBinPatients || []).find((p) => p.id === patientId);
      if (!target) return;
      await api.restorePatient(patientId);
      await refreshData();
      notify(`${target.fullName} restored to Active Patient Directory.`);
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  const importDatabase: ClinicContextValue['importDatabase'] = (nextDb) => {
    const normalized: ClinicDatabase = {
      ...nextDb,
      doctorDutyStatus: nextDb.doctorDutyStatus || {},
      nursingMedOrders: nextDb.nursingMedOrders || [],
      nursingAdvice: nextDb.nursingAdvice || [],
      recycleBinPatients: nextDb.recycleBinPatients || [],
    };
    setDb(normalized);
    notify('Clinic JSON backup restored successfully.');
  };

  const importPatientsBulk: ClinicContextValue['importPatientsBulk'] = (rows) => {
    if (rows.length === 0) return;
    const baseNum = db.patients.length + (db.recycleBinPatients?.length || 0) + 1;
    const created: Patient[] = rows.map((row, idx) => {
      const seq = baseNum + idx;
      const year = new Date().getFullYear() - (row.ageValue || 25);
      return {
        id: uid('pat'),
        pid: `P${1025600 + seq}`,
        latestOpCode: `OP-2612-${String(seq).padStart(4, '0')}`,
        fullName: row.fullName,
        mobile: row.mobile,
        place: row.place || 'Kozhikode',
        dob: `${year}-01-01`,
        dobIsEstimated: true,
        ageValue: row.ageValue || 25,
        ageUnit: 'Years',
        sex: row.sex || 'Female',
        noKnownAllergies: true,
        allergies: [],
        noKnownComorbidities: true,
        comorbidities: [],
        noCurrentMedicines: true,
        currentMedicines: [],
        clinicalInfoVerified: false,
        whatsappOptIn: true,
        documents: [],
        notes: [],
        createdAt: TODAY_ISO,
        createdBy: currentUser?.fullName || 'CSV Import',
        assignedReceptionistId: currentUser?.role === 'receptionist' ? currentUser.id : 'st-rec-1',
      };
    });
    mutateDb(
      (prev) => ({
        ...prev,
        patients: [...created, ...prev.patients],
      }),
      { action: 'CSV_IMPORT_PATIENTS', entityType: 'patients', summary: `Imported ${created.length} patient record(s) from CSV` }
    );
    notify(`Imported ${created.length} patient(s) cleanly.`);
  };

  return (
    <ClinicContext.Provider
      value={{
        db,
        currentUser,
        activeBranchId,
        queuePrefs,
        nursingPrefs,
        toast,
        clearToast: () => setToast(null),
        notify,
        sessionReady,
        demoMode,
        login,
        demoLogin,
        loginAs,
        logout,
        switchBranch,
        resetDemoDatabase,
        updateQueuePrefs,
        updateNursingPrefs,
        refreshData,
        registerVisit,
        bookAppointment,
        cancelAppointment,
        markAppointmentNoShow,
        toggleDoctorDuty,
        blockDoctorSlots,
        quickCreatePatient,
        saveVitals,
        requestRepeatVitals,
        signConsultation,
        sendTreatmentAdviceToNursing,
        acknowledgeNursingAdvice,
        administerNursingMed,
        pushNursingMedToBilling,
        completeProcedure,
        startObservation,
        addObservationVitals,
        reportObservationAdverse,
        clearObservationByDoctor,
        completeObservation,
        publishLabResult,
        dispensePharmacyOrder,
        performQueueAction,
        updateDeptAssignment,
        collectInvoicePayment,
        addManualBillItem,
        cancelInvoiceItem,
        processInvoiceRefund,
        sendFollowUpMessage,
        updateFollowUpStatus,
        resolveFeedback,
        addPatientDocument,
        addPatientNote,
        updatePatientProfile,
        softDeletePatient,
        restorePatient,
        importDatabase,
        importPatientsBulk,
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
};
