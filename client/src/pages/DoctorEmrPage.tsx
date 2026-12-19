import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FlaskConical,
  HeartPulse,
  MessageSquarePlus,
  Pill,
  Plus,
  Send,
  Sparkles,
  Stethoscope,
  Syringe,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { clearHandoverKeys, getHandoverContext, setHandoverContext } from '../lib/sessionDrafts';
import { TODAY_ISO } from '../data/seedData';
import type {
  ConsultationComplaintItem,
  MedicationRoute,
  NebAgentLine,
  PrescriptionLine,
} from '../types/clinic';

type DetailedTab = 'complaints' | 'exam' | 'diagnosis' | 'medications' | 'orders' | 'advice';

interface ClinicalTemplate {
  id: string;
  label: string;
  complaints: string;
  icd10: string;
  diagnosis: string;
  notes: string;
  advice: string[];
  rx: Omit<PrescriptionLine, 'id'>[];
}

const CLINICAL_TEMPLATES: ClinicalTemplate[] = [
  {
    id: 'tpl-melasma',
    label: 'Melasma Protocol',
    complaints: 'Facial patchy hyperpigmentation over malar cheeks (3 months)',
    icd10: 'L81.1',
    diagnosis: 'Melasma / Facial Hyperpigmentation',
    notes: 'Wood lamp shows epidermal-mixed melasma. Advised broad-spectrum SPF 50+ q3h & depigmenting night routine.',
    advice: ['Strictly apply SPF 50+ every 3 hours indoors & outdoors.', 'Patch test Azelaic Acid on jawline first 3 nights.'],
    rx: [
      { route: 'Topical', form: 'Gel', medicineName: 'Azelaic Acid 10% Gel', strength: '10%', dosagePattern: '0-0-1', frequency: 'Once at night', durationDays: 30, qty: 1, isChronicRefillable: true, instructions: 'Thin pea-sized layer at night' },
      { route: 'Topical', form: 'Cream', medicineName: 'Tinted Mineral Sunscreen SPF 50+', strength: '50g', dosagePattern: '1-1-0', frequency: 'Morning & Noon', durationDays: 30, qty: 1, isChronicRefillable: true, instructions: 'Two-finger rule over face & neck' },
    ],
  },
  {
    id: 'tpl-acne',
    label: 'Acne Vulgaris',
    complaints: 'Recurrent inflammatory papules & comedones on cheeks & forehead (6 weeks)',
    icd10: 'L70.0',
    diagnosis: 'Acne Vulgaris',
    notes: 'Grade II papulopustular acne, mild post-inflammatory erythema. Avoid comedogenic moisturizers.',
    advice: ['Use gentle non-foaming cleanser twice daily.', 'Avoid picking lesions; report excess dryness/peeling.'],
    rx: [
      { route: 'Topical', form: 'Gel', medicineName: 'Adapalene 0.1% + Clindamycin Gel', strength: '0.1%/1%', dosagePattern: '0-0-1', frequency: 'Bedtime', durationDays: 30, qty: 1, isChronicRefillable: false, instructions: 'Apply after moisturizer buffer' },
      { route: 'Oral', form: 'Capsule', medicineName: 'Doxycycline 100mg', strength: '100mg', dosagePattern: '1-0-1', frequency: 'After food with full glass of water', durationDays: 10, qty: 20, isChronicRefillable: false },
    ],
  },
  {
    id: 'tpl-prp',
    label: 'PRP Hair Restoration',
    complaints: 'Progressive thinning over crown & frontal hairline (8 months)',
    icd10: 'L64.9',
    diagnosis: 'Androgenetic Alopecia',
    notes: 'Hamilton-Norwood Stage II/III. Planned PRP scalp session + peptide hair serum maintenance.',
    advice: ['Apply topical numbing cream 20 mins pre-PRP (skip if Lidocaine allergy).', 'Instruct patient not to wash scalp for 12 hrs post-PRP.'],
    rx: [
      { route: 'Inj', form: 'Injection', medicineName: 'Inj Biotin + D-Panthenol Complex', strength: '5mg / 2ml', dosagePattern: 'STAT', frequency: 'Single Dose', durationDays: 1, qty: 1, isChronicRefillable: false, injRoute: 'IM', adminMode: 'Direct', adminNote: 'Pre-PRP adjuvant injection' },
      { route: 'Topical', form: 'Solution', medicineName: 'Minoxidil 5% + Finasteride Solution', strength: '60ml', dosagePattern: '0-0-1', frequency: '1ml scalp nightly', durationDays: 30, qty: 1, isChronicRefillable: true },
    ],
  },
  {
    id: 'tpl-glow-iv',
    label: 'Glow IV + Prep',
    complaints: 'Dull skin tone & pre-event skin brightening request',
    icd10: 'L57.4',
    diagnosis: 'Photoaging / Uneven Skin Tone',
    notes: 'Checked baseline vitals & renal history. Cleared for slow Glutathione + Vit C IV infusion.',
    advice: ['Check baseline BP before starting IV drip.', 'Observe 20-30 mins post infusion for flushing or lightheadedness.'],
    rx: [
      { route: 'IVF', form: 'IV Fluid', medicineName: 'Glutathione + Vitamin C Infusion', strength: '600mg + 1000mg', dosagePattern: 'STAT', frequency: 'Over 20 mins', durationDays: 1, qty: 1, isChronicRefillable: false, ivfFluid: 'NS 0.9%', ivfVolumeMl: 100, flowRateMlHr: 300, ivfAddons: 'Inj Glutathione 600mg + Vitamin C 1g', bottles: 1, instructions: 'Slow drip; monitor pulse/BP' },
    ],
  },
  {
    id: 'tpl-uri',
    label: 'Acute Bronchospasm / URI',
    complaints: 'Dry cough, mild wheeze & nasal congestion (2 days)',
    icd10: 'J06.9',
    diagnosis: 'Acute Upper Respiratory Infection',
    notes: 'Mild bilateral expiratory wheeze, SpO2 stable. Ordered single-session combined nebulization + oral coverage.',
    advice: ['Administer Combined Nebulization sitting upright; recheck SpO2 15 mins post-neb.'],
    rx: [
      {
        route: 'Neb',
        form: 'Nebule',
        medicineName: 'Combined Bronchodilator + Corticosteroid Neb',
        strength: '2-Agent Mix',
        dosagePattern: 'STAT',
        frequency: 'Single Neb Session',
        durationDays: 1,
        qty: 1,
        isChronicRefillable: false,
        nebMode: 'Combined',
        nebAgents: [
          { drugName: 'Salbutamol Respules', dose: '2.5 mg / 2.5 ml', diluent: 'NS 2 ml' },
          { drugName: 'Budesonide Respules', dose: '0.5 mg / 2 ml', diluent: 'Mixed together' },
        ],
      },
      { route: 'Oral', form: 'Tablet', medicineName: 'Azithromycin 500mg', strength: '500mg', dosagePattern: '1-0-0', frequency: 'Once daily before food', durationDays: 3, qty: 3, isChronicRefillable: false },
    ],
  },
];

const ICD10_MAP: Record<string, string> = {
  'L81.1': 'Melasma / Facial Hyperpigmentation',
  'L70.0': 'Acne Vulgaris',
  'L64.9': 'Androgenetic Alopecia',
  'L57.4': 'Photoaging / Fine Lines',
  'L90.5': 'Post-Acne Atrophic Scars',
  'J06.9': 'Acute Upper Respiratory Infection',
};

const ROUTE_OPTIONS: MedicationRoute[] = ['Oral', 'Topical', 'Inhaler', 'IVF', 'Neb', 'Inj', 'Suppository'];
const NURSING_ROUTES = new Set<MedicationRoute>(['IVF', 'Neb', 'Inj', 'Suppository']);

const QUICK_COMPLAINTS = [
  'Fever', 'Cough', 'Headache', 'Body pain', 'Vomiting', 'Diarrhoea',
  'Sore throat', 'Breathlessness', 'Skin rash', 'Acne', 'Hair fall', 'Pigmentation',
];
const QUICK_CONDITIONS = [
  'Diabetes Mellitus', 'Hypertension', 'Asthma', 'Thyroid disorder', 'Heart disease', 'Other',
];
const QUICK_EXAM_FINDINGS = [
  'Conscious & oriented', 'Afebrile', 'No pallor', 'No icterus', 'No cyanosis',
  'No oedema', 'No lymphadenopathy', 'Chest clear', 'Abdomen soft', 'CVS: S1 S2 normal',
];
const QUICK_INVESTIGATIONS = [
  'CBC', 'RBS', 'HbA1c', 'Lipid Profile', 'LFT', 'RFT', 'Urine R/E', 'Chest X-ray', 'ECG', 'Thyroid Profile',
];
const QUICK_ADVICE_PILLS = [
  'Plenty of oral fluids', 'Adequate rest', 'Light diet', 'Steam inhalation',
  'Avoid oily / spicy food', 'Review if symptoms worsen',
  'Complete the full course of medicines', 'Use sunscreen SPF 30+',
];
const QUICK_MED_PILLS: Array<{ label: string; name: string; route: MedicationRoute; dose: string; freq: string; days: number }> = [
  { label: 'Paracetamol TAB 500', name: 'Paracetamol 500 mg Tab', route: 'Oral', dose: '1 Tab', freq: 'TID', days: 3 },
  { label: 'Amoxicillin CAP 500', name: 'Amoxicillin 500 mg Cap', route: 'Oral', dose: '1 Cap', freq: 'TID', days: 5 },
  { label: 'Azithromycin TAB 500', name: 'Azithromycin 500 mg Tab', route: 'Oral', dose: '1 Tab', freq: 'OD', days: 3 },
  { label: 'Cetirizine TAB 10', name: 'Cetirizine 10 mg Tab', route: 'Oral', dose: '1 Tab', freq: 'HS', days: 5 },
  { label: 'Montelukast TAB 10', name: 'Montelukast 10 mg Tab', route: 'Oral', dose: '1 Tab', freq: 'HS', days: 10 },
  { label: 'Metformin TAB 500', name: 'Metformin 500 mg Tab', route: 'Oral', dose: '1 Tab', freq: 'BD', days: 30 },
  { label: 'Amlodipine TAB 5', name: 'Amlodipine 5 mg Tab', route: 'Oral', dose: '1 Tab', freq: 'OD', days: 30 },
  { label: 'Salbutamol INH 100 mcg', name: 'Salbutamol 100 mcg Inhaler', route: 'Inhaler', dose: '2 Puffs', freq: 'SOS', days: 15 },
];

export const DoctorEmrPage: React.FC = () => {
  const {
    db,
    currentUser,
    activeBranchId,
    signConsultation,
    clearObservationByDoctor,
    sendTreatmentAdviceToNursing,
    requestRepeatVitals,
  } = useClinic();
  const navigate = useNavigate();

  const myQueueVisits = useMemo(() => {
    return db.visits
      .filter((v) => {
        if (v.branchId !== activeBranchId || v.status !== 'active') return false;
        if (currentUser?.role === 'doctor') return v.doctorId === currentUser.id;
        return true;
      })
      .sort((a, b) => {
        const tokA = db.tokens.find((t) => t.visitId === a.id)?.priorityRank ?? 100;
        const tokB = db.tokens.find((t) => t.visitId === b.id)?.priorityRank ?? 100;
        return tokA - tokB;
      });
  }, [db.visits, db.tokens, activeBranchId, currentUser]);

  const [selectedVisitId, setSelectedVisitId] = useState(myQueueVisits[0]?.id || '');

  useEffect(() => {
    const h = getHandoverContext();
    if (h.activeVisitId) {
      setSelectedVisitId(h.activeVisitId);
      clearHandoverKeys(['activeVisitId']);
    }
  }, []);

  const visit = myQueueVisits.find((v) => v.id === selectedVisitId) || myQueueVisits[0];
  const patient = visit ? db.patients.find((p) => p.id === visit.patientId) : undefined;
  const vitals = visit ? db.vitals.find((vt) => vt.visitId === visit.id) : undefined;
  const token = visit ? db.tokens.find((t) => t.visitId === visit.id) : undefined;

  // EMR Modes
  const [emrMode, setEmrMode] = useState<'fast' | 'detailed'>('fast');
  const [detailedTab, setDetailedTab] = useState<DetailedTab>('complaints');
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Clinical Assessment
  const [complaints, setComplaints] = useState('');
  const [complaintList, setComplaintList] = useState<ConsultationComplaintItem[]>([]);
  const [newComplaintText, setNewComplaintText] = useState('');
  const [newComplaintDur, setNewComplaintDur] = useState('2 weeks');
  const [newComplaintSev, setNewComplaintSev] = useState<'Mild' | 'Moderate' | 'Severe'>('Moderate');
  const [hpi, setHpi] = useState('');
  const [pastHistory, setPastHistory] = useState('');
  const [examFindings, setExamFindings] = useState('');
  const [notes, setNotes] = useState('');
  const [icd10, setIcd10] = useState('L81.1');
  const [diagnosis, setDiagnosis] = useState('Melasma / Facial Hyperpigmentation');
  const [secondaryDxText, setSecondaryDxText] = useState('');
  const [complaintRows, setComplaintRows] = useState<Array<{ text: string; days: string }>>([]);
  const [conditionTags, setConditionTags] = useState<string[]>([]);
  const [investigationNotes, setInvestigationNotes] = useState('');
  const [selectedInvestigations, setSelectedInvestigations] = useState<string[]>([]);
  const [otherInvestigation, setOtherInvestigation] = useState('');
  const [diagnosesList, setDiagnosesList] = useState<Array<{ text: string; certainty: 'Provisional' | 'Confirmed' }>>([]);
  const [diagCertainty, setDiagCertainty] = useState<'Provisional' | 'Confirmed'>('Provisional');
  const [followUpNote, setFollowUpNote] = useState('');

  // Allergy override
  const [allergyOverrideConfirmed, setAllergyOverrideConfirmed] = useState(false);
  const [allergyOverrideReason, setAllergyOverrideReason] = useState('');

  // Route-based Rx builder state
  const [rxRoute, setRxRoute] = useState<MedicationRoute>('Oral');
  const [rxList, setRxList] = useState<PrescriptionLine[]>([]);
  const [medPicker, setMedPicker] = useState(db.medicines[0]?.id || '');
  const [customDrugName, setCustomDrugName] = useState('');
  const [customStrength, setCustomStrength] = useState('500mg');
  const [dosagePattern, setDosagePattern] = useState('1-0-1');
  const [durationDays, setDurationDays] = useState('15');
  const [rxInstructions, setRxInstructions] = useState('');

  // IVF fields
  const [ivfFluid, setIvfFluid] = useState('NS 0.9%');
  const [ivfVolumeMl, setIvfVolumeMl] = useState('100');
  const [flowRateMlHr, setFlowRateMlHr] = useState('300');
  const [ivfAddons, setIvfAddons] = useState('Inj Glutathione 600mg + Vitamin C 1g');
  const [ivfBottles, setIvfBottles] = useState('1');

  // Neb fields
  const [nebMode, setNebMode] = useState<'Single' | 'Combined'>('Single');
  const [nebAgents, setNebAgents] = useState<NebAgentLine[]>([
    { drugName: 'Salbutamol Respules', dose: '2.5 mg / 2.5 ml', diluent: 'NS 2 ml' },
    { drugName: 'Budesonide Respules', dose: '0.5 mg / 2 ml', diluent: 'Mix together' },
  ]);

  // Inj / Supp fields
  const [injRoute, setInjRoute] = useState<'IM' | 'IV' | 'SC' | 'ID'>('IV');
  const [adminMode, setAdminMode] = useState<'Direct' | 'Mixed' | 'Diluted'>('Direct');
  const [adminFluid, setAdminFluid] = useState('100 ml NS');

  // Orders & Advice
  const [labIds, setLabIds] = useState<string[]>([]);
  const [procIds, setProcIds] = useState<string[]>([]);
  const [obsRequested, setObsRequested] = useState(false);
  const [obsReason, setObsReason] = useState('Post-Injection Observation');
  const [obsInstruction, setObsInstruction] = useState('Keep under observation for 30 minutes and monitor BP.');
  const [followupDate, setFollowupDate] = useState('');
  const [adviceDraft, setAdviceDraft] = useState('');
  const [advicePriority, setAdvicePriority] = useState<'Routine' | 'Important' | 'Stat'>('Routine');
  const [adviceLines, setAdviceLines] = useState<string[]>([]);

  useEffect(() => {
    if (visit) {
      setComplaints(visit.reasonForVisit);
      setAllergyOverrideConfirmed(false);
      setAllergyOverrideReason('');
    }
  }, [visit?.id]);

  const pendingObsReviews = db.observations.filter(
    (o) => o.branchId === activeBranchId && o.doctorReviewStatus === 'Pending Doctor Review'
  );

  // Check if any Rx or Proc conflicts with patient documented allergies
  const allergyConflicts = useMemo(() => {
    if (!patient || patient.noKnownAllergies || patient.allergies.length === 0) return [];
    const tokens = patient.allergies.flatMap((a) =>
      a
        .toLowerCase()
        .split(/[\s,/()-]+/)
        .filter((w) => w.length >= 4)
    );
    const hits: string[] = [];
    rxList.forEach((r) => {
      const hay = `${r.medicineName} ${r.ivfAddons || ''} ${r.instructions || ''}`.toLowerCase();
      tokens.forEach((tok) => {
        if (hay.includes(tok) && !hits.includes(`${r.medicineName} matches allergy "${tok}"`)) {
          hits.push(`${r.medicineName} matches allergy "${tok}"`);
        }
      });
    });
    procIds.forEach((id) => {
      const srv = db.services.find((s) => s.id === id);
      if (srv && tokens.some((t) => t === 'lidocaine') && (srv.name.includes('PRP') || srv.name.includes('MNRF') || srv.name.includes('Laser'))) {
        hits.push(`${srv.name} typically uses topical Lidocaine numbing`);
      }
    });
    return hits;
  }, [patient, rxList, procIds, db.services]);

  const patientPastConsults = useMemo(() => {
    if (!patient) return [];
    return db.consultations.filter((c) => c.patientId === patient.id && c.visitId !== visit?.id && c.status === 'completed');
  }, [db.consultations, patient, visit?.id]);

  const visitNursingAdvice = useMemo(() => {
    if (!visit) return [];
    return (db.nursingAdvice || []).filter((n) => n.visitId === visit.id);
  }, [db.nursingAdvice, visit]);

  const applyTemplate = (tpl: ClinicalTemplate) => {
    setComplaints(tpl.complaints);
    setIcd10(tpl.icd10);
    setDiagnosis(tpl.diagnosis);
    setNotes(tpl.notes);
    setAdviceLines(tpl.advice);
    setRxList(tpl.rx.map((r, i) => ({ ...r, id: `rx-${Date.now()}-${i}` })));
  };

  const addComplaintChip = () => {
    if (!newComplaintText.trim()) return;
    const item: ConsultationComplaintItem = {
      complaint: newComplaintText.trim(),
      duration: newComplaintDur,
      severity: newComplaintSev,
    };
    setComplaintList((p) => [...p, item]);
    setComplaints((prev) =>
      prev ? `${prev}; ${item.complaint} (${item.duration})` : `${item.complaint} (${item.duration})`
    );
    setNewComplaintText('');
  };

  const addMedicine = () => {
    const days = Math.max(1, Number(durationDays) || 1);
    const med = db.medicines.find((m) => m.id === medPicker);
    const id = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    if (rxRoute === 'Oral' || rxRoute === 'Topical' || rxRoute === 'Inhaler') {
      const name = customDrugName.trim() || med?.displayName || 'Medicine';
      const strength = customDrugName.trim() ? customStrength : med?.defaultStrength || '';
      const mult = dosagePattern === '1-1-1' ? 3 : dosagePattern === '1-0-1' ? 2 : 1;
      setRxList((prev) => [
        ...prev,
        {
          id,
          route: rxRoute,
          form: rxRoute === 'Topical' ? 'Cream/Gel' : rxRoute === 'Inhaler' ? 'Inhaler' : med?.form || 'Tablet',
          medicineName: name,
          strength,
          dosagePattern,
          frequency: med?.defaultFrequency || dosagePattern,
          durationDays: days,
          qty: rxRoute === 'Oral' ? days * mult : 1,
          isChronicRefillable: med?.isChronicRefillable ?? false,
          instructions: rxInstructions.trim() || undefined,
        },
      ]);
      setCustomDrugName('');
      setRxInstructions('');
      return;
    }

    if (rxRoute === 'IVF') {
      const drug = customDrugName.trim() || 'Glutathione + Vitamin C Infusion';
      setRxList((prev) => [
        ...prev,
        {
          id,
          route: 'IVF',
          form: 'IV Fluid',
          medicineName: drug,
          strength: `${ivfVolumeMl}ml`,
          dosagePattern: 'STAT',
          frequency: `@ ${flowRateMlHr} ml/hr`,
          durationDays: 1,
          qty: Math.max(1, Number(ivfBottles) || 1),
          isChronicRefillable: false,
          ivfFluid,
          ivfVolumeMl: Number(ivfVolumeMl) || 100,
          flowRateMlHr: Number(flowRateMlHr) || 100,
          ivfAddons,
          bottles: Number(ivfBottles) || 1,
          instructions: rxInstructions.trim() || ivfAddons,
        },
      ]);
      setCustomDrugName('');
      return;
    }

    if (rxRoute === 'Neb') {
      const validAgents = nebAgents.filter((a) => a.drugName.trim()).slice(0, 4);
      const primaryName =
        nebMode === 'Combined'
          ? `Combined Neb (${validAgents.map((a) => a.drugName).join(' + ')})`
          : validAgents[0]?.drugName || customDrugName.trim() || 'Salbutamol Respules';
      setRxList((prev) => [
        ...prev,
        {
          id,
          route: 'Neb',
          form: 'Nebule',
          medicineName: primaryName,
          strength: nebMode === 'Combined' ? `${validAgents.length} Agents` : validAgents[0]?.dose || '2.5 mg',
          dosagePattern: 'STAT',
          frequency: nebMode === 'Combined' ? 'Mix together in 1 session' : 'Single Neb Session',
          durationDays: 1,
          qty: 1,
          isChronicRefillable: false,
          nebMode,
          nebAgents: nebMode === 'Combined' ? validAgents : [validAgents[0] || { drugName: primaryName, dose: '2.5 mg' }],
          instructions: rxInstructions.trim() || undefined,
        },
      ]);
      return;
    }

    if (rxRoute === 'Inj') {
      const name = customDrugName.trim() || 'Inj Ondansetron / Biotin';
      setRxList((prev) => [
        ...prev,
        {
          id,
          route: 'Inj',
          form: 'Injection',
          medicineName: name,
          strength: customStrength || '2ml',
          dosagePattern: 'STAT',
          frequency: `${injRoute} (${adminMode})`,
          durationDays: 1,
          qty: 1,
          isChronicRefillable: false,
          injRoute,
          adminMode,
          adminFluid: adminMode === 'Direct' ? undefined : adminFluid,
          adminNote: rxInstructions.trim() || undefined,
        },
      ]);
      setCustomDrugName('');
      return;
    }

    // Suppository
    const suppName = customDrugName.trim() || 'Paracetamol Suppository';
    setRxList((prev) => [
      ...prev,
      {
        id,
        route: 'Suppository',
        form: 'Suppository',
        medicineName: suppName,
        strength: customStrength || '250mg',
        dosagePattern: 'STAT',
        frequency: 'PR STAT',
        durationDays: 1,
        qty: 1,
        isChronicRefillable: false,
        instructions: rxInstructions.trim() || 'Administer per rectally',
      },
    ]);
    setCustomDrugName('');
  };

  const handleSendAdviceLive = () => {
    if (!visit || !patient || !adviceDraft.trim()) return;
    sendTreatmentAdviceToNursing(visit.id, patient.id, adviceDraft.trim(), 'EMR Advice', advicePriority);
    setAdviceLines((p) => [...p, adviceDraft.trim()]);
    setAdviceDraft('');
  };

  const handleSign = () => {
    if (!visit) return;
    if (allergyConflicts.length > 0 && !allergyOverrideConfirmed) {
      return;
    }
    const secDx = secondaryDxText.trim()
      ? [{ code: 'L98.9', description: secondaryDxText.trim() }]
      : undefined;

    signConsultation({
      visitId: visit.id,
      emrMode,
      chiefComplaints: complaints,
      complaintList,
      hpi: hpi || undefined,
      pastHistory: pastHistory || undefined,
      examFindings: examFindings || undefined,
      clinicalNotes: notes,
      icd10Code: icd10,
      diagnosisText: diagnosis,
      secondaryDiagnoses: secDx,
      adviceLines: adviceLines.length > 0 ? adviceLines : undefined,
      allergyOverrideReason: allergyConflicts.length > 0 ? allergyOverrideReason || 'Doctor clinically cleared' : undefined,
      prescriptions: rxList,
      orderedLabServiceIds: labIds,
      orderedProcedureServiceIds: procIds,
      observationRequested: obsRequested,
      observationReason: obsReason,
      observationInstruction: obsInstruction,
      observationDurationMin: 30,
      followupDate: followupDate || undefined,
    });
    setRxList([]);
    setComplaintList([]);
    setLabIds([]);
    setProcIds([]);
    setObsRequested(false);
    setNotes('');
    setHpi('');
    setExamFindings('');
    setAdviceLines([]);
    setSecondaryDxText('');
    setShowPreviewModal(false);
  };

  const pharmacyRxCount = rxList.filter((r) => !r.route || !NURSING_ROUTES.has(r.route)).length;
  const nursingRxCount = rxList.filter((r) => r.route && NURSING_ROUTES.has(r.route)).length;

  return (
    <AppShell
      title="Doctor Consultation (EMR)"
      subtitle="Fast & Detailed Modes • Route-Based Rx (Pharmacy vs Nursing Med Admin) • Live Treatment Advice Sync"
    >
      <div className="space-y-4">
        {/* Pending Adverse Event Sign-off Alerts */}
        {pendingObsReviews.map((obs) => {
          const p = db.patients.find((x) => x.id === obs.patientId);
          return (
            <div key={obs.id} className="p-3 rounded-xl bg-rose-50 border border-rose-300 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-rose-900">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  <strong>Nurse Escalation ({obs.bayNo}):</strong> {p?.fullName} — {obs.adverseDetails}
                </span>
              </div>
              <button
                onClick={() => clearObservationByDoctor(obs.id)}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
              >
                Review &amp; Clear for Discharge
              </button>
            </div>
          );
        })}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 3 Cols: My Consultation Queue */}
          <div className="lg:col-span-3 space-y-3 h-fit">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900">My Queue ({myQueueVisits.length})</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">Triage Sorted</span>
              </div>
              {myQueueVisits.length === 0 ? (
                <div className="text-xs text-slate-400 py-6 text-center">No active patients in your queue.</div>
              ) : (
                myQueueVisits.map((v) => {
                  const pat = db.patients.find((p) => p.id === v.patientId);
                  const tok = db.tokens.find((t) => t.visitId === v.id);
                  const active = visit?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVisitId(v.id)}
                      className={`w-full text-left p-2.5 rounded-xl border cursor-pointer ${
                        active ? 'bg-blue-50 border-blue-500' : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-xs text-slate-900 truncate">
                          {tok?.tokenNumber || v.opCode} — {pat?.fullName}
                        </span>
                        {v.triage !== 'routine' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-600 text-white font-bold uppercase shrink-0">
                            {v.triage}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">{v.reasonForVisit}</div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Prior Visit History Mini Timeline */}
            {visit && patient && (
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2 text-xs">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600" /> Prior Consultations ({patientPastConsults.length})
                </div>
                {patientPastConsults.length === 0 ? (
                  <p className="text-[11px] text-slate-400">First recorded encounter in clinic.</p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {patientPastConsults.map((pc) => (
                      <div key={pc.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                        <div className="font-bold text-slate-800">{pc.icd10Code} — {pc.diagnosisText}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{pc.chiefComplaints}</div>
                        {pc.signedAt && <div className="text-[10px] text-slate-400 mt-0.5">{pc.signedAt.slice(0, 10)}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right 9 Cols: EMR Workspace */}
          {visit && patient ? (
            <div className="lg:col-span-9 space-y-4">
              {/* Patient Header + Mode Switcher + Quick Templates */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold text-slate-900">{patient.fullName}</h2>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">
                        {token?.tokenNumber || visit.opCode}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-semibold">
                        {visit.visitType}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {patient.ageValue} {patient.ageUnit} • {patient.sex} • PID: {patient.pid} • Comorbidities:{' '}
                      <strong>{patient.comorbidities.join(', ') || 'None'}</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setEmrMode('fast')}
                        className={`px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer ${
                          emrMode === 'fast' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5 text-amber-500" /> Fast Mode
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmrMode('detailed')}
                        className={`px-2.5 py-1.5 rounded-lg cursor-pointer ${
                          emrMode === 'detailed' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        ☰ Detailed Mode
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => requestRepeatVitals(visit.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-sky-50 text-sky-800 text-xs font-bold flex items-center gap-1 hover:bg-sky-100 cursor-pointer"
                    >
                      <HeartPulse className="w-3.5 h-3.5" /> Repeat Vitals
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHandoverContext({ selectedPatientId: patient.id });
                        navigate('/patients');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                    >
                      Patient 360°
                    </button>
                  </div>
                </div>

                {/* Quick Clinical Templates */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" /> Quick Templates:
                  </span>
                  {CLINICAL_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                {!patient.noKnownAllergies && patient.allergies.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    ALLERGY ALERT: {patient.allergies.join(', ')}
                  </div>
                )}

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <div><span className="text-slate-500">BP:</span> <strong>{vitals?.bpSystolic ? `${vitals.bpSystolic}/${vitals.bpDiastolic}` : '—'}</strong></div>
                  <div><span className="text-slate-500">Pulse:</span> <strong>{vitals?.pulseBpm || '—'}</strong></div>
                  <div><span className="text-slate-500">Temp:</span> <strong>{vitals?.tempC ? `${((vitals.tempC * 9) / 5 + 32).toFixed(1)}°F` : '—'}</strong></div>
                  <div><span className="text-slate-500">SpO2:</span> <strong>{vitals?.spo2Pct ? `${vitals.spo2Pct}%` : '—'}</strong></div>
                  <div><span className="text-slate-500">BMI:</span> <strong>{vitals?.bmi || '—'}</strong></div>
                  <div><span className="text-slate-500">Sugar:</span> <strong>{vitals?.bloodSugarMgdl || '—'}</strong></div>
                </div>
              </div>

              {/* Detailed Mode Sub-Tabs */}
              {emrMode === 'detailed' && (
                <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-2xl border border-slate-200 text-xs font-bold">
                  {(
                    [
                      ['complaints', '1. Complaints & HPI'],
                      ['exam', '2. Systemic Exam'],
                      ['diagnosis', '3. Diagnosis & ICD'],
                      ['medications', `4. Route Rx (${rxList.length})`],
                      ['orders', `5. Labs & Nursing (${labIds.length + procIds.length})`],
                      ['advice', `6. Advice & Follow-Up`],
                    ] as [DetailedTab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDetailedTab(id)}
                      className={`px-3 py-1.5 rounded-xl cursor-pointer ${
                        detailedTab === id ? 'bg-[#8B6442] text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {/* Section: Complaints, Examination & Diagnosis */}
              {(emrMode === 'fast' || detailedTab === 'complaints' || detailedTab === 'exam' || detailedTab === 'diagnosis') && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                  <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-blue-600" /> Clinical Assessment &amp; Diagnosis
                  </div>

                  {(emrMode === 'fast' || detailedTab === 'complaints') && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={newComplaintText}
                          onChange={(e) => setNewComplaintText(e.target.value)}
                          placeholder="Add structured complaint (e.g. Malar pigmentation)"
                          className="flex-1 min-w-44 px-3 py-1.5 border rounded-lg"
                        />
                        <input
                          value={newComplaintDur}
                          onChange={(e) => setNewComplaintDur(e.target.value)}
                          placeholder="Duration"
                          className="w-28 px-2.5 py-1.5 border rounded-lg"
                        />
                        <select
                          value={newComplaintSev}
                          onChange={(e) => setNewComplaintSev(e.target.value as 'Mild' | 'Moderate' | 'Severe')}
                          className="px-2.5 py-1.5 border rounded-lg bg-white"
                        >
                          <option value="Mild">Mild</option>
                          <option value="Moderate">Moderate</option>
                          <option value="Severe">Severe</option>
                        </select>
                        <button
                          type="button"
                          onClick={addComplaintChip}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold cursor-pointer"
                        >
                          + Add Complaint
                        </button>
                      </div>
                      {complaintList.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {complaintList.map((c, idx) => (
                            <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-900 font-semibold">
                              {c.complaint} ({c.duration} • {c.severity})
                              <button type="button" onClick={() => setComplaintList((p) => p.filter((_, i) => i !== idx))} className="text-blue-700 cursor-pointer">×</button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div>
                        <label className="block font-semibold mb-1">Chief Complaints Summary</label>
                        <input value={complaints} onChange={(e) => setComplaints(e.target.value)} placeholder="Describe the complaints in the patient's words..." className="w-full px-3 py-2 border rounded-lg" />
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {QUICK_COMPLAINTS.map((qc) => (
                            <button
                              key={qc}
                              type="button"
                              onClick={() => {
                                if (!complaintRows.some((r) => r.text === qc)) {
                                  setComplaintRows((p) => [...p, { text: qc, days: '1' }]);
                                }
                                setComplaints((prev) => (prev ? `${prev}, ${qc}` : qc));
                              }}
                              className="px-2.5 py-1 rounded-full border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-700 font-semibold cursor-pointer"
                            >
                              + {qc}
                            </button>
                          ))}
                        </div>
                        {complaintRows.length > 0 && (
                          <div className="mt-2 border border-slate-200 rounded-lg overflow-hidden">
                            <div className="grid grid-cols-12 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-600 border-b">
                              <div className="col-span-8">Complaint</div>
                              <div className="col-span-3">Days</div>
                              <div className="col-span-1" />
                            </div>
                            {complaintRows.map((row, idx) => (
                              <div key={idx} className="grid grid-cols-12 items-center px-2.5 py-1 border-b last:border-b-0 gap-2">
                                <input
                                  value={row.text}
                                  onChange={(e) => setComplaintRows((p) => p.map((r, i) => (i === idx ? { ...r, text: e.target.value } : r)))}
                                  className="col-span-8 px-2 py-1 border border-slate-200 rounded text-xs"
                                />
                                <input
                                  value={row.days}
                                  onChange={(e) => setComplaintRows((p) => p.map((r, i) => (i === idx ? { ...r, days: e.target.value } : r)))}
                                  placeholder="Days"
                                  className="col-span-3 px-2 py-1 border border-slate-200 rounded text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => setComplaintRows((p) => p.filter((_, i) => i !== idx))}
                                  className="col-span-1 text-rose-500 font-bold cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Past Medical History</label>
                        <textarea rows={2} value={pastHistory} onChange={(e) => setPastHistory(e.target.value)} placeholder="Past illnesses, surgeries, hospitalisations..." className="w-full px-3 py-2 border rounded-lg" />
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {QUICK_CONDITIONS.map((cond) => {
                            const active = conditionTags.includes(cond);
                            return (
                              <button
                                key={cond}
                                type="button"
                                onClick={() => {
                                  setConditionTags((p) => (active ? p.filter((x) => x !== cond) : [...p, cond]));
                                  if (!active) setPastHistory((prev) => (prev ? `${prev}, ${cond}` : cond));
                                }}
                                className={`px-2.5 py-1 rounded-full border font-semibold cursor-pointer ${
                                  active ? 'bg-blue-600 border-blue-600 text-white' : 'border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-700'
                                }`}
                              >
                                + {cond}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {emrMode === 'detailed' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-semibold mb-1">History of Present Illness (HPI)</label>
                            <textarea rows={2} value={hpi} onChange={(e) => setHpi(e.target.value)} placeholder="Onset, progression, aggravating/relieving factors..." className="w-full px-3 py-2 border rounded-lg" />
                          </div>
                          <div>
                            <label className="block font-semibold mb-1">Past / Medication / Family History</label>
                            <textarea rows={2} value={pastHistory} onChange={(e) => setPastHistory(e.target.value)} placeholder="Prior peels/lasers, photosensitivity, thyroid..." className="w-full px-3 py-2 border rounded-lg" />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {(emrMode === 'fast' || detailedTab === 'exam') && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {emrMode === 'detailed' && (
                        <div>
                          <label className="block font-semibold mb-1">Cutaneous &amp; Systemic Examination</label>
                          <textarea rows={2} value={examFindings} onChange={(e) => setExamFindings(e.target.value)} placeholder="Fitzpatrick skin type, Wood lamp, erythema, systemic CVS/RS..." className="w-full px-3 py-2 border rounded-lg" />
                        </div>
                      )}
                      <div className={emrMode === 'fast' ? 'md:col-span-2' : ''}>
                        <label className="block font-semibold mb-1">Examination Findings &amp; Clinical Plan</label>
                        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="General and systemic examination findings..." className="w-full px-3 py-2 border rounded-lg" />
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {QUICK_EXAM_FINDINGS.map((ef) => (
                            <button
                              key={ef}
                              type="button"
                              onClick={() => setNotes((prev) => (prev ? `${prev}; ${ef}` : ef))}
                              className="px-2.5 py-1 rounded-full border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-700 font-semibold cursor-pointer"
                            >
                              + {ef}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="md:col-span-2 border border-slate-200 rounded-xl p-3 bg-slate-50/60 space-y-2">
                        <div className="font-bold text-slate-800">4 · Investigation</div>
                        <input
                          value={investigationNotes}
                          onChange={(e) => setInvestigationNotes(e.target.value)}
                          placeholder="Notes, e.g. fasting sample, bring previous reports"
                          className="w-full px-3 py-1.5 border rounded-lg bg-white"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_INVESTIGATIONS.map((inv) => {
                            const on = selectedInvestigations.includes(inv);
                            return (
                              <button
                                key={inv}
                                type="button"
                                onClick={() => setSelectedInvestigations((p) => (on ? p.filter((x) => x !== inv) : [...p, inv]))}
                                className={`px-2.5 py-1 rounded-full border font-semibold cursor-pointer ${
                                  on ? 'bg-blue-600 border-blue-600 text-white' : 'border-blue-200 bg-white hover:bg-blue-50 text-blue-700'
                                }`}
                              >
                                {on ? '✓ ' : '+ '}{inv}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex gap-2">
                          <input
                            value={otherInvestigation}
                            onChange={(e) => setOtherInvestigation(e.target.value)}
                            placeholder="Other test..."
                            className="flex-1 px-3 py-1.5 border rounded-lg bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const t = otherInvestigation.trim();
                              if (!t) return;
                              if (!selectedInvestigations.includes(t)) setSelectedInvestigations((p) => [...p, t]);
                              setOtherInvestigation('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {(emrMode === 'fast' || detailedTab === 'diagnosis') && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Primary ICD-10 Code</label>
                        <select
                          value={icd10}
                          onChange={(e) => {
                            const code = e.target.value;
                            setIcd10(code);
                            if (ICD10_MAP[code]) setDiagnosis(ICD10_MAP[code]);
                          }}
                          className="w-full px-3 py-2 border rounded-lg bg-white"
                        >
                          {Object.entries(ICD10_MAP).map(([code, desc]) => (
                            <option key={code} value={code}>{code} — {desc}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Primary Diagnosis</label>
                        <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Secondary / Differential Dx</label>
                        <div className="flex gap-1.5">
                          <input value={secondaryDxText} onChange={(e) => setSecondaryDxText(e.target.value)} placeholder="Search or type diagnosis..." className="flex-1 px-3 py-2 border rounded-lg" />
                          <select
                            value={diagCertainty}
                            onChange={(e) => setDiagCertainty(e.target.value as 'Provisional' | 'Confirmed')}
                            className="px-2 py-2 border rounded-lg bg-white"
                          >
                            <option value="Provisional">Provisional</option>
                            <option value="Confirmed">Confirmed</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const t = secondaryDxText.trim();
                              if (!t) return;
                              setDiagnosesList((p) => [...p, { text: t, certainty: diagCertainty }]);
                              if (!diagnosis.trim()) setDiagnosis(t);
                              setSecondaryDxText('');
                            }}
                            className="px-3 py-2 rounded-lg bg-blue-600 text-white font-bold cursor-pointer"
                          >
                            Add
                          </button>
                        </div>
                        {diagnosesList.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {diagnosesList.map((d, i) => (
                              <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold">
                                {d.text} ({d.certainty})
                                <button type="button" onClick={() => setDiagnosesList((p) => p.filter((_, idx) => idx !== i))} className="cursor-pointer">×</button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Section: Route-Based Medication Builder */}
              {(emrMode === 'fast' || detailedTab === 'medications') && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <Pill className="w-4 h-4 text-purple-600" /> Route-Based Medications
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-semibold">
                        Pharmacy ({pharmacyRxCount})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold">
                        Nursing Med Admin ({nursingRxCount})
                      </span>
                    </div>
                  </div>

                  {/* Quick Medication Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_MED_PILLS.map((qm) => (
                      <button
                        key={qm.label}
                        type="button"
                        onClick={() => {
                          setRxList((prev) => [
                            ...prev,
                            {
                              id: 'rx_' + Math.random().toString(36).slice(2, 8),
                              medicineId: qm.label,
                              medicineName: qm.name,
                              strength: qm.dose,
                              frequency: qm.freq,
                              qty: qm.days,
                              isChronicRefillable: false,
                              route: qm.route,
                              dosagePattern: qm.freq,
                              durationDays: qm.days,
                              instructions: qm.dose,
                              dispenseChannel: NURSING_ROUTES.has(qm.route) ? 'nursing' : 'pharmacy',
                            },
                          ]);
                        }}
                        className="px-2.5 py-1 rounded-full border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-700 font-semibold cursor-pointer"
                      >
                        + {qm.label}
                      </button>
                    ))}
                  </div>

                  {/* Route Tabs */}
                  <div className="flex flex-wrap gap-1.5">
                    {ROUTE_OPTIONS.map((rt) => {
                      const isNursing = NURSING_ROUTES.has(rt);
                      return (
                        <button
                          key={rt}
                          type="button"
                          onClick={() => setRxRoute(rt)}
                          className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer flex items-center gap-1 ${
                            rxRoute === rt
                              ? isNursing
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-purple-700 text-white border-purple-700'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {isNursing && <Syringe className="w-3 h-3" />}
                          {rt}
                        </button>
                      );
                    })}
                  </div>

                  <div className="text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600">
                    {NURSING_ROUTES.has(rxRoute) ? (
                      <>
                        <strong>Nursing Administration Route ({rxRoute}):</strong> Goes ONLY to <em>Nursing → Medication Administration</em> (NOT billed until nurse records items used &amp; pushes to Billing).
                      </>
                    ) : (
                      <>
                        <strong>Dispensary Route ({rxRoute}):</strong> Sent to Pharmacy FEFO dispensing queue.
                      </>
                    )}
                  </div>

                  {/* Dynamic Route Inputs */}
                  {(rxRoute === 'Oral' || rxRoute === 'Topical' || rxRoute === 'Inhaler') && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <select
                        value={medPicker}
                        onChange={(e) => setMedPicker(e.target.value)}
                        className="sm:col-span-4 px-3 py-2 border rounded-lg bg-white"
                      >
                        {db.medicines.map((m) => (
                          <option key={m.id} value={m.id}>{m.displayName} ({m.defaultStrength})</option>
                        ))}
                      </select>
                      <input
                        value={customDrugName}
                        onChange={(e) => setCustomDrugName(e.target.value)}
                        placeholder="Or custom drug name..."
                        className="sm:col-span-3 px-2.5 py-2 border rounded-lg"
                      />
                      <select value={dosagePattern} onChange={(e) => setDosagePattern(e.target.value)} className="sm:col-span-2 px-2.5 py-2 border rounded-lg bg-white">
                        {['1-0-0', '1-0-1', '1-1-1', '0-0-1', 'SOS', 'STAT'].map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                      <input type="number" min={1} value={durationDays} onChange={(e) => setDurationDays(e.target.value)} className="sm:col-span-1 px-2 py-2 border rounded-lg" placeholder="Days" />
                      <button type="button" onClick={addMedicine} className="sm:col-span-2 px-3 py-2 rounded-lg bg-purple-700 text-white font-bold flex items-center justify-center gap-1 cursor-pointer">
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                  )}

                  {rxRoute === 'IVF' && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input value={customDrugName} onChange={(e) => setCustomDrugName(e.target.value)} placeholder="Infusion Name (e.g. Glutathione Glow IV)" className="sm:col-span-3 px-2.5 py-2 border rounded-lg" />
                      <select value={ivfFluid} onChange={(e) => setIvfFluid(e.target.value)} className="sm:col-span-2 px-2.5 py-2 border rounded-lg bg-white">
                        {['NS 0.9%', 'RL', 'DNS', 'D5W'].map((f) => <option key={f} value={f}>{f}</option>)}
                      </select>
                      <input type="number" value={ivfVolumeMl} onChange={(e) => setIvfVolumeMl(e.target.value)} placeholder="ml" className="sm:col-span-1 px-2 py-2 border rounded-lg" title="Volume (ml)" />
                      <input type="number" value={flowRateMlHr} onChange={(e) => setFlowRateMlHr(e.target.value)} placeholder="ml/hr" className="sm:col-span-1 px-2 py-2 border rounded-lg" title="Flow rate (ml/hr)" />
                      <input type="number" min={1} value={ivfBottles} onChange={(e) => setIvfBottles(e.target.value)} placeholder="Btls" className="sm:col-span-1 px-2 py-2 border rounded-lg" title="Bottles" />
                      <input value={ivfAddons} onChange={(e) => setIvfAddons(e.target.value)} placeholder="Add-ons..." className="sm:col-span-2 px-2.5 py-2 border rounded-lg" />
                      <button type="button" onClick={addMedicine} className="sm:col-span-2 px-3 py-2 rounded-lg bg-emerald-700 text-white font-bold flex items-center justify-center gap-1 cursor-pointer">
                        <Plus className="w-3.5 h-3.5" /> Add IVF
                      </button>
                    </div>
                  )}

                  {rxRoute === 'Neb' && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex rounded-lg border p-0.5 bg-slate-100">
                          {(['Single', 'Combined'] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setNebMode(m)}
                              className={`px-3 py-1 rounded-md font-bold cursor-pointer ${nebMode === m ? 'bg-white shadow-xs text-emerald-800' : 'text-slate-600'}`}
                            >
                              {m === 'Combined' ? 'Combined (Mix 2–4 Agents)' : 'Single Agent'}
                            </button>
                          ))}
                        </div>
                        {nebMode === 'Combined' && nebAgents.length < 4 && (
                          <button
                            type="button"
                            onClick={() => setNebAgents((p) => [...p, { drugName: '', dose: '', diluent: 'Mix together' }])}
                            className="px-2.5 py-1 rounded-lg border border-emerald-300 text-emerald-800 font-bold cursor-pointer"
                          >
                            + Add Neb Agent ({nebAgents.length}/4)
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {(nebMode === 'Single' ? nebAgents.slice(0, 1) : nebAgents).map((ag, idx) => (
                          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              value={ag.drugName}
                              onChange={(e) => setNebAgents((p) => p.map((x, i) => (i === idx ? { ...x, drugName: e.target.value } : x)))}
                              placeholder={`Agent ${idx + 1} (e.g. Salbutamol)`}
                              className="sm:col-span-5 px-2.5 py-1.5 border rounded-lg"
                            />
                            <input
                              value={ag.dose}
                              onChange={(e) => setNebAgents((p) => p.map((x, i) => (i === idx ? { ...x, dose: e.target.value } : x)))}
                              placeholder="Dose (e.g. 2.5 mg)"
                              className="sm:col-span-3 px-2.5 py-1.5 border rounded-lg"
                            />
                            <input
                              value={ag.diluent || ''}
                              onChange={(e) => setNebAgents((p) => p.map((x, i) => (i === idx ? { ...x, diluent: e.target.value } : x)))}
                              placeholder="Diluent (NS 2 ml)"
                              className="sm:col-span-3 px-2.5 py-1.5 border rounded-lg"
                            />
                            {nebMode === 'Combined' && nebAgents.length > 2 && (
                              <button type="button" onClick={() => setNebAgents((p) => p.filter((_, i) => i !== idx))} className="sm:col-span-1 text-rose-600 font-bold cursor-pointer">×</button>
                            )}
                          </div>
                        ))}
                      </div>
                      <button type="button" onClick={addMedicine} className="px-3 py-2 rounded-lg bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer">
                        <Plus className="w-3.5 h-3.5" /> Add {nebMode} Nebulization
                      </button>
                    </div>
                  )}

                  {(rxRoute === 'Inj' || rxRoute === 'Suppository') && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        value={customDrugName}
                        onChange={(e) => setCustomDrugName(e.target.value)}
                        placeholder={rxRoute === 'Inj' ? 'Injection name (e.g. Inj Biotin / Ondansetron)' : 'Suppository name'}
                        className="sm:col-span-3 px-2.5 py-2 border rounded-lg"
                      />
                      <input value={customStrength} onChange={(e) => setCustomStrength(e.target.value)} placeholder="Dose" className="sm:col-span-2 px-2.5 py-2 border rounded-lg" />
                      {rxRoute === 'Inj' && (
                        <>
                          <select value={injRoute} onChange={(e) => setInjRoute(e.target.value as 'IM' | 'IV' | 'SC' | 'ID')} className="sm:col-span-2 px-2 py-2 border rounded-lg bg-white">
                            {(['IV', 'IM', 'SC', 'ID'] as const).map((r) => <option key={r} value={r}>{r}</option>)}
                          </select>
                          <select value={adminMode} onChange={(e) => setAdminMode(e.target.value as 'Direct' | 'Mixed' | 'Diluted')} className="sm:col-span-3 px-2 py-2 border rounded-lg bg-white">
                            <option value="Direct">Direct Bolus</option>
                            <option value="Mixed">Mixed in Fluid</option>
                            <option value="Diluted">Diluted in 100 ml NS</option>
                          </select>
                        </>
                      )}
                      {rxRoute === 'Inj' && adminMode !== 'Direct' && (
                        <input value={adminFluid} onChange={(e) => setAdminFluid(e.target.value)} placeholder="Carrier fluid..." className="sm:col-span-4 px-2.5 py-2 border rounded-lg" />
                      )}
                      <button type="button" onClick={addMedicine} className="sm:col-span-2 px-3 py-2 rounded-lg bg-emerald-700 text-white font-bold flex items-center justify-center gap-1 cursor-pointer">
                        <Plus className="w-3.5 h-3.5" /> Add {rxRoute}
                      </button>
                    </div>
                  )}

                  {/* Active Rx List */}
                  {rxList.length > 0 && (
                    <div className="divide-y border rounded-xl">
                      {rxList.map((r) => {
                        const isNurs = r.route && NURSING_ROUTES.has(r.route);
                        return (
                          <div key={r.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className={`mr-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${isNurs ? 'bg-emerald-100 text-emerald-800' : 'bg-purple-100 text-purple-800'}`}>
                                {r.route || 'Oral'}
                              </span>
                              <strong>{r.medicineName} {r.strength}</strong> • {r.dosagePattern} × {r.durationDays}d
                              {r.route === 'IVF' && <span className="ml-1 text-slate-500">({r.ivfFluid} {r.ivfVolumeMl}ml @ {r.flowRateMlHr} ml/hr)</span>}
                              {r.route === 'Neb' && r.nebMode === 'Combined' && (
                                <span className="ml-1 text-slate-500">[{r.nebAgents?.map((a) => `${a.drugName} ${a.dose}`).join(' + ')}]</span>
                              )}
                              {r.route === 'Inj' && <span className="ml-1 text-slate-500">({r.injRoute} • {r.adminMode}{r.adminFluid ? ` in ${r.adminFluid}` : ''})</span>}
                              <span className="ml-2 text-[10px] font-semibold text-slate-500">
                                {isNurs ? '→ Nursing Med Admin' : '→ Pharmacy'}
                              </span>
                            </div>
                            <button type="button" onClick={() => setRxList((p) => p.filter((x) => x.id !== r.id))} className="text-rose-500 cursor-pointer">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Section: Lab + Nursing Procedure + Observation + Live Advice */}
              {(emrMode === 'fast' || detailedTab === 'orders' || detailedTab === 'advice') && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {(emrMode === 'fast' || detailedTab === 'orders') && (
                    <>
                      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                        <div className="font-bold text-sm flex items-center gap-2"><FlaskConical className="w-4 h-4 text-sky-600" /> Order Laboratory Tests</div>
                        <div className="max-h-44 overflow-y-auto space-y-1">
                          {db.services.filter((s) => s.billingDept === 'laboratory').map((srv) => (
                            <label key={srv.id} className="flex items-center justify-between p-1.5 rounded hover:bg-slate-50 cursor-pointer">
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={labIds.includes(srv.id)}
                                  onChange={(e) => setLabIds((p) => (e.target.checked ? [...p, srv.id] : p.filter((x) => x !== srv.id)))}
                                />
                                {srv.name}
                              </span>
                              <span className="font-semibold text-slate-500">₹{srv.defaultRate}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                        <div className="font-bold text-sm flex items-center gap-2"><ClipboardCheck className="w-4 h-4 text-emerald-600" /> Nursing Procedures &amp; Observation</div>
                        <div className="space-y-1 max-h-36 overflow-y-auto">
                          {db.services.filter((s) => s.billingDept === 'procedure').map((srv) => (
                            <label key={srv.id} className="flex items-center justify-between p-1.5 rounded hover:bg-slate-50 cursor-pointer">
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={procIds.includes(srv.id)}
                                  onChange={(e) => setProcIds((p) => (e.target.checked ? [...p, srv.id] : p.filter((x) => x !== srv.id)))}
                                />
                                {srv.name}
                              </span>
                              <span className="font-semibold text-slate-500">₹{srv.defaultRate}</span>
                            </label>
                          ))}
                        </div>
                        <label className="flex items-center gap-2 font-semibold text-purple-800 pt-1 border-t cursor-pointer">
                          <input type="checkbox" checked={obsRequested} onChange={(e) => setObsRequested(e.target.checked)} />
                          Refer to Nursing Observation (30 min)
                        </label>
                        {obsRequested && (
                          <div className="space-y-1.5">
                            <select value={obsReason} onChange={(e) => setObsReason(e.target.value)} className="w-full px-2.5 py-1.5 border rounded-lg bg-white">
                              {(db.reasonsMaster.observation_reason || []).map((r) => <option key={r} value={r}>{r}</option>)}
                            </select>
                            <input value={obsInstruction} onChange={(e) => setObsInstruction(e.target.value)} className="w-full px-2.5 py-1.5 border rounded-lg" placeholder="Observation instruction..." />
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Treatment Advice Live Sync & Follow-up */}
                  {(emrMode === 'fast' || detailedTab === 'advice') && (
                    <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-sm flex items-center gap-2 text-slate-900">
                          <MessageSquarePlus className="w-4 h-4 text-[#8B6442]" /> Treatment &amp; Advice → Nursing Station ({visitNursingAdvice.length} sent)
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-600">Follow-up:</span>
                          <input type="date" min={TODAY_ISO} value={followupDate} onChange={(e) => setFollowupDate(e.target.value)} className="px-2.5 py-1 border rounded-lg" />
                          {[3, 5, 7, 15, 30].map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => {
                                const dt = new Date();
                                dt.setDate(dt.getDate() + d);
                                setFollowupDate(dt.toISOString().slice(0, 10));
                              }}
                              className="px-2 py-1 rounded-full border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold cursor-pointer"
                            >
                              {d} days
                            </button>
                          ))}
                          <input
                            value={followUpNote}
                            onChange={(e) => setFollowUpNote(e.target.value)}
                            placeholder="Follow-up note (e.g. Review with CBC report)"
                            className="px-2.5 py-1 border rounded-lg text-xs min-w-[200px]"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          'Ice cooling compress only (avoid Lidocaine)',
                          'Monitor BP & Pulse 15 mins post-infusion',
                          'Apply post-laser Aloe gel + SPF 50+ before discharge',
                          'Keep scalp dry for 12 hrs post-PRP',
                          ...QUICK_ADVICE_PILLS,
                        ].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setAdviceDraft((prev) => (prev ? `${prev}\n• ${preset}` : `• ${preset}`))}
                            className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900 cursor-pointer"
                          >
                            + {preset}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setAdviceDraft((prev) =>
                              prev
                                .split('\n')
                                .map((l) => l.trim())
                                .filter(Boolean)
                                .map((l) => (l.startsWith('•') ? l : `• ${l}`))
                                .join('\n'),
                            )
                          }
                          className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          • Format as bullets
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={adviceDraft}
                          onChange={(e) => setAdviceDraft(e.target.value)}
                          placeholder="Type live treatment/nursing instruction to push immediately to Nursing Advice Inbox..."
                          className="flex-1 min-w-52 px-3 py-2 border rounded-lg"
                        />
                        <select value={advicePriority} onChange={(e) => setAdvicePriority(e.target.value as 'Routine' | 'Important' | 'Stat')} className="px-2.5 py-2 border rounded-lg bg-white">
                          <option value="Routine">Routine</option>
                          <option value="Important">Important</option>
                          <option value="Stat">STAT</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleSendAdviceLive}
                          className="px-3.5 py-2 rounded-lg bg-[#8B6442] text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> Send to Nursing
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Allergy Conflict Guard */}
              {allergyConflicts.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600" /> Allergy Conflict Detected Before Signing:
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {allergyConflicts.map((c) => <li key={c}>{c}</li>)}
                  </ul>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                      <input type="checkbox" checked={allergyOverrideConfirmed} onChange={(e) => setAllergyOverrideConfirmed(e.target.checked)} />
                      Override clinically &amp; confirm safe alternative
                    </label>
                    <input
                      value={allergyOverrideReason}
                      onChange={(e) => setAllergyOverrideReason(e.target.value)}
                      placeholder="Override justification..."
                      className="flex-1 min-w-44 px-2.5 py-1 border border-rose-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              )}

              {/* Preview & Sign Footer */}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(true)}
                  className="px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-bold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <Eye className="w-4 h-4" /> Encounter Preview
                </button>
                <button
                  type="button"
                  disabled={allergyConflicts.length > 0 && !allergyOverrideConfirmed}
                  onClick={handleSign}
                  className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 disabled:opacity-50 hover:opacity-95 text-white font-bold text-sm flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <Send className="w-4 h-4" /> Sign &amp; Dispatch Orders
                </button>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-9 bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              All active consultations in your queue are complete! Register a new patient or check Token &amp; Queue.
            </div>
          )}
        </div>
      </div>

      {/* Encounter Preview Modal */}
      {showPreviewModal && visit && patient && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Consultation Summary Preview — {patient.fullName}</h3>
                <p className="text-slate-500">{token?.tokenNumber || visit.opCode} • {currentUser?.fullName}</p>
              </div>
              <button type="button" onClick={() => setShowPreviewModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl">
              <div><strong>Chief Complaints:</strong> {complaints || '—'}</div>
              <div><strong>Diagnosis:</strong> {icd10} — {diagnosis}</div>
              {hpi && <div><strong>HPI:</strong> {hpi}</div>}
              {examFindings && <div><strong>Examination:</strong> {examFindings}</div>}
            </div>
            <div>
              <strong className="block mb-1">Orders Routing Breakdown:</strong>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                <li>Pharmacy Queue: <strong>{pharmacyRxCount}</strong> oral/topical/inhaler item(s)</li>
                <li>Nursing Med Admin Queue: <strong>{nursingRxCount}</strong> IVF/Neb/Inj/Supp order(s) (billed after administration)</li>
                <li>Laboratory Orders: <strong>{labIds.length}</strong> test(s)</li>
                <li>Nursing Procedures: <strong>{procIds.length}</strong> procedure(s) {obsRequested ? '+ Observation Bay Referral' : ''}</li>
              </ul>
            </div>
            <div className="flex justify-end gap-2 border-t pt-3">
              <button type="button" onClick={() => setShowPreviewModal(false)} className="px-4 py-2 rounded-xl border font-bold cursor-pointer">
                Back to Edit
              </button>
              <button
                type="button"
                disabled={allergyConflicts.length > 0 && !allergyOverrideConfirmed}
                onClick={handleSign}
                className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                Confirm &amp; Sign Consultation
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
