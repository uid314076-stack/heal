import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useClinic } from '../context/clinicContextCore';
import { useScopedData } from '../lib/useScopedData';
import { mapInvoicesToBillingUI } from '../lib/billingViewAdapter';
import {
  mockBillingPatients,
  mockBillingSummary,
  mockVisitServiceSummary,
  mockBranches,
  mockDepartments,
  mockDateOptions,
  mockStatusOptions,
} from '../data/mockBillingData';
import SidebarNav from './components/billing/SidebarNav';
import TopHeaderBar from './components/billing/TopHeaderBar';
import SummaryCardsRow from './components/billing/SummaryCardsRow';
import SubNavAndFilters from './components/billing/SubNavAndFilters';
import PatientCheckoutTable from './components/billing/PatientCheckoutTable';
import PatientBillingDrawer from './components/billing/PatientBillingDrawer';
import QuickActionsPanel from './components/billing/QuickActionsPanel';

function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function BillingPageV2() {
  const { activeBranch, staff } = useClinic();
  const { invoices, patients, visits, isLoading } = useScopedData();

  const [activeNav, setActiveNav] = useState('billing');
  const [branch, setBranch] = useState(activeBranch || 'Kunnamangalam');
  const [activeTab, setActiveTab] = useState('checkout-queue');
  const [selectedPatientId, setSelectedPatientId] = useState(null);

  const [departmentFilter, setDepartmentFilter] = useState('All Departments');
  const [dateFilter, setDateFilter] = useState('Today (03 Dec 2026)');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [toastMessage, setToastMessage] = useState(null);
  const [activeKpiFilter, setActiveKpiFilter] = useState(null);

  const debouncedSearch = useDebounce(searchQuery, 200);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const billingUIPatients = useMemo(() => {
    if (isLoading || !invoices.length) {
      return mockBillingPatients;
    }
    try {
      return mapInvoicesToBillingUI(invoices, patients, visits, staff);
    } catch {
      return mockBillingPatients;
    }
  }, [invoices, patients, visits, staff, isLoading]);

  const filteredPatients = useMemo(() => {
    return billingUIPatients.filter((p) => {
      const matchesStatus = statusFilter === 'All Status' || p.status === statusFilter;
      const matchesDept =
        departmentFilter === 'All Departments' ||
        p.departments.some((d) => d.toLowerCase().includes(departmentFilter.toLowerCase()));
      const q = debouncedSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.opId.toLowerCase().includes(q) ||
        p.visitId.toLowerCase().includes(q) ||
        p.token.toLowerCase().includes(q);
      return matchesStatus && matchesDept && matchesSearch;
    });
  }, [billingUIPatients, statusFilter, departmentFilter, debouncedSearch]);

  const visiblePatients = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredPatients.slice(start, start + rowsPerPage);
  }, [filteredPatients, currentPage, rowsPerPage]);

  const selectedPatient = useMemo(
    () => billingUIPatients.find((p) => p.id === selectedPatientId) || billingUIPatients[0] || null,
    [billingUIPatients, selectedPatientId]
  );

  if (selectedPatient && !selectedPatientId) {
    setSelectedPatientId(selectedPatient.id);
  }

  const billingMetrics = useMemo(() => {
    const baseTotal = mockBillingSummary.totalBilling;
    const baseOutstanding = mockBillingSummary.outstandingAmount;
    const deltaPaid = billingUIPatients.reduce((acc, p) => acc + p.paid, 0) - 2600;
    const remainingOutstanding = Math.max(0, baseOutstanding - deltaPaid);
    const pendingCount = billingUIPatients.filter((p) => p.status === 'Pending').length + 6;
    const partialCount = billingUIPatients.filter((p) => p.status === 'Partial').length;
    const completedCount = billingUIPatients.filter((p) => p.status === 'Paid').length + 9;

    return {
      totalBilling: baseTotal,
      pendingCount,
      partialCount,
      outstandingAmount: remainingOutstanding,
      completedCount,
    };
  }, [billingUIPatients]);

  const visitMetrics = useMemo(() => mockVisitServiceSummary, []);

  const handleCollectPayment = useCallback((patientId, collectedAmount, _paymentModeLabel) => {
    // In real app, this would call an API/mutation
    showToast(`Payment of \u20B9${collectedAmount} recorded & checkout updated!`);
    // The actual state update would come from the backend via useClinic context refresh
  }, [showToast]);

  const handleResetFilters = useCallback(() => {
    setDepartmentFilter('All Departments');
    setDateFilter('Today (03 Dec 2026)');
    setStatusFilter('All Status');
    setSearchQuery('');
    setCurrentPage(1);
    showToast('Queue refreshed');
  }, [showToast]);

  const handleKpiFilterClick = useCallback((key) => {
    if (activeKpiFilter === key) {
      setActiveKpiFilter(null);
      setStatusFilter('All Status');
    } else {
      setActiveKpiFilter(key);
      const statusMap = {
        pendingCount: 'Pending',
        partialCount: 'Partial',
        completedCount: 'Paid',
        outstandingAmount: 'Pending', // or custom filter
      };
      if (statusMap[key]) setStatusFilter(statusMap[key]);
    }
    setCurrentPage(1);
  }, [activeKpiFilter]);

  const handleViewPatient = useCallback((patient) => {
    setSelectedPatientId(patient.id);
  }, []);

  const handleEditPatient = useCallback((patient) => {
    showToast(`Opening edit for ${patient.name}`);
  }, [showToast]);

  const handleQuickAction = useCallback((actionId) => {
    const labels = {
      'new-bill': 'Opening Manual Bill Entry modal...',
      'accept-payment': selectedPatient ? `Focused payment collection for ${selectedPatient.name}` : 'Select a patient first',
      'print-receipt': selectedPatient ? `Generating thermal/A4 receipt for ${selectedPatient.opId}...` : 'Select a patient first',
      'view-reports': 'Navigating to Daily Collection Reports...',
    };
    showToast(labels[actionId] || 'Action triggered');
  }, [selectedPatient, showToast]);

  const handleViewHistory = useCallback(() => {
    showToast(`Viewing history for ${selectedPatient?.name}`);
  }, [selectedPatient, showToast]);

  const today = new Date();
  const dateTimeLabel = today.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }) + ' ' + today.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true });

  return (
    <div className="min-h-screen flex bg-[#EAF0F7] font-sans text-slate-800">
      <SidebarNav activeNav={activeNav} setActiveNav={setActiveNav} />

      <div className="flex-1 flex flex-col min-w-0 ml-[215px]">
        <TopHeaderBar
          branch={branch}
          branches={mockBranches}
          onBranchChange={setBranch}
          dateTimeLabel={dateTimeLabel}
          hasUnreadNotifications={true}
          onNotificationClick={() => showToast('Opening notifications...')}
          onHelpClick={() => showToast('Opening help...')}
          userInitial="R"
          onProfileClick={() => showToast('Opening profile...')}
        />

        {toastMessage && (
          <div className="fixed bottom-4 right-4 z-50 bg-[#0B1F41] text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-lg border border-emerald-400/40 animate-slide-up">
            {toastMessage}
          </div>
        )}

        <main className="flex-1 p-3 space-y-2.5 overflow-y-auto">
          <SummaryCardsRow
            billingMetrics={billingMetrics}
            visitMetrics={visitMetrics}
            activeFilters={activeKpiFilter ? [activeKpiFilter] : []}
            onFilterClick={handleKpiFilterClick}
          />

          <SubNavAndFilters
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            departmentFilter={departmentFilter}
            setDepartmentFilter={setDepartmentFilter}
            dateFilter={dateFilter}
            setDateFilter={setDateFilter}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            onResetFilters={handleResetFilters}
            departments={mockDepartments}
            dateOptions={mockDateOptions}
            statusOptions={mockStatusOptions}
          />

          <PatientCheckoutTable
            patients={visiblePatients}
            totalCount={filteredPatients.length}
            selectedPatientId={selectedPatientId}
            onSelectPatient={setSelectedPatientId}
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            rowsPerPage={rowsPerPage}
            setRowsPerPage={setRowsPerPage}
            onViewPatient={handleViewPatient}
            onEditPatient={handleEditPatient}
          />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
            <div className="xl:col-span-10">
              <PatientBillingDrawer
                patient={selectedPatient}
                onCollectPayment={handleCollectPayment}
                onClose={() => setSelectedPatientId(null)}
                onViewHistory={handleViewHistory}
              />
            </div>
            <div className="xl:col-span-2">
              <QuickActionsPanel onQuickAction={handleQuickAction} />
            </div>
          </div>
        </main>
      </div>

      <style jsx>{`
        @keyframes slide-up {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-slide-up { animation: slide-up 0.2s ease-out; }
      `}</style>
    </div>
  );
}