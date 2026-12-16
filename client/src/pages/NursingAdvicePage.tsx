import React, { useMemo, useState } from 'react';
import { BellRing, CheckCircle2, Clock, MessageSquareCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { useScopedData } from '../lib/useScopedData';
import { NursingSubNav } from './NursingVitalsPage';

export const NursingAdvicePage: React.FC = () => {
  const { db, acknowledgeNursingAdvice } = useClinic();
  const scoped = useScopedData();
  const [filterMode, setFilterMode] = useState<'unread' | 'all'>('all');

  const adviceList = useMemo(() => {
    const all = scoped.nursingAdvice || [];
    if (filterMode === 'unread') return all.filter((n) => !n.acknowledgedAt);
    return all;
  }, [scoped.nursingAdvice, filterMode]);

  const unreadCount = (scoped.nursingAdvice || []).filter((n) => !n.acknowledgedAt).length;

  return (
    <AppShell
      title="Nursing Station – Treatment & Advice Inbox"
      subtitle="Live Clinical Instructions from Doctor EMR, Vitals Alerts & Post-Procedure Care Plans"
    >
      <div className="space-y-4">
        <NursingSubNav
          active="advice"
          extra={
            <div className="flex items-center gap-2 text-xs">
              <span className={`px-2.5 py-1 rounded-full font-bold ${unreadCount > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                {unreadCount} Unread Advice
              </span>
              <div className="inline-flex rounded-lg border bg-slate-100 p-0.5 font-bold">
                <button
                  type="button"
                  onClick={() => setFilterMode('unread')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${filterMode === 'unread' ? 'bg-white shadow-xs' : 'text-slate-600'}`}
                >
                  Unread ({unreadCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${filterMode === 'all' ? 'bg-white shadow-xs' : 'text-slate-600'}`}
                >
                  All ({(scoped.nursingAdvice || []).length})
                </button>
              </div>
            </div>
          }
        />

        {adviceList.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            <MessageSquareCheck className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            All doctor treatment &amp; care advice notes have been acknowledged!
          </div>
        ) : (
          <div className="space-y-3">
            {adviceList.map((note) => {
              const pat = db.patients.find((p) => p.id === note.patientId);
              const vis = db.visits.find((v) => v.id === note.visitId);
              const unread = !note.acknowledgedAt;
              return (
                <div
                  key={note.id}
                  className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs ${
                    unread ? 'bg-amber-50/60 border-amber-300' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {unread ? (
                        <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                      <span className="font-extrabold text-sm text-slate-900">{pat?.fullName || 'Patient'}</span>
                      {vis && <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-700">{vis.opCode}</span>}
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">{note.source}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase ${
                          note.priority === 'Stat'
                            ? 'bg-rose-600 text-white'
                            : note.priority === 'Important'
                            ? 'bg-amber-200 text-amber-950'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {note.priority}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 font-medium">{note.adviceText}</p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span>From: <strong>{note.doctorName}</strong></span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {new Date(note.sentAt).toLocaleString()}
                      </span>
                      {note.acknowledgedAt && (
                        <span className="text-emerald-700 font-semibold">
                          ✓ Read by {note.acknowledgedBy} at {new Date(note.acknowledgedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    {unread ? (
                      <button
                        type="button"
                        onClick={() => acknowledgeNursingAdvice(note.id)}
                        className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Mark as Read
                      </button>
                    ) : (
                      <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 font-bold">
                        Acknowledged
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
};
