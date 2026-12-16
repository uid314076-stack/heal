import React, { useState } from 'react';
import { CheckCircle2, FlaskConical } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';

export const LaboratoryPage: React.FC = () => {
  const { db, activeBranchId, publishLabResult } = useClinic();
  const [resultsMap, setResultsMap] = useState<Record<string, string>>({});
  const [abnormalMap, setAbnormalMap] = useState<Record<string, boolean>>({});

  const orders = db.labOrders.filter((l) => l.branchId === activeBranchId);

  return (
    <AppShell
      title="Laboratory – Sample & Report Worklist"
      subtitle="Process doctor-ordered lab investigations and publish verified reports to Patient 360°"
    >
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
          <FlaskConical className="w-4 h-4 text-sky-600" /> Lab Investigations ({orders.length})
        </div>

        <div className="space-y-2.5">
          {orders.map((ord) => {
            const pat = db.patients.find((p) => p.id === ord.patientId);
            const doc = db.staff.find((s) => s.id === ord.doctorId);
            const done = ord.status === 'completed';
            return (
              <div key={ord.id} className="p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-sm text-slate-900">{pat?.fullName} — {ord.testName}</div>
                  <div className="text-slate-500">Ordered by {doc?.fullName} • Status: <strong className="capitalize">{ord.status.replace('_', ' ')}</strong></div>
                  {ord.resultSummary && <div className="mt-1 text-emerald-800 font-semibold">Published: {ord.resultSummary}</div>}
                </div>

                {!done ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={resultsMap[ord.id] || ''}
                      onChange={(e) => setResultsMap((p) => ({ ...p, [ord.id]: e.target.value }))}
                      placeholder="Enter result summary (e.g. Hb 13.4 g/dL)..."
                      className="w-64 px-3 py-1.5 border rounded-lg"
                    />
                    <label className="flex items-center gap-1 text-rose-700 font-semibold">
                      <input
                        type="checkbox"
                        checked={!!abnormalMap[ord.id]}
                        onChange={(e) => setAbnormalMap((p) => ({ ...p, [ord.id]: e.target.checked }))}
                      />
                      Abnormal
                    </label>
                    <button
                      onClick={() =>
                        publishLabResult(
                          ord.id,
                          resultsMap[ord.id] || `${ord.testName}: Within normal biological reference interval.`,
                          !!abnormalMap[ord.id]
                        )
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Publish Report
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Published
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
};
