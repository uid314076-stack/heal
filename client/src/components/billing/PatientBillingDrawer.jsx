import React, { useState } from 'react';
import { Stethoscope, FlaskConical, Pill, Clock, Building2, FileText, ChevronRight, Phone, X, Check, Wallet, Info } from 'lucide-react';

const DEPT_ICONS = {
  Doctor: Stethoscope,
  Laboratory: FlaskConical,
  Pharmacy: Pill,
};

const SUB_TABS = [
  { id: 'charges', label: 'Bill &amp; Charges', icon: FileText },
  { id: 'history', label: 'Payment History', icon: Clock },
  { id: 'dept', label: 'Department Status', icon: Building2 },
  { id: 'notes', label: 'Notes &amp; Remarks', icon: FileText },
];

export default function PatientBillingDrawer({
  patient,
  onCollectPayment,
  onClose,
  onViewHistory,
}) {
  const [drawerTab, setDrawerTab] = useState('charges');
  const [cashAmt, setCashAmt] = useState(0);
  const [upiAmt, setUpiAmt] = useState(0);
  const [cardAmt, setCardAmt] = useState(0);
  const [creditAmt, setCreditAmt] = useState(0);

  const handleCheckoutSubmit = () => {
    const collected = cashAmt + upiAmt + cardAmt;
    if (collected > 0) {
      onCollectPayment(patient.id, collected, 'Cash + UPI + Card');
      setCashAmt(0);
      setUpiAmt(0);
      setCardAmt(0);
      setCreditAmt(0);
    }
  };

  const getDeptIcon = (dept) => {
    const Icon = DEPT_ICONS[dept] || FileText;
    return <Icon className="w-4 h-4" aria-hidden="true" />;
  };

  if (!patient) return null;

  return (
    <div className="bg-white border border-[#D8E1EC] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col h-full">
      <div className="bg-[#F1F5FB] border-b border-[#DCE4EF] px-3.5 py-1.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center">
            <FileText className="w-4 h-4 text-blue-600" aria-hidden="true" />
          </div>
          <h3 className="text-[13.5px] font-bold text-[#0F2952]">Patient Billing Details \u2013 {patient.name}</h3>
          <span className="bg-[#1D5BC6] text-white text-[10.5px] font-semibold px-2.5 py-0.5 rounded-[4px]">
            {patient.opId} | Visit ID: {patient.visitId} | Token: {patient.token}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[11.5px] text-slate-500">Visit: {patient.visitDate}</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded transition"
            aria-label="Close billing details"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden p-2.5 grid grid-cols-12 gap-2.5">
        <div className="col-span-12 lg:col-span-3 bg-[#F9FBFD] border border-[#E2E8F0] rounded-[6px] p-2.5 flex flex-col justify-between">
          <div>
            <div className="flex items-start gap-3 mb-3">
              <div className="w-[54px] h-[58px] rounded-[6px] bg-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                {patient.avatar ? (
                  <img src={patient.avatar} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-slate-400 text-2xl font-medium">{patient.name.charAt(0)}</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-bold text-slate-900 truncate">{patient.name}</p>
                <p className="text-[11px] text-slate-600">{patient.age} Years | {patient.genderFull}</p>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-800 mt-1">
                  <Phone className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                  {patient.phone}
                </p>
              </div>
            </div>
            <div className="border-t border-[#E2E8F0] pt-2 space-y-1.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Visit Type</span>
                <span className="font-bold text-slate-900">: {patient.visitType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Consulted Doctor</span>
                <span className="font-bold text-slate-900">: {patient.consultedDoctor}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Department(s)</span>
                <span className="font-bold text-slate-900">: {patient.departments.join(', ')}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Visit Status</span>
                <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full text-[10.5px] font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" />
                  {patient.visitStatus}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onViewHistory}
            className="mt-2 w-full flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 text-[#102A54] font-bold text-xs py-1.5 px-3 rounded-md border border-slate-300 shadow-[0_1px_1px_rgba(0,0,0,0.02)] transition"
          >
            <Clock className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
            <span>View Patient History</span>
          </button>
        </div>

        <div className="col-span-12 lg:col-span-6 bg-white border border-[#DCE4EF] rounded-[6px] flex flex-col justify-between overflow-hidden">
          <div className="bg-[#F2F6FC] border-b border-[#DCE4EF] p-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {SUB_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = drawerTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDrawerTab(tab.id)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold transition ${
                      active
                        ? 'bg-[#1D9A52] text-white shadow-[0_1px_1px_rgba(0,0,0,0.02)]'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    <Icon className="w-3 h-3" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] h-[26px]">
                  <th className="px-2.5 py-1.5 text-left text-[10.5px] font-bold text-slate-600">Department / Service</th>
                  <th className="px-2 py-1.5 text-left text-[10.5px] font-bold text-slate-600">Details</th>
                  <th className="px-2 py-1.5 text-right text-[10.5px] font-bold text-slate-600">Amount (\u20B9)</th>
                  <th className="px-2.5 py-1.5 text-right text-[10.5px] font-bold text-slate-600">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {patient.lineItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 h-[36px]">
                    <td className="px-2.5 py-1.5 font-bold text-slate-800">
                      <span className="inline-flex items-center gap-2">
                        {getDeptIcon(item.dept)}
                        <span>{item.dept}</span>
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-slate-600">{item.details}</td>
                    <td className="px-2 py-1.5 text-right font-extrabold text-slate-800 tabular-nums">
                      {item.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-2.5 py-1.5 text-right">
                      <button
                        type="button"
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 hover:text-blue-800 bg-blue-50/70 hover:bg-blue-100/70 px-2 py-0.5 rounded border border-blue-200/70 transition"
                      >
                        <span>Open &amp; Edit</span>
                        <ChevronRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-[#E3F3EA] border-t border-[#BCE3CE] px-3.5 py-1.5 flex items-center justify-between">
            <span className="font-bold text-[12.5px] text-[#0F2952]">Total Bill Amount</span>
            <span className="font-extrabold text-[14.5px] text-[#0F2952] tabular-nums">
              \u20B9 {patient.totalBill.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        <div className="col-span-12 lg:col-span-3 bg-[#F8FAFD] border border-[#DCE4EF] rounded-[6px] p-2.5 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-[#102A54] font-extrabold text-[12.5px] pb-2 border-b border-slate-200">
              <Wallet className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>Payment Collection</span>
            </div>

            <div className="py-2 space-y-1 text-xs border-b border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-600 font-medium">Total Bill</span>
                <span className="font-extrabold text-slate-800 tabular-nums">
                  \u20B9 {patient.totalBill.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 font-medium">Amount Paid</span>
                <span className="font-bold text-emerald-600 tabular-nums">
                  \u20B9 {patient.paid.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-700 font-bold">Balance to Collect</span>
                <span className="font-extrabold text-rose-600 tabular-nums">
                  \u20B9 {patient.balance.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2.5">
              <div>
                <label htmlFor="cash-amt" className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                  Cash (\u20B9)
                </label>
                <input
                  id="cash-amt"
                  type="number"
                  min="0"
                  value={cashAmt}
                  onChange={(e) => setCashAmt(Number(e.target.value) || 0)}
                  className="w-full bg-white border border-slate-300 rounded-[4px] px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="upi-amt" className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                  UPI (\u20B9)
                </label>
                <input
                  id="upi-amt"
                  type="number"
                  min="0"
                  value={upiAmt}
                  onChange={(e) => setUpiAmt(Number(e.target.value) || 0)}
                  className="w-full bg-white border border-slate-300 rounded-[4px] px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="card-amt" className="block text-[10.5px] font-bold text-slate-700 mb-0.5">
                  Card (\u20B9)
                </label>
                <input
                  id="card-amt"
                  type="number"
                  min="0"
                  value={cardAmt}
                  onChange={(e) => setCardAmt(Number(e.target.value) || 0)}
                  className="w-full bg-white border border-slate-300 rounded-[4px] px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="credit-amt" className="flex items-center gap-1 text-[10.5px] font-bold text-slate-700 mb-0.5">
                  <span>Credit / Due (\u20B9)</span>
                  <Info className="w-3 h-3 text-slate-400" aria-hidden="true" />
                </label>
                <input
                  id="credit-amt"
                  type="number"
                  min="0"
                  value={creditAmt}
                  onChange={(e) => setCreditAmt(Number(e.target.value) || 0)}
                  className="w-full bg-white border border-slate-300 rounded-[4px] px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCheckoutSubmit}
            disabled={patient.balance === 0}
            className="mt-3 w-full flex items-center justify-center gap-1.5 bg-gradient-to-r from-[#1D9A52] to-[#158042] hover:from-[#178244] hover:to-[#126D38] text-white font-bold text-[12px] py-2 px-3 rounded-[5px] shadow-sm transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            <span>Collect Payment &amp; Complete Checkout</span>
          </button>
        </div>
      </div>
    </div>
  );
}