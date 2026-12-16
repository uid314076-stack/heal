import React from 'react';
import { ClipboardList, ArrowLeftRight, FileText, RotateCcw, History, Settings, ChevronDown, Search, RefreshCw } from 'lucide-react';

const billingTabs = [
  { id: 'checkout-queue', label: 'Patient Checkout Queue', icon: ClipboardList },
  { id: 'transaction-register', label: 'Transaction Register', icon: ArrowLeftRight },
  { id: 'receipts-invoices', label: 'Receipts &amp; Invoices', icon: FileText },
  { id: 'refunds-adjustments', label: 'Refunds &amp; Adjustments', icon: RotateCcw },
  { id: 'payment-history', label: 'Payment History', icon: History },
];

export default function SubNavAndFilters({
  activeTab,
  setActiveTab,
  departmentFilter,
  setDepartmentFilter,
  dateFilter,
  setDateFilter,
  statusFilter,
  setStatusFilter,
  searchQuery,
  setSearchQuery,
  onResetFilters,
  departments,
  dateOptions,
  statusOptions,
}) {
  return (
    <section className="space-y-2" aria-label="Module sub-navigation and filters">
      <div className="flex items-center justify-between gap-2" role="tablist" aria-label="Billing module views">
        <div className="flex items-center gap-1.5" role="group">
          {billingTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 h-[32px] px-3 rounded-[5px] text-[12px] font-semibold whitespace-nowrap transition ${
                  isActive
                    ? 'bg-gradient-to-r from-[#C8843A] to-[#F5B461] text-[#24160C] font-bold shadow-sm'
                    : 'bg-white text-[#2A1D13] border border-[#E9DFCE] hover:bg-[#FAF4EA] hover:border-[#F5B461]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#24160C]' : 'text-[#8B5A2B]'}`} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="flex items-center gap-2 h-[32px] px-3 bg-white border border-[#E9DFCE] rounded-[5px] text-[12px] font-semibold text-[#2A1D13] hover:bg-[#FAF4EA] transition shrink-0"
          aria-expanded="false"
          aria-haspopup="listbox"
        >
          <Settings className="w-3.5 h-3.5 text-[#8B5A2B]" aria-hidden="true" />
          <span>Department Settings</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#8B5A2B]" aria-hidden="true" />
        </button>
      </div>

      <div className="bg-white border border-[#E9DFCE] rounded-[6px] shadow-[0_1px_2px_rgba(139,90,43,0.03)] px-2.5 py-1.5">
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
              <label htmlFor="dept-filter" className="text-[12px] font-bold text-[#2A1D13]">Department</label>
              <select
                id="dept-filter"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="h-[28px] w-[136px] px-2 bg-[#FAF7F2] border border-[#E9DFCE] rounded-[4px] text-[12px] text-[#2A1D13] cursor-pointer"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
              <label htmlFor="date-filter" className="text-[12px] font-bold text-[#2A1D13]">Date</label>
              <select
                id="date-filter"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-[28px] w-[158px] px-2 bg-[#FAF7F2] border border-[#E9DFCE] rounded-[4px] text-[12px] text-[#2A1D13] cursor-pointer"
              >
                {dateOptions.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
              <label htmlFor="status-filter" className="text-[12px] font-bold text-[#2A1D13]">Status</label>
              <select
                id="status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-[28px] w-[106px] px-2 bg-[#FAF7F2] border border-[#E9DFCE] rounded-[4px] text-[12px] text-[#2A1D13] cursor-pointer"
              >
                {statusOptions.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="relative flex-1 min-w-[260px] max-w-[340px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8B5A2B]" aria-hidden="true" />
              <input
                type="search"
                id="patient-search"
                placeholder="Search Patient (Name / OP ID / Visit ID / Token)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-[28px] pl-7 pr-3 bg-white border border-[#E9DFCE] rounded-[4px] text-[11.5px] text-[#2A1D13] placeholder-[#9B7B5A] focus:outline-none focus:border-[#F5B461]"
                aria-label="Search Patient by Name, OP ID, Visit ID, or Token"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onResetFilters}
            className="flex items-center gap-2 h-[28px] px-3 bg-[#FAF7F2] border border-[#E9DFCE] rounded-[4px] text-[11.5px] font-semibold text-[#2A1D13] hover:bg-[#F5F0E8] transition shrink-0"
          >
            <RefreshCw className="w-4 h-4 text-[#8B5A2B]" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>
    </section>
  );
}