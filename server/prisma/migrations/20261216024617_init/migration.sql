-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('super_admin', 'branch_manager', 'receptionist', 'nurse', 'doctor', 'lab_tech', 'pharmacist', 'cashier', 'coordinator');

-- CreateEnum
CREATE TYPE "PatientAccessMode" AS ENUM ('own_doctor_only', 'branch_care_team');

-- CreateEnum
CREATE TYPE "SexType" AS ENUM ('Male', 'Female', 'Other');

-- CreateEnum
CREATE TYPE "AgeUnit" AS ENUM ('Years', 'Months', 'Days');

-- CreateEnum
CREATE TYPE "VisitType" AS ENUM ('New Visit', 'Revisit', 'Renewal', 'Outpatient');

-- CreateEnum
CREATE TYPE "AppointmentVisitType" AS ENUM ('New Visit', 'Revisit', 'Renewal', 'Outpatient', 'Follow-up', 'Procedure');

-- CreateEnum
CREATE TYPE "OutpatientPurpose" AS ENUM ('Laboratory', 'Pharmacy', 'Procedure / Dressing');

-- CreateEnum
CREATE TYPE "VisitSource" AS ENUM ('Walk-in', 'Appointment', 'Phone Booking', 'WhatsApp Booking', 'Emergency', 'Doctor Referral', 'Health Camp');

-- CreateEnum
CREATE TYPE "TriageLevel" AS ENUM ('routine', 'urgent', 'emergency', 'vip');

-- CreateEnum
CREATE TYPE "QueueLocation" AS ENUM ('reception', 'nurse_station', 'doctor_room', 'laboratory', 'procedure', 'observation', 'pharmacy', 'billing', 'completed');

-- CreateEnum
CREATE TYPE "QueueStatus" AS ENUM ('waiting', 'called', 'in_progress', 'on_hold', 'completed', 'cancelled', 'no_show');

-- CreateEnum
CREATE TYPE "BillingDept" AS ENUM ('registration', 'doctor', 'laboratory', 'procedure', 'nursing', 'pharmacy');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('cash', 'upi', 'card', 'credit_due');

-- CreateEnum
CREATE TYPE "FollowUpSource" AS ENUM ('doctor', 'pharmacy', 'laboratory', 'nursing', 'procedure', 'appointment', 'feedback');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('booked', 'checked_in', 'completed', 'cancelled', 'no_show');

-- CreateEnum
CREATE TYPE "SlotSession" AS ENUM ('morning', 'evening');

-- CreateEnum
CREATE TYPE "SlotBlockType" AS ENUM ('Blocked', 'Leave / Unavailable');

-- CreateEnum
CREATE TYPE "DutyStatus" AS ENUM ('Available', 'Break');

-- CreateEnum
CREATE TYPE "VisitStatus" AS ENUM ('draft', 'active', 'in_checkout', 'completed', 'cancelled', 'no_show');

-- CreateEnum
CREATE TYPE "BloodSugarType" AS ENUM ('RBS', 'FBS', 'PPBS', 'GRBS');

-- CreateEnum
CREATE TYPE "FallRisk" AS ENUM ('Low', 'Moderate', 'High');

-- CreateEnum
CREATE TYPE "VitalsStatus" AS ENUM ('pending', 'in_progress', 'completed');

-- CreateEnum
CREATE TYPE "MedicationRoute" AS ENUM ('Oral', 'Topical', 'Inhaler', 'IVF', 'Neb', 'Inj', 'Suppository');

-- CreateEnum
CREATE TYPE "ConsultationStatus" AS ENUM ('pending', 'in_progress', 'completed');

-- CreateEnum
CREATE TYPE "NursingMedRoute" AS ENUM ('IVF', 'Neb', 'Inj', 'Suppository');

-- CreateEnum
CREATE TYPE "NursingMedStatus" AS ENUM ('pending', 'administered', 'pushed_to_billing');

-- CreateEnum
CREATE TYPE "NursingAdviceSource" AS ENUM ('EMR Advice', 'Vitals Alert', 'Post-Procedure', 'Consultation');

-- CreateEnum
CREATE TYPE "AdvicePriority" AS ENUM ('Routine', 'Important', 'Stat');

-- CreateEnum
CREATE TYPE "LabOrderStatus" AS ENUM ('pending', 'sample_collected', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "PharmacyOrderStatus" AS ENUM ('pending', 'dispensed', 'cancelled');

-- CreateEnum
CREATE TYPE "ProcedureOrderSource" AS ENUM ('doctor_emr', 'nurse_initiated');

-- CreateEnum
CREATE TYPE "ConsentType" AS ENUM ('type_1', 'type_2');

-- CreateEnum
CREATE TYPE "ProcedureStatus" AS ENUM ('pending', 'in_progress', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "ObservationSource" AS ENUM ('Doctor Referral', 'Nursing Initiated', 'Post Procedure', 'Emergency / Other');

-- CreateEnum
CREATE TYPE "DoctorReviewStatus" AS ENUM ('Not Required', 'Pending Doctor Review', 'Reviewed & Cleared by Doctor');

-- CreateEnum
CREATE TYPE "ObservationStatus" AS ENUM ('waiting', 'in_observation', 'completed');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('pending', 'partial', 'paid', 'refunded');

-- CreateEnum
CREATE TYPE "FollowUpPriority" AS ENUM ('Low', 'Medium', 'High');

-- CreateEnum
CREATE TYPE "FollowUpStatus" AS ENUM ('Pending', 'Scheduled', 'Sent', 'Completed', 'No Answer');

-- CreateEnum
CREATE TYPE "CommunicationChannel" AS ENUM ('whatsapp', 'sms', 'call');

-- CreateEnum
CREATE TYPE "TemplateChannel" AS ENUM ('whatsapp', 'sms');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('Delivered', 'Sent');

-- CreateEnum
CREATE TYPE "PatientMedicineSource" AS ENUM ('patient_reported', 'clinic_rx', 'external_rx');

-- CreateEnum
CREATE TYPE "PatientNoteCategory" AS ENUM ('Clinical Alert', 'Nursing Note', 'Front Desk', 'Billing / Credit');

-- CreateEnum
CREATE TYPE "RegistrationDraftKind" AS ENUM ('live', 'saved');

-- CreateTable
CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "patientAccessMode" "PatientAccessMode" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "revisitWindowDays" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffUser" (
    "id" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "StaffRole" NOT NULL,
    "phone" TEXT NOT NULL,
    "defaultBranchId" TEXT NOT NULL,
    "allBranchesAccess" BOOLEAN NOT NULL DEFAULT false,
    "isSupervisor" BOOLEAN NOT NULL DEFAULT false,
    "departmentId" TEXT,
    "qualification" TEXT,
    "slotDurationMin" INTEGER,
    "consultFeeNew" DECIMAL(10,2),
    "consultFeeRevisit" DECIMAL(10,2),
    "consultFeeRenewal" DECIMAL(10,2),
    "passwordHash" TEXT NOT NULL,
    "lockPinHash" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorDutyStatus" (
    "doctorId" TEXT NOT NULL,
    "status" "DutyStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DoctorDutyStatus_pkey" PRIMARY KEY ("doctorId")
);

-- CreateTable
CREATE TABLE "DeptAssignment" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "stationName" TEXT NOT NULL,
    "staffName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeptAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceMaster" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "billingDept" "BillingDept" NOT NULL,
    "procedureType" TEXT,
    "defaultRate" DECIMAL(10,2) NOT NULL,
    "consentRequired" "ConsentType" NOT NULL,
    "defaultDurationMin" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsumableMaster" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "defaultRate" DECIMAL(10,2) NOT NULL,
    "requiresBatchExpiry" BOOLEAN NOT NULL,
    "batchNo" TEXT NOT NULL,
    "expiryDate" DATE NOT NULL,
    "qtyOnHand" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsumableMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicineMaster" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "form" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "defaultStrength" TEXT NOT NULL,
    "defaultFrequency" TEXT NOT NULL,
    "isChronicRefillable" BOOLEAN NOT NULL,
    "requiresObservation" BOOLEAN NOT NULL,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MedicineMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MedicineBatch" (
    "id" TEXT NOT NULL,
    "medicineId" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "expiryDate" DATE NOT NULL,
    "qtyAvailable" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MedicineBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AllergyMaster" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AllergyMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComorbidityMaster" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComorbidityMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReasonOption" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReasonOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageTemplate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source" "FollowUpSource" NOT NULL,
    "channel" "TemplateChannel" NOT NULL,
    "bodyTemplate" TEXT NOT NULL,
    "containsPhi" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "pid" TEXT NOT NULL,
    "latestOpCode" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "alternatePhone" TEXT,
    "place" TEXT NOT NULL,
    "dob" DATE NOT NULL,
    "dobIsEstimated" BOOLEAN NOT NULL DEFAULT false,
    "ageValue" INTEGER NOT NULL,
    "ageUnit" "AgeUnit" NOT NULL,
    "sex" "SexType" NOT NULL,
    "bloodGroup" TEXT,
    "idProofType" TEXT,
    "idProofNo" TEXT,
    "address" TEXT,
    "pinCode" TEXT,
    "guardianName" TEXT,
    "guardianRelationship" TEXT,
    "guardianMobile" TEXT,
    "noKnownAllergies" BOOLEAN NOT NULL DEFAULT false,
    "noKnownComorbidities" BOOLEAN NOT NULL DEFAULT false,
    "noCurrentMedicines" BOOLEAN NOT NULL DEFAULT false,
    "clinicalInfoVerified" BOOLEAN NOT NULL DEFAULT false,
    "whatsappOptIn" BOOLEAN NOT NULL DEFAULT true,
    "homeBranchId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdBy" TEXT NOT NULL,
    "assignedReceptionistId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "deletionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientAllergy" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientAllergy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientComorbidity" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientComorbidity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientMedicine" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "medicineLabel" TEXT NOT NULL,
    "strength" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "sourceKind" "PatientMedicineSource" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientMedicine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientDocument" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "docType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL,
    "uploadedById" TEXT,
    "uploadedBy" TEXT NOT NULL,
    "notes" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "dataUrl" TEXT,
    "storageKey" TEXT,
    "sizeBytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PatientNote" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "category" "PatientNoteCategory" NOT NULL,
    "text" TEXT NOT NULL,
    "createdById" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL,
    "aptCode" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "slotDate" DATE NOT NULL,
    "session" "SlotSession" NOT NULL,
    "slotTime" TEXT NOT NULL,
    "visitType" "AppointmentVisitType" NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'booked',
    "notes" TEXT,
    "bookedById" TEXT,
    "bookedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DoctorSlotBlock" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "blockDate" DATE NOT NULL,
    "slotTime" TEXT NOT NULL,
    "blockType" "SlotBlockType" NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DoctorSlotBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Visit" (
    "id" TEXT NOT NULL,
    "opCode" TEXT NOT NULL,
    "visitCode" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "departmentId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "visitType" "VisitType" NOT NULL,
    "outpatientPurpose" "OutpatientPurpose",
    "source" "VisitSource" NOT NULL,
    "reasonForVisit" TEXT NOT NULL,
    "status" "VisitStatus" NOT NULL DEFAULT 'active',
    "triage" "TriageLevel" NOT NULL DEFAULT 'routine',
    "registeredById" TEXT,
    "registeredBy" TEXT NOT NULL,
    "registeredByCode" TEXT NOT NULL,
    "assignedNurseId" TEXT,
    "registeredAt" TIMESTAMP(3) NOT NULL,
    "lastModifiedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Visit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QueueToken" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "queueDate" DATE NOT NULL,
    "tokenNumber" TEXT NOT NULL,
    "currentLocation" "QueueLocation" NOT NULL,
    "status" "QueueStatus" NOT NULL DEFAULT 'waiting',
    "priorityRank" INTEGER NOT NULL DEFAULT 100,
    "holdReason" TEXT,
    "cancelReason" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QueueToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TokenStageEvent" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "location" "QueueLocation" NOT NULL,
    "enteredAt" TIMESTAMP(3) NOT NULL,
    "exitedAt" TIMESTAMP(3),
    "handledBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TokenStageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TokenNote" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TokenNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VitalsRecord" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "bpSystolic" INTEGER,
    "bpDiastolic" INTEGER,
    "pulseBpm" INTEGER,
    "tempC" DECIMAL(5,2),
    "spo2Pct" INTEGER,
    "spo2OnOxygen" BOOLEAN NOT NULL DEFAULT false,
    "respRate" INTEGER,
    "weightKg" DECIMAL(6,2),
    "heightCm" DECIMAL(6,2),
    "bmi" DECIMAL(5,2),
    "bloodSugarType" "BloodSugarType",
    "bloodSugarMgdl" INTEGER,
    "painScore" INTEGER,
    "gcsEye" INTEGER,
    "gcsVerbal" INTEGER,
    "gcsMotor" INTEGER,
    "fallRisk" "FallRisk",
    "triage" "TriageLevel" NOT NULL DEFAULT 'routine',
    "remarks" TEXT,
    "status" "VitalsStatus" NOT NULL DEFAULT 'pending',
    "assignedNurseId" TEXT,
    "recordedById" TEXT,
    "recordedBy" TEXT,
    "recordedByCode" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "savedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VitalsRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consultation" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "emrMode" TEXT,
    "chiefComplaints" TEXT NOT NULL,
    "complaintList" JSONB,
    "hpi" TEXT,
    "pastHistory" TEXT,
    "examFindings" TEXT,
    "clinicalNotes" TEXT NOT NULL,
    "icd10Code" TEXT NOT NULL,
    "diagnosisText" TEXT NOT NULL,
    "secondaryDiagnoses" JSONB,
    "adviceLines" JSONB,
    "allergyOverrideReason" TEXT,
    "orderedLabServiceIds" JSONB NOT NULL DEFAULT '[]',
    "orderedProcedureServiceIds" JSONB NOT NULL DEFAULT '[]',
    "observationRequested" BOOLEAN NOT NULL DEFAULT false,
    "observationReason" TEXT,
    "observationInstruction" TEXT,
    "observationDurationMin" INTEGER,
    "followupDate" DATE,
    "status" "ConsultationStatus" NOT NULL DEFAULT 'pending',
    "signedAt" TIMESTAMP(3),
    "isSigned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Consultation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultationAddendum" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "authorId" TEXT,
    "authorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultationAddendum_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrescriptionLine" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT,
    "pharmacyOrderId" TEXT,
    "route" "MedicationRoute",
    "form" TEXT,
    "medicineName" TEXT NOT NULL,
    "strength" TEXT NOT NULL,
    "dosagePattern" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    "isChronicRefillable" BOOLEAN NOT NULL DEFAULT false,
    "instructions" TEXT,
    "ivfFluid" TEXT,
    "ivfVolumeMl" INTEGER,
    "flowRateMlHr" INTEGER,
    "ivfAddons" TEXT,
    "bottles" INTEGER,
    "nebMode" TEXT,
    "nebAgents" JSONB,
    "injRoute" TEXT,
    "adminMode" TEXT,
    "adminFluid" TEXT,
    "adminNote" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrescriptionLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PharmacyOrder" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "totalAmount" DECIMAL(10,2) NOT NULL,
    "status" "PharmacyOrderStatus" NOT NULL DEFAULT 'pending',
    "dispensedById" TEXT,
    "dispensedBy" TEXT,
    "orderedAt" TIMESTAMP(3) NOT NULL,
    "dispensedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PharmacyOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NursingMedAdminOrder" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "route" "NursingMedRoute" NOT NULL,
    "summary" TEXT NOT NULL,
    "prescriptionLineId" TEXT,
    "medDetails" JSONB NOT NULL,
    "status" "NursingMedStatus" NOT NULL DEFAULT 'pending',
    "assignedNurseId" TEXT,
    "administeredById" TEXT,
    "administeredBy" TEXT,
    "administeredAt" TIMESTAMP(3),
    "adminNotes" TEXT,
    "pushedToBilling" BOOLEAN NOT NULL DEFAULT false,
    "orderedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NursingMedAdminOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NursingMedConsumable" (
    "id" TEXT NOT NULL,
    "nursingMedOrderId" TEXT NOT NULL,
    "consumableId" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "rate" DECIMAL(10,2) NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NursingMedConsumable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NursingAdviceNote" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "doctorId" TEXT,
    "doctorName" TEXT NOT NULL,
    "source" "NursingAdviceSource" NOT NULL,
    "adviceText" TEXT NOT NULL,
    "priority" "AdvicePriority" NOT NULL DEFAULT 'Routine',
    "sentAt" TIMESTAMP(3) NOT NULL,
    "acknowledgedById" TEXT,
    "acknowledgedBy" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NursingAdviceNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LabOrder" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "testName" TEXT NOT NULL,
    "status" "LabOrderStatus" NOT NULL DEFAULT 'pending',
    "resultSummary" TEXT,
    "abnormalFlag" BOOLEAN,
    "completedById" TEXT,
    "completedBy" TEXT,
    "orderedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LabOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NursingProcedure" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderSource" "ProcedureOrderSource" NOT NULL,
    "orderedByDoctorId" TEXT,
    "nurseInitiatedReason" TEXT,
    "instruction" TEXT,
    "procedureType" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "serviceName" TEXT NOT NULL,
    "procedureRoom" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "clinicalDiagnosis" TEXT NOT NULL,
    "consentType" "ConsentType" NOT NULL,
    "consentAcknowledged" BOOLEAN NOT NULL DEFAULT false,
    "consentSignerName" TEXT,
    "preCondition" TEXT NOT NULL,
    "postCondition" TEXT NOT NULL,
    "remarks" TEXT NOT NULL,
    "procedureFee" DECIMAL(10,2) NOT NULL,
    "consumablesTotal" DECIMAL(10,2) NOT NULL,
    "nextReviewDate" DATE,
    "status" "ProcedureStatus" NOT NULL DEFAULT 'pending',
    "assignedNurseId" TEXT,
    "performedById" TEXT,
    "performedBy" TEXT,
    "performedByCode" TEXT,
    "orderedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NursingProcedure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcedureConsumable" (
    "id" TEXT NOT NULL,
    "procedureId" TEXT NOT NULL,
    "consumableId" TEXT NOT NULL,
    "itemName" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "rate" DECIMAL(10,2) NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcedureConsumable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NursingObservation" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "sourceAuth" "ObservationSource" NOT NULL,
    "referredByDoctorId" TEXT,
    "bayNo" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "clinicalDiagnosis" TEXT NOT NULL,
    "doctorInstruction" TEXT NOT NULL,
    "medicationOrProcedure" TEXT NOT NULL,
    "doseRouteFreq" TEXT NOT NULL,
    "consentType" "ConsentType" NOT NULL,
    "consentAcknowledged" BOOLEAN NOT NULL DEFAULT false,
    "expectedDurationMin" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3),
    "nextReviewAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "initialBp" TEXT NOT NULL,
    "initialPulse" INTEGER NOT NULL,
    "initialTempC" DECIMAL(5,2) NOT NULL,
    "initialSpo2" INTEGER NOT NULL,
    "initialRespRate" INTEGER NOT NULL,
    "initialPainScore" INTEGER NOT NULL,
    "adverseReaction" BOOLEAN NOT NULL DEFAULT false,
    "adverseDetails" TEXT,
    "finalCondition" TEXT NOT NULL,
    "complications" TEXT NOT NULL,
    "doctorReviewStatus" "DoctorReviewStatus" NOT NULL DEFAULT 'Not Required',
    "disposition" TEXT,
    "observationFee" DECIMAL(10,2) NOT NULL,
    "status" "ObservationStatus" NOT NULL DEFAULT 'waiting',
    "assignedNurseId" TEXT,
    "recordedById" TEXT,
    "recordedBy" TEXT,
    "recordedByCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NursingObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObservationVitalsEntry" (
    "id" TEXT NOT NULL,
    "observationId" TEXT NOT NULL,
    "time" TIMESTAMP(3) NOT NULL,
    "bp" TEXT NOT NULL,
    "pulse" INTEGER NOT NULL,
    "spo2" INTEGER NOT NULL,
    "tempC" DECIMAL(5,2) NOT NULL,
    "respRate" INTEGER,
    "painScore" INTEGER,
    "remarks" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ObservationVitalsEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "visitId" TEXT,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "overallDiscount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceItem" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "billingDept" "BillingDept" NOT NULL,
    "description" TEXT NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "discount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "isCancelled" BOOLEAN NOT NULL DEFAULT false,
    "cancelReason" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InvoiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "referenceNo" TEXT,
    "approvedBy" TEXT,
    "approvedById" TEXT,
    "collectedBy" TEXT NOT NULL,
    "collectedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Refund" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "referenceNo" TEXT,
    "reason" TEXT,
    "approvedBy" TEXT,
    "approvedById" TEXT,
    "processedBy" TEXT NOT NULL,
    "processedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashHandover" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "staffId" TEXT,
    "staffName" TEXT NOT NULL,
    "openingFloat" DECIMAL(10,2),
    "expectedDrawer" DECIMAL(10,2) NOT NULL,
    "countedPhysical" DECIMAL(10,2) NOT NULL,
    "variance" DECIMAL(10,2) NOT NULL,
    "handoverTo" TEXT NOT NULL,
    "notes" TEXT,
    "denominations" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashHandover_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FollowUpTask" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "visitId" TEXT,
    "source" "FollowUpSource" NOT NULL,
    "reasonDetails" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "priority" "FollowUpPriority" NOT NULL,
    "assignedTo" TEXT NOT NULL,
    "assignedToStaffId" TEXT,
    "status" "FollowUpStatus" NOT NULL DEFAULT 'Pending',
    "outcome" TEXT,
    "lastContact" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FollowUpTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageLog" (
    "id" TEXT NOT NULL,
    "taskId" TEXT,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "channel" "CommunicationChannel" NOT NULL,
    "templateName" TEXT NOT NULL,
    "messageBody" TEXT NOT NULL,
    "status" "MessageStatus" NOT NULL,
    "sentById" TEXT,
    "sentBy" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackItem" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "doctorName" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedbackItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorRole" "StaffRole" NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "branchId" TEXT,
    "summary" TEXT NOT NULL,
    "metadata" JSONB,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "activeBranchId" TEXT NOT NULL,
    "rememberMe" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPreference" (
    "staffId" TEXT NOT NULL,
    "queuePrefs" JSONB,
    "nursingPrefs" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("staffId")
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "ClinicSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "clinicName" TEXT NOT NULL,
    "tagline" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "gstin" TEXT NOT NULL,
    "planName" TEXT NOT NULL,
    "morningSession" TEXT NOT NULL,
    "eveningSession" TEXT NOT NULL,
    "holidaysNote" TEXT NOT NULL,
    "walkinReservedPerSession" INTEGER NOT NULL,
    "enforceOneApptPerDay" BOOLEAN NOT NULL,
    "discountAuthThresholdPct" INTEGER NOT NULL,
    "requireGuardianUnder18" BOOLEAN NOT NULL,
    "enforceDuplicatePhoneCheck" BOOLEAN NOT NULL,
    "skipVitalsForOutpatient" BOOLEAN NOT NULL,
    "pidPrefix" TEXT NOT NULL,
    "opCodePrefix" TEXT NOT NULL,
    "invoicePrefix" TEXT NOT NULL,
    "receiptFooter" TEXT NOT NULL,
    "rxFooter" TEXT NOT NULL,
    "autoLockMinutes" INTEGER NOT NULL,
    "enabledModules" JSONB NOT NULL,
    "commChannels" JSONB NOT NULL,
    "privacyPhiMasking" BOOLEAN NOT NULL,
    "webhooksUrl" TEXT,
    "apiKeyHint" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegistrationDraft" (
    "id" TEXT NOT NULL,
    "staffId" TEXT,
    "branchId" TEXT NOT NULL,
    "kind" "RegistrationDraftKind" NOT NULL DEFAULT 'live',
    "label" TEXT,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegistrationDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Branch_code_key" ON "Branch"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Department_code_key" ON "Department"("code");

-- CreateIndex
CREATE INDEX "Department_branchId_idx" ON "Department"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffUser_employeeCode_key" ON "StaffUser"("employeeCode");

-- CreateIndex
CREATE INDEX "StaffUser_defaultBranchId_idx" ON "StaffUser"("defaultBranchId");

-- CreateIndex
CREATE INDEX "StaffUser_role_idx" ON "StaffUser"("role");

-- CreateIndex
CREATE UNIQUE INDEX "DeptAssignment_branchId_stationName_key" ON "DeptAssignment"("branchId", "stationName");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceMaster_code_key" ON "ServiceMaster"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumableMaster_sku_key" ON "ConsumableMaster"("sku");

-- CreateIndex
CREATE INDEX "MedicineBatch_expiryDate_idx" ON "MedicineBatch"("expiryDate");

-- CreateIndex
CREATE UNIQUE INDEX "MedicineBatch_medicineId_batchNo_key" ON "MedicineBatch"("medicineId", "batchNo");

-- CreateIndex
CREATE UNIQUE INDEX "AllergyMaster_name_key" ON "AllergyMaster"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ComorbidityMaster_name_key" ON "ComorbidityMaster"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ReasonOption_category_value_key" ON "ReasonOption"("category", "value");

-- CreateIndex
CREATE UNIQUE INDEX "MessageTemplate_code_key" ON "MessageTemplate"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Patient_pid_key" ON "Patient"("pid");

-- CreateIndex
CREATE INDEX "Patient_mobile_idx" ON "Patient"("mobile");

-- CreateIndex
CREATE INDEX "Patient_homeBranchId_idx" ON "Patient"("homeBranchId");

-- CreateIndex
CREATE INDEX "Patient_deletedAt_idx" ON "Patient"("deletedAt");

-- CreateIndex
CREATE INDEX "Patient_fullName_idx" ON "Patient"("fullName");

-- CreateIndex
CREATE UNIQUE INDEX "PatientAllergy_patientId_name_key" ON "PatientAllergy"("patientId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PatientComorbidity_patientId_name_key" ON "PatientComorbidity"("patientId", "name");

-- CreateIndex
CREATE INDEX "PatientMedicine_patientId_idx" ON "PatientMedicine"("patientId");

-- CreateIndex
CREATE INDEX "PatientDocument_patientId_idx" ON "PatientDocument"("patientId");

-- CreateIndex
CREATE INDEX "PatientNote_patientId_idx" ON "PatientNote"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_aptCode_key" ON "Appointment"("aptCode");

-- CreateIndex
CREATE INDEX "Appointment_branchId_doctorId_slotDate_idx" ON "Appointment"("branchId", "doctorId", "slotDate");

-- CreateIndex
CREATE INDEX "Appointment_patientId_idx" ON "Appointment"("patientId");

-- CreateIndex
CREATE INDEX "Appointment_status_idx" ON "Appointment"("status");

-- CreateIndex
CREATE INDEX "DoctorSlotBlock_branchId_doctorId_blockDate_idx" ON "DoctorSlotBlock"("branchId", "doctorId", "blockDate");

-- CreateIndex
CREATE UNIQUE INDEX "Visit_opCode_key" ON "Visit"("opCode");

-- CreateIndex
CREATE UNIQUE INDEX "Visit_visitCode_key" ON "Visit"("visitCode");

-- CreateIndex
CREATE INDEX "Visit_branchId_status_idx" ON "Visit"("branchId", "status");

-- CreateIndex
CREATE INDEX "Visit_patientId_idx" ON "Visit"("patientId");

-- CreateIndex
CREATE INDEX "Visit_doctorId_idx" ON "Visit"("doctorId");

-- CreateIndex
CREATE INDEX "Visit_registeredAt_idx" ON "Visit"("registeredAt");

-- CreateIndex
CREATE UNIQUE INDEX "QueueToken_visitId_key" ON "QueueToken"("visitId");

-- CreateIndex
CREATE INDEX "QueueToken_branchId_queueDate_status_idx" ON "QueueToken"("branchId", "queueDate", "status");

-- CreateIndex
CREATE INDEX "QueueToken_branchId_queueDate_priorityRank_idx" ON "QueueToken"("branchId", "queueDate", "priorityRank");

-- CreateIndex
CREATE UNIQUE INDEX "QueueToken_branchId_queueDate_tokenNumber_key" ON "QueueToken"("branchId", "queueDate", "tokenNumber");

-- CreateIndex
CREATE INDEX "TokenStageEvent_tokenId_idx" ON "TokenStageEvent"("tokenId");

-- CreateIndex
CREATE INDEX "TokenNote_tokenId_idx" ON "TokenNote"("tokenId");

-- CreateIndex
CREATE UNIQUE INDEX "VitalsRecord_visitId_key" ON "VitalsRecord"("visitId");

-- CreateIndex
CREATE INDEX "VitalsRecord_branchId_status_idx" ON "VitalsRecord"("branchId", "status");

-- CreateIndex
CREATE INDEX "VitalsRecord_patientId_idx" ON "VitalsRecord"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "Consultation_visitId_key" ON "Consultation"("visitId");

-- CreateIndex
CREATE INDEX "Consultation_branchId_status_idx" ON "Consultation"("branchId", "status");

-- CreateIndex
CREATE INDEX "Consultation_patientId_idx" ON "Consultation"("patientId");

-- CreateIndex
CREATE INDEX "ConsultationAddendum_consultationId_idx" ON "ConsultationAddendum"("consultationId");

-- CreateIndex
CREATE INDEX "PrescriptionLine_consultationId_idx" ON "PrescriptionLine"("consultationId");

-- CreateIndex
CREATE INDEX "PrescriptionLine_pharmacyOrderId_idx" ON "PrescriptionLine"("pharmacyOrderId");

-- CreateIndex
CREATE INDEX "PharmacyOrder_branchId_status_idx" ON "PharmacyOrder"("branchId", "status");

-- CreateIndex
CREATE INDEX "PharmacyOrder_visitId_idx" ON "PharmacyOrder"("visitId");

-- CreateIndex
CREATE UNIQUE INDEX "NursingMedAdminOrder_prescriptionLineId_key" ON "NursingMedAdminOrder"("prescriptionLineId");

-- CreateIndex
CREATE INDEX "NursingMedAdminOrder_branchId_status_idx" ON "NursingMedAdminOrder"("branchId", "status");

-- CreateIndex
CREATE INDEX "NursingMedAdminOrder_visitId_idx" ON "NursingMedAdminOrder"("visitId");

-- CreateIndex
CREATE INDEX "NursingMedConsumable_nursingMedOrderId_idx" ON "NursingMedConsumable"("nursingMedOrderId");

-- CreateIndex
CREATE INDEX "NursingAdviceNote_branchId_idx" ON "NursingAdviceNote"("branchId");

-- CreateIndex
CREATE INDEX "NursingAdviceNote_visitId_idx" ON "NursingAdviceNote"("visitId");

-- CreateIndex
CREATE INDEX "LabOrder_branchId_status_idx" ON "LabOrder"("branchId", "status");

-- CreateIndex
CREATE INDEX "LabOrder_visitId_idx" ON "LabOrder"("visitId");

-- CreateIndex
CREATE INDEX "NursingProcedure_branchId_status_idx" ON "NursingProcedure"("branchId", "status");

-- CreateIndex
CREATE INDEX "NursingProcedure_visitId_idx" ON "NursingProcedure"("visitId");

-- CreateIndex
CREATE INDEX "ProcedureConsumable_procedureId_idx" ON "ProcedureConsumable"("procedureId");

-- CreateIndex
CREATE INDEX "NursingObservation_branchId_status_idx" ON "NursingObservation"("branchId", "status");

-- CreateIndex
CREATE INDEX "NursingObservation_visitId_idx" ON "NursingObservation"("visitId");

-- CreateIndex
CREATE INDEX "NursingObservation_branchId_bayNo_idx" ON "NursingObservation"("branchId", "bayNo");

-- CreateIndex
CREATE INDEX "ObservationVitalsEntry_observationId_idx" ON "ObservationVitalsEntry"("observationId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoiceNo_key" ON "Invoice"("invoiceNo");

-- CreateIndex
CREATE INDEX "Invoice_branchId_status_idx" ON "Invoice"("branchId", "status");

-- CreateIndex
CREATE INDEX "Invoice_visitId_idx" ON "Invoice"("visitId");

-- CreateIndex
CREATE INDEX "Invoice_patientId_idx" ON "Invoice"("patientId");

-- CreateIndex
CREATE INDEX "InvoiceItem_invoiceId_idx" ON "InvoiceItem"("invoiceId");

-- CreateIndex
CREATE INDEX "Payment_invoiceId_idx" ON "Payment"("invoiceId");

-- CreateIndex
CREATE INDEX "Payment_createdAt_idx" ON "Payment"("createdAt");

-- CreateIndex
CREATE INDEX "Refund_invoiceId_idx" ON "Refund"("invoiceId");

-- CreateIndex
CREATE INDEX "Refund_createdAt_idx" ON "Refund"("createdAt");

-- CreateIndex
CREATE INDEX "CashHandover_branchId_createdAt_idx" ON "CashHandover"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "FollowUpTask_branchId_status_dueDate_idx" ON "FollowUpTask"("branchId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "FollowUpTask_patientId_idx" ON "FollowUpTask"("patientId");

-- CreateIndex
CREATE INDEX "MessageLog_branchId_sentAt_idx" ON "MessageLog"("branchId", "sentAt");

-- CreateIndex
CREATE INDEX "MessageLog_patientId_idx" ON "MessageLog"("patientId");

-- CreateIndex
CREATE INDEX "FeedbackItem_branchId_idx" ON "FeedbackItem"("branchId");

-- CreateIndex
CREATE INDEX "FeedbackItem_visitId_idx" ON "FeedbackItem"("visitId");

-- CreateIndex
CREATE INDEX "AuditLog_branchId_timestamp_idx" ON "AuditLog"("branchId", "timestamp");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_timestamp_idx" ON "AuditLog"("timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_staffId_idx" ON "Session"("staffId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "RegistrationDraft_staffId_branchId_kind_idx" ON "RegistrationDraft"("staffId", "branchId", "kind");

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffUser" ADD CONSTRAINT "StaffUser_defaultBranchId_fkey" FOREIGN KEY ("defaultBranchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffUser" ADD CONSTRAINT "StaffUser_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorDutyStatus" ADD CONSTRAINT "DoctorDutyStatus_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeptAssignment" ADD CONSTRAINT "DeptAssignment_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MedicineBatch" ADD CONSTRAINT "MedicineBatch_medicineId_fkey" FOREIGN KEY ("medicineId") REFERENCES "MedicineMaster"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_homeBranchId_fkey" FOREIGN KEY ("homeBranchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_assignedReceptionistId_fkey" FOREIGN KEY ("assignedReceptionistId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientAllergy" ADD CONSTRAINT "PatientAllergy_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientComorbidity" ADD CONSTRAINT "PatientComorbidity_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientMedicine" ADD CONSTRAINT "PatientMedicine_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientDocument" ADD CONSTRAINT "PatientDocument_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientDocument" ADD CONSTRAINT "PatientDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientNote" ADD CONSTRAINT "PatientNote_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PatientNote" ADD CONSTRAINT "PatientNote_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_bookedById_fkey" FOREIGN KEY ("bookedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorSlotBlock" ADD CONSTRAINT "DoctorSlotBlock_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorSlotBlock" ADD CONSTRAINT "DoctorSlotBlock_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_registeredById_fkey" FOREIGN KEY ("registeredById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Visit" ADD CONSTRAINT "Visit_assignedNurseId_fkey" FOREIGN KEY ("assignedNurseId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueToken" ADD CONSTRAINT "QueueToken_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QueueToken" ADD CONSTRAINT "QueueToken_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenStageEvent" ADD CONSTRAINT "TokenStageEvent_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "QueueToken"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenNote" ADD CONSTRAINT "TokenNote_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "QueueToken"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenNote" ADD CONSTRAINT "TokenNote_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VitalsRecord" ADD CONSTRAINT "VitalsRecord_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VitalsRecord" ADD CONSTRAINT "VitalsRecord_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VitalsRecord" ADD CONSTRAINT "VitalsRecord_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VitalsRecord" ADD CONSTRAINT "VitalsRecord_assignedNurseId_fkey" FOREIGN KEY ("assignedNurseId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VitalsRecord" ADD CONSTRAINT "VitalsRecord_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consultation" ADD CONSTRAINT "Consultation_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationAddendum" ADD CONSTRAINT "ConsultationAddendum_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationAddendum" ADD CONSTRAINT "ConsultationAddendum_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrescriptionLine" ADD CONSTRAINT "PrescriptionLine_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrescriptionLine" ADD CONSTRAINT "PrescriptionLine_pharmacyOrderId_fkey" FOREIGN KEY ("pharmacyOrderId") REFERENCES "PharmacyOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyOrder" ADD CONSTRAINT "PharmacyOrder_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyOrder" ADD CONSTRAINT "PharmacyOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyOrder" ADD CONSTRAINT "PharmacyOrder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyOrder" ADD CONSTRAINT "PharmacyOrder_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PharmacyOrder" ADD CONSTRAINT "PharmacyOrder_dispensedById_fkey" FOREIGN KEY ("dispensedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingMedAdminOrder" ADD CONSTRAINT "NursingMedAdminOrder_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingMedAdminOrder" ADD CONSTRAINT "NursingMedAdminOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingMedAdminOrder" ADD CONSTRAINT "NursingMedAdminOrder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingMedAdminOrder" ADD CONSTRAINT "NursingMedAdminOrder_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingMedAdminOrder" ADD CONSTRAINT "NursingMedAdminOrder_assignedNurseId_fkey" FOREIGN KEY ("assignedNurseId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingMedAdminOrder" ADD CONSTRAINT "NursingMedAdminOrder_administeredById_fkey" FOREIGN KEY ("administeredById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingMedConsumable" ADD CONSTRAINT "NursingMedConsumable_nursingMedOrderId_fkey" FOREIGN KEY ("nursingMedOrderId") REFERENCES "NursingMedAdminOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingMedConsumable" ADD CONSTRAINT "NursingMedConsumable_consumableId_fkey" FOREIGN KEY ("consumableId") REFERENCES "ConsumableMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingAdviceNote" ADD CONSTRAINT "NursingAdviceNote_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingAdviceNote" ADD CONSTRAINT "NursingAdviceNote_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingAdviceNote" ADD CONSTRAINT "NursingAdviceNote_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingAdviceNote" ADD CONSTRAINT "NursingAdviceNote_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingAdviceNote" ADD CONSTRAINT "NursingAdviceNote_acknowledgedById_fkey" FOREIGN KEY ("acknowledgedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "StaffUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "ServiceMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LabOrder" ADD CONSTRAINT "LabOrder_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingProcedure" ADD CONSTRAINT "NursingProcedure_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingProcedure" ADD CONSTRAINT "NursingProcedure_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingProcedure" ADD CONSTRAINT "NursingProcedure_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingProcedure" ADD CONSTRAINT "NursingProcedure_orderedByDoctorId_fkey" FOREIGN KEY ("orderedByDoctorId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingProcedure" ADD CONSTRAINT "NursingProcedure_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "ServiceMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingProcedure" ADD CONSTRAINT "NursingProcedure_assignedNurseId_fkey" FOREIGN KEY ("assignedNurseId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingProcedure" ADD CONSTRAINT "NursingProcedure_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcedureConsumable" ADD CONSTRAINT "ProcedureConsumable_procedureId_fkey" FOREIGN KEY ("procedureId") REFERENCES "NursingProcedure"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProcedureConsumable" ADD CONSTRAINT "ProcedureConsumable_consumableId_fkey" FOREIGN KEY ("consumableId") REFERENCES "ConsumableMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingObservation" ADD CONSTRAINT "NursingObservation_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingObservation" ADD CONSTRAINT "NursingObservation_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingObservation" ADD CONSTRAINT "NursingObservation_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingObservation" ADD CONSTRAINT "NursingObservation_referredByDoctorId_fkey" FOREIGN KEY ("referredByDoctorId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingObservation" ADD CONSTRAINT "NursingObservation_assignedNurseId_fkey" FOREIGN KEY ("assignedNurseId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NursingObservation" ADD CONSTRAINT "NursingObservation_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObservationVitalsEntry" ADD CONSTRAINT "ObservationVitalsEntry_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "NursingObservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_collectedById_fkey" FOREIGN KEY ("collectedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_processedById_fkey" FOREIGN KEY ("processedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUpTask" ADD CONSTRAINT "FollowUpTask_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUpTask" ADD CONSTRAINT "FollowUpTask_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUpTask" ADD CONSTRAINT "FollowUpTask_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FollowUpTask" ADD CONSTRAINT "FollowUpTask_assignedToStaffId_fkey" FOREIGN KEY ("assignedToStaffId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "FollowUpTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackItem" ADD CONSTRAINT "FeedbackItem_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_activeBranchId_fkey" FOREIGN KEY ("activeBranchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistrationDraft" ADD CONSTRAINT "RegistrationDraft_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegistrationDraft" ADD CONSTRAINT "RegistrationDraft_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
