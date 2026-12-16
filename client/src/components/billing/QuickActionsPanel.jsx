import React from 'react';
import { Plus, CreditCard, Printer, BarChart2, Zap } from 'lucide-react';

const actions = [
  { id: 'new-bill', label: 'New Bill', subLabel: '(Manual)', icon: Plus, iconColor: 'text-emerald-600' },
  { id: 'accept-payment', label: 'Accept Payment', icon: CreditCard, iconColor: 'text-blue-600' },
  { id: 'print-receipt', label: 'Print Receipt', icon: Printer, iconColor: 'text-indigo-600' },
  { id: 'view-reports', label: 'View Reports', icon: BarChart2, iconColor: 'text-sky-600' },
];

export default function QuickActionsPanel({ onQuickAction }) {
  return (
    <div className="bg-white rounded-lg border border-slate-200/90 shadow-sm p-3 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center gap-1.5 text-[#102A54] font-extrabold text-[13px] pb-2.5 border-b border-slate-200">
          <Zap className="w-4 h-4 text-blue-600 fill-blue-600" aria-hidden="true" />
          <span>Quick Actions</span>
        </div>

        <div className="mt-2.5 space-y-2">
          {actions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => onQuickAction(act.id)}
                className="w-full flex items-center gap-2.5 bg-[#F8FAFD] hover:bg-[#EEF4FC] border border-slate-200/90 hover:border-blue-300 text-slate-800 font-bold text-xs px-3 py-2.5 rounded-md transition text-left shadow-[0_1px_1px_rgba(0,0,0,0.02)]"
              >
                <Icon className={`w-4 h-4 shrink-0 ${act.iconColor}`} aria-hidden="true" />
                <span>
                  {act.label}
                  {act.subLabel && <span className="font-normal text-slate-500">{act.subLabel}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}