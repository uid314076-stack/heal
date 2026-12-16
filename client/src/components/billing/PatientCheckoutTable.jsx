import React from 'react';
import { Eye, SquarePen, ChevronLeft, ChevronRight } from 'lucide-react';

const DEPT_COLUMNS = [
  { key: 'reg', label: 'Reg.', icon: 'clipboard' },
  { key: 'doctor', label: 'Doctor', icon: 'stethoscope' },
  { key: 'lab', label: 'Lab', icon: 'flask-conical' },
  { key: 'proc', label: 'Proc.', icon: 'syringe' },
  { key: 'nursing', label: 'Nursing', icon: 'heart-pulse' },
  { key: 'pharmacy', label: 'Pharmacy', icon: 'pill' },
];

const STATUS_COLORS = {
  Pending: { bg: 'bg-[#FEF2F2]', text: 'text-[#DC2626]', border: 'border-[#FECACA]' },
  Partial: { bg: 'bg-[#FFF7ED]', text: 'text-[#C8843A]', border: 'border-[#FED7AA]' },
  Paid: { bg: 'bg-[#F0FDF4]', text: 'text-[#16A34A]', border: 'border-[#BBF7D0]' },
};

function formatCurrency(val) {
  if (val === null || val === undefined) return '';
  return val.toLocaleString('en-IN');
}

function PatientRow({ patient, index, isSelected, onSelect, onView, onEdit }) {
  const statusConfig = STATUS_COLORS[patient.status] || STATUS_COLORS.Pending;

  return (
    <tr
      className={`${isSelected ? 'bg-[#F0FDF4]' : 'bg-white'} hover:bg-[#FAF7F2] border-b border-[#F3ECE1] transition-colors`}
      onClick={() => onSelect(patient.id)}
      style={{ cursor: 'pointer' }}
    >
      <td className="px-2 text-center">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={(e) => { e.stopPropagation(); onSelect(patient.id); }}
          className="w-4 h-4 rounded-[2px] accent-[#8B5A2B] border-[#E9DFCE] focus:ring-2 focus:ring-[#F5B461]"
          aria-label={`Select ${patient.name}`}
        />
      </td>
      <td className="px-1.5 text-center text-[11.5px] font-medium text-[#7A5C43] tabular-nums">{index + 1}</td>
      <td className="px-2 text-[12px] font-bold text-[#2A1D13] tabular-nums">{patient.token}</td>
      <td className="px-3">
        <div className="flex items-center gap-2.5">
          <div className="w-[28px] h-[28px] rounded-full bg-[#E9DFCE] flex items-center justify-center overflow-hidden shrink-0">
            {patient.avatar ? (
              <img src={patient.avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-[#8B5A2B] text-xs font-medium">
                {patient.name.charAt(0)}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[12px] font-bold text-[#2A1D13] truncate">{patient.name}</p>
            <p className="text-[10px] text-[#7A5C43] truncate">
              {patient.opId} | {patient.age} Y | {patient.sex}
            </p>
          </div>
        </div>
      </td>
      {DEPT_COLUMNS.map((dept) => (
        <td key={dept.key} className="px-1.5 text-center text-[11.5px] font-semibold text-[#2A1D13] tabular-nums border-l border-[#F3ECE1]">
          {formatCurrency(patient.charges[dept.key])}
        </td>
      ))}
      <td className="px-2.5 text-right text-[12px] font-bold text-[#2A1D13] tabular-nums">
        {formatCurrency(patient.totalBill)}
      </td>
      <td className="px-2.5 text-right text-[12px] font-bold text-[#16A34A] tabular-nums">
        {formatCurrency(patient.paid)}
      </td>
      <td className="px-2.5 text-right text-[12px] font-bold tabular-nums">
        {patient.balance === 0 ? (
          <span className="text-[#7A5C43]">{formatCurrency(patient.balance)}</span>
        ) : (
          <span className="text-[#DC2626]">{formatCurrency(patient.balance)}</span>
        )}
      </td>
      <td className="px-2 text-center text-[11.5px] font-medium text-[#7A5C43]">
        {patient.paymentMode}
      </td>
      <td className="px-2 text-center">
        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-[4px] text-[10.5px] font-bold ${statusConfig.bg} ${statusConfig.text} ${statusConfig.border}`}>
          {patient.status}
        </span>
      </td>
      <td className="px-2.5 text-center">
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onView(patient); }}
            className="p-1.5 text-[#8B5A2B] hover:bg-[#FAF4EA] rounded transition"
            aria-label={`View ${patient.name} bill`}
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onEdit(patient); }}
            className="p-1.5 text-[#7A5C43] hover:bg-[#FAF4EA] rounded transition"
            aria-label={`Edit ${patient.name} bill`}
          >
            <SquarePen className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
}

export default function PatientCheckoutTable({
  patients,
  totalCount,
  selectedPatientId,
  onSelectPatient,
  currentPage,
  setCurrentPage,
  rowsPerPage,
  setRowsPerPage,
  onViewPatient,
  onEditPatient,
}) {
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = Math.min(startIndex + rowsPerPage, totalCount);
  const totalPages = Math.ceil(totalCount / rowsPerPage);

  return (
    <section className="bg-white rounded-[8px] border border-[#E9DFCE] shadow-[0_1px_2px_rgba(139,90,43,0.04)] overflow-hidden" aria-label="Patient checkout queue">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1060px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F5F0E8] border-b border-[#E9DFCE] h-[34px]">
              <th className="px-2 text-center text-[11px] font-bold text-[#7A5C43] w-[28px]">#</th>
              <th className="px-1.5 text-center text-[11px] font-bold text-[#7A5C43] w-[26px]">#</th>
              <th className="px-2 text-left text-[11px] font-bold text-[#7A5C43] w-[46px]">Token</th>
              <th className="px-3 text-left">
                <div className="flex flex-col leading-tight">
                  <span className="text-[11px] font-bold text-[#2A1D13]">Patient Details</span>
                  <span className="text-[9.5px] font-normal text-[#7A5C43]">Name / OP ID / Age / Sex</span>
                </div>
              </th>
              <th className="px-1.5 text-center text-[11px] font-bold text-[#7A5C43] border-l border-[#E9DFCE] w-[46px]" colSpan={6}>
                Department-wise Charges (\u20B9)
              </th>
              <th className="px-2.5 text-right text-[10.5px] font-bold text-[#7A5C43] w-[66px]">
                <div className="flex flex-col items-end leading-tight">
                  <span>Total Bill</span>
                  <span>(\u20B9)</span>
                </div>
              </th>
              <th className="px-2.5 text-right text-[10.5px] font-bold text-[#7A5C43] w-[62px]">
                <div className="flex flex-col items-end leading-tight">
                  <span>Paid</span>
                  <span>(\u20B9)</span>
                </div>
              </th>
              <th className="px-2.5 text-right text-[10.5px] font-bold text-[#7A5C43] w-[66px]">
                <div className="flex flex-col items-end leading-tight">
                  <span>Balance</span>
                  <span>(\u20B9)</span>
                </div>
              </th>
              <th className="px-2 text-center text-[11px] font-bold text-[#7A5C43] w-[82px]">Payment Mode</th>
              <th className="px-2 text-center text-[11px] font-bold text-[#7A5C43] w-[74px]">Status</th>
              <th className="px-2.5 text-center text-[11px] font-bold text-[#7A5C43] w-[58px]">Action</th>
            </tr>
            <tr className="bg-[#FDF8F3] border-b border-[#E9DFCE] h-[24px]">
              <th className="px-2"></th>
              <th className="px-1.5"></th>
              <th className="px-2"></th>
              <th className="px-3"></th>
              {DEPT_COLUMNS.map((dept) => (
                <th key={dept.key} className="px-1.5 text-center text-[10.5px] font-semibold text-[#2A1D13] border-l border-[#E9DFCE]">
                  {dept.label}
                </th>
              ))}
              <th className="px-2.5"></th>
              <th className="px-2.5"></th>
              <th className="px-2.5"></th>
              <th className="px-2"></th>
              <th className="px-2"></th>
              <th className="px-2.5"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3ECE1]">
            {patients.map((patient, idx) => (
              <PatientRow
                key={patient.id}
                patient={patient}
                index={startIndex + idx}
                isSelected={selectedPatientId === patient.id}
                onSelect={onSelectPatient}
                onView={onViewPatient}
                onEdit={onEditPatient}
              />
            ))}
            {patients.length === 0 && (
              <tr>
                <td colSpan={16} className="px-4 py-8 text-center text-[#7A5C43]">
                  No patients found for the selected filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between px-3.5 py-2 bg-[#FAF7F2] border-t border-[#F3ECE1] text-[11.5px] text-[#7A5C43]">
        <span>Showing {startIndex + 1} \u2013 {endIndex} of {totalCount} patients</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="p-1.5 text-[#7A5C43] hover:text-[#2A1D13] disabled:opacity-50 disabled:cursor-not-allowed rounded transition"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
            <button
              key={page}
              type="button"
              onClick={() => setCurrentPage(page)}
              className={`w-[22px] h-[22px] rounded-[4px] text-[11.5px] font-semibold transition ${
                page === currentPage
                  ? 'bg-gradient-to-r from-[#C8843A] to-[#F5B461] text-[#24160C] font-bold'
                  : 'text-[#7A5C43] hover:bg-[#FAF4EA]'
              }`}
              aria-label={`Page ${page}`}
              aria-current={page === currentPage ? 'page' : undefined}
            >
              {page}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="p-1.5 text-[#7A5C43] hover:text-[#2A1D13] disabled:opacity-50 disabled:cursor-not-allowed rounded transition"
            aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="rows-per-page" className="text-[#7A5C43]">Rows per page:</label>
          <select
            id="rows-per-page"
            value={rowsPerPage}
            onChange={(e) => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1); }}
            className="h-[22px] w-[44px] px-1.5 bg-white border border-[#E9DFCE] rounded-[4px] text-[11.5px] text-[#2A1D13] cursor-pointer"
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>
    </section>
  );
}