import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, CheckCircle2, MessageCircle, Send, Star } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { TODAY_ISO } from '../data/seedData';
import { setHandoverContext } from '../lib/sessionDrafts';
import { useScopedData } from '../lib/useScopedData';
import type { FollowUpSource } from '../types/clinic';

export const FollowUpPage: React.FC = () => {
  const { db, activeBranchId, sendFollowUpMessage, updateFollowUpStatus, resolveFeedback } = useClinic();
  const scoped = useScopedData();
  const navigate = useNavigate();

  const [mainTab, setMainTab] = useState<'tasks' | 'feedback' | 'logs' | 'rules'>('tasks');
  const [sourceTab, setSourceTab] = useState<'all' | FollowUpSource>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState(db.messageTemplates[0]?.id || '');
  const [customBody, setCustomBody] = useState(db.messageTemplates[0]?.bodyTemplate || '');
  const [sendScope, setSendScope] = useState<'selected' | 'all_filtered'>('selected');
  const [quickPatientId, setQuickPatientId] = useState(db.patients[0]?.id || '');

  const branchTasks = scoped.followUps;

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchTasks.filter((t) => {
      const pat = db.patients.find((p) => p.id === t.patientId);
      const matchSrc = sourceTab === 'all' || t.source === sourceTab;
      const matchStatus = statusFilter === 'all' || t.status === statusFilter;
      const matchQ =
        !q || pat?.fullName.toLowerCase().includes(q) || pat?.mobile.includes(q) || t.reasonDetails.toLowerCase().includes(q);
      return matchSrc && matchStatus && matchQ;
    });
  }, [branchTasks, db.patients, sourceTab, statusFilter, search]);

  const activeTemplate = db.messageTemplates.find((m) => m.id === selectedTemplateId) || db.messageTemplates[0];
  const quickPat = db.patients.find((p) => p.id === quickPatientId) || db.patients[0];
  const branch = db.branches.find((b) => b.id === activeBranchId);

  const previewText = useMemo(() => {
    const firstTask = filteredTasks.find((t) => selectedIds.includes(t.id)) || filteredTasks[0];
    const p = firstTask ? db.patients.find((x) => x.id === firstTask.patientId) : quickPat;
    return customBody
      .replace(/\{\{PatientName\}\}/g, p?.fullName || 'Patient')
      .replace(/\{\{Medicine\}\}/g, firstTask?.reasonDetails || 'Azelaic Acid 10% GEL')
      .replace(/\{\{Branch\}\}/g, branch?.name || 'HEAL Aesthetic Clinic')
      .replace(/\{\{ClinicPhone\}\}/g, branch?.phone || '+91 495 276 4100')
      .replace(/\{\{FollowUpDate\}\}/g, firstTask?.dueDate || TODAY_ISO);
  }, [customBody, filteredTasks, selectedIds, db.patients, quickPat, branch]);

  const handleSend = () => {
    const targetIds = sendScope === 'selected' ? selectedIds : filteredTasks.map((t) => t.id);
    if (targetIds.length === 0) return;
    sendFollowUpMessage(targetIds, 'whatsapp', customBody, activeTemplate?.name || 'Custom WhatsApp');
    setSelectedIds([]);
  };

  const feedbacks = db.feedbacks.filter((f) => f.branchId === activeBranchId);
  const avgRating = feedbacks.length
    ? (feedbacks.reduce((s, f) => s + f.rating, 0) / feedbacks.length).toFixed(1)
    : '4.5';

  return (
    <AppShell
      title="Follow-Up, Reminders & Feedback – Patient Engagement Center"
      subtitle="Automated follow-ups from Doctor, Pharmacy, Laboratory, Nursing, Procedure & Appointments"
    >
      <div className="space-y-4">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5 text-center sm:text-left">
          {[
            ['Due Today', branchTasks.filter((t) => t.dueDate === TODAY_ISO && t.status !== 'Completed').length, 'bg-blue-50 border-blue-200 text-blue-900'],
            ['Upcoming', branchTasks.filter((t) => t.dueDate > TODAY_ISO).length, 'bg-emerald-50 border-emerald-200 text-emerald-900'],
            ['Overdue', branchTasks.filter((t) => t.dueDate < TODAY_ISO && t.status === 'Pending').length, 'bg-rose-50 border-rose-200 text-rose-900'],
            ['Med Refill', branchTasks.filter((t) => t.source === 'pharmacy').length, 'bg-purple-50 border-purple-200 text-purple-900'],
            ['Lab / Pkg', branchTasks.filter((t) => t.source === 'laboratory').length, 'bg-sky-50 border-sky-200 text-sky-900'],
            ['Doctor Rev', branchTasks.filter((t) => t.source === 'doctor').length, 'bg-teal-50 border-teal-200 text-teal-900'],
            ['Nursing', branchTasks.filter((t) => t.source === 'nursing' || t.source === 'procedure').length, 'bg-indigo-50 border-indigo-200 text-indigo-900'],
            ['Feedback', feedbacks.length, 'bg-amber-50 border-amber-200 text-amber-900'],
          ].map(([lbl, val, cls]) => (
            <div key={String(lbl)} className={`p-2.5 rounded-xl border ${cls}`}>
              <div className="text-[11px] font-semibold opacity-80">{lbl}</div>
              <div className="text-xl font-extrabold">{val}</div>
            </div>
          ))}
        </div>

        {/* Main Navigation Tabs */}
        <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap gap-1.5 text-xs font-bold">
          {(
            [
              ['tasks', 'Follow-Up Tasks'],
              ['feedback', `Feedback (${feedbacks.length})`],
              ['rules', 'Automation Rules'],
              ['logs', `Communication Logs (${db.commLogs.length})`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setMainTab(k)}
              className={`px-3.5 py-2 rounded-lg cursor-pointer ${
                mainTab === k ? 'bg-emerald-700 text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {mainTab === 'tasks' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Left 8 Cols */}
            <div className="xl:col-span-8 space-y-4">
              {/* Source Pills & Filters */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(['all', 'doctor', 'pharmacy', 'laboratory', 'nursing', 'procedure', 'appointment', 'feedback'] as const).map((s) => {
                    const cnt = s === 'all' ? branchTasks.length : branchTasks.filter((t) => t.source === s).length;
                    return (
                      <button
                        key={s}
                        onClick={() => setSourceTab(s)}
                        className={`px-2.5 py-1.5 rounded-lg font-semibold capitalize cursor-pointer ${
                          sourceTab === s ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {s} ({cnt})
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-2.5 py-1.5 border rounded-lg bg-white">
                    <option value="all">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Scheduled">Scheduled</option>
                    <option value="Sent">Sent</option>
                    <option value="Completed">Completed</option>
                  </select>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search Patient / Reason..."
                    className="w-full sm:w-auto sm:flex-1 sm:min-w-48 px-3 py-1.5 border rounded-lg"
                  />
                </div>
              </div>

              {/* Tasks Table */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b text-slate-500">
                    <tr>
                      <th className="p-2.5">
                        <input
                          type="checkbox"
                          checked={filteredTasks.length > 0 && selectedIds.length === filteredTasks.length}
                          onChange={(e) => setSelectedIds(e.target.checked ? filteredTasks.map((t) => t.id) : [])}
                        />
                      </th>
                      <th className="p-2.5">Patient</th>
                      <th className="p-2.5">Source</th>
                      <th className="p-2.5">Reason / Details</th>
                      <th className="p-2.5">Due Date</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredTasks.map((t) => {
                      const pat = db.patients.find((p) => p.id === t.patientId);
                      const checked = selectedIds.includes(t.id);
                      return (
                        <tr
                          key={t.id}
                          onClick={() => pat && setQuickPatientId(pat.id)}
                          className={`cursor-pointer ${checked ? 'bg-emerald-50/60' : 'hover:bg-slate-50'}`}
                        >
                          <td className="p-2.5" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedIds((p) => (e.target.checked ? [...p, t.id] : p.filter((x) => x !== t.id)))
                              }
                            />
                          </td>
                          <td className="p-2.5">
                            <div className="font-bold text-slate-900">{pat?.fullName}</div>
                            <div className="text-[10px] text-slate-500">{pat?.pid} • {pat?.mobile}</div>
                          </td>
                          <td className="p-2.5 capitalize font-semibold text-emerald-800">{t.source}</td>
                          <td className="p-2.5">
                            <div>{t.reasonDetails}</div>
                            {t.outcome && <div className="text-[10px] text-emerald-700 font-semibold">{t.outcome}</div>}
                          </td>
                          <td className="p-2.5 font-mono">{t.dueDate}</td>
                          <td className="p-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                t.status === 'Completed'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : t.status === 'Sent'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {t.status}
                            </span>
                          </td>
                          <td className="p-2.5 text-right space-x-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => updateFollowUpStatus(t.id, 'Completed', 'Contacted & Scheduled')}
                              className="p-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              title="Mark Completed"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                if (pat) setHandoverContext({ selectedPatientId: pat.id });
                                navigate('/appointments');
                              }}
                              className="p-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100"
                              title="Book Follow-up in Doctor Calendar"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bulk WhatsApp Message Preview & Send */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm text-emerald-900 flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-emerald-600" /> WhatsApp Message Preview
                  </div>
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => {
                      const tpl = db.messageTemplates.find((m) => m.id === e.target.value);
                      setSelectedTemplateId(e.target.value);
                      if (tpl) setCustomBody(tpl.bodyTemplate);
                    }}
                    className="px-2.5 py-1.5 border rounded-lg bg-white"
                  >
                    {db.messageTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} {tpl.containsPhi ? '(Contains Rx Name)' : '(Privacy-Safe)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-8 space-y-2">
                    <textarea
                      rows={2}
                      value={customBody}
                      onChange={(e) => setCustomBody(e.target.value)}
                      className="w-full p-2.5 border rounded-xl bg-emerald-50/40 font-mono text-[11px]"
                    />
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                      <span className="text-[10px] font-bold uppercase text-emerald-700 block mb-0.5">Live Rendered Preview:</span>
                      {previewText}
                    </div>
                  </div>
                  <div className="md:col-span-4 flex flex-col justify-between p-3 rounded-xl bg-slate-50 border space-y-2">
                    <div className="space-y-1.5">
                      <div className="font-bold text-slate-700">Send To</div>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="radio" checked={sendScope === 'selected'} onChange={() => setSendScope('selected')} />
                        Selected Patients ({selectedIds.length})
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="radio" checked={sendScope === 'all_filtered'} onChange={() => setSendScope('all_filtered')} />
                        All Filtered ({filteredTasks.length})
                      </label>
                    </div>
                    <button
                      onClick={handleSend}
                      className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Send Now
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Integration Sources, Patient Quick View, Feedback Summary */}
            <div className="xl:col-span-4 space-y-4 text-xs">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-sm text-slate-900 border-b pb-2">6 Automated Integration Sources</div>
                {[
                  ['Doctor (EMR)', 'Follow-up / Review date'],
                  ['Pharmacy', 'Chronic medicine refill'],
                  ['Laboratory', 'Repeat test / Package renewal'],
                  ['Nursing', 'Dressing / Nursing review'],
                  ['Procedure', 'Post-procedure follow-up'],
                  ['Appointment', 'Missed / Upcoming appointment'],
                ].map(([src, desc]) => (
                  <div key={src} className="flex justify-between py-1 border-b border-slate-50 last:border-none">
                    <span className="font-bold text-emerald-800">✓ {src}</span>
                    <span className="text-slate-500">{desc}</span>
                  </div>
                ))}
              </div>

              {quickPat && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{quickPat.fullName}</div>
                      <div className="text-slate-500">{quickPat.pid} • {quickPat.mobile}</div>
                    </div>
                    <button
                      onClick={() => {
                        setHandoverContext({ selectedPatientId: quickPat.id });
                        navigate('/patients');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold cursor-pointer"
                    >
                      View Full History
                    </button>
                  </div>
                  {branchTasks
                    .filter((t) => t.patientId === quickPat.id)
                    .map((t) => (
                      <div key={t.id} className="p-2 rounded-lg bg-slate-50 border flex justify-between">
                        <div>
                          <div className="font-bold capitalize">{t.source}</div>
                          <div className="text-slate-500">{t.reasonDetails}</div>
                        </div>
                        <span className="font-semibold text-amber-700">{t.status}</span>
                      </div>
                    ))}
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-sm text-slate-900">Feedback Summary</div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg bg-blue-50">
                    <div className="text-lg font-extrabold">{feedbacks.length}</div>
                    <div className="text-[10px]">Responses</div>
                  </div>
                  <div className="p-2 rounded-lg bg-emerald-50">
                    <div className="text-lg font-extrabold">{avgRating}/5</div>
                    <div className="text-[10px]">Avg Rating</div>
                  </div>
                  <div className="p-2 rounded-lg bg-rose-50">
                    <div className="text-lg font-extrabold text-rose-700">{feedbacks.filter((f) => f.rating <= 2).length}</div>
                    <div className="text-[10px]">Negative</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {mainTab === 'feedback' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
            {feedbacks.map((fb) => {
              const pat = db.patients.find((p) => p.id === fb.patientId);
              return (
                <div key={fb.id} className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      {pat?.fullName} • {fb.doctorName}
                      <span className="inline-flex items-center gap-0.5 text-amber-600 font-extrabold">
                        <Star className="w-3.5 h-3.5 fill-amber-400" /> {fb.rating}/5
                      </span>
                    </div>
                    <div className="text-slate-600 mt-0.5">{fb.comment}</div>
                  </div>
                  {fb.resolved ? (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">Resolved</span>
                  ) : (
                    <button onClick={() => resolveFeedback(fb.id)} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer">
                      Mark Resolved
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {mainTab === 'rules' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
            <div className="font-bold text-sm">Active Safety &amp; Automation Rules</div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              ✓ <strong>Auto-Suppression Guard:</strong> Patients who check in today automatically close today&apos;s Pending refill task so they don&apos;t receive redundant blasts.
            </div>
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
              ✓ <strong>Chronic-Only Refill Gate:</strong> Only medicines flagged <code>isChronicRefillable = true</code> (Metformin, Telmisartan, Amlodipine, Atorvastatin) trigger refill tasks—antibiotics &amp; analgesics are excluded.
            </div>
          </div>
        )}

        {mainTab === 'logs' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
            {db.commLogs.map((log) => {
              const pat = db.patients.find((p) => p.id === log.patientId);
              return (
                <div key={log.id} className="p-3 rounded-xl border space-y-1">
                  <div className="flex justify-between font-bold">
                    <span>{pat?.fullName} ({log.channel.toUpperCase()}) — {log.templateName}</span>
                    <span className="text-emerald-700">{log.status}</span>
                  </div>
                  <div className="text-slate-600">{log.messageBody}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
};
