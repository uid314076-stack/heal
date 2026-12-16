import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar as CalIcon, ChevronLeft, ChevronRight, Lock, Moon, Plus, Search, Sun, Ticket, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { TODAY_ISO } from '../data/seedData';
import { useScopedData } from '../lib/useScopedData';
import type { SexType, VisitType } from '../types/clinic';

const MORNING_SLOTS = [
  '09:00 AM', '09:15 AM', '09:30 AM', '09:45 AM',
  '10:00 AM', '10:15 AM', '10:30 AM', '10:45 AM',
  '11:00 AM', '11:15 AM', '11:30 AM', '11:45 AM',
  '12:00 PM', '12:15 PM', '12:30 PM', '12:45 PM',
];

const EVENING_SLOTS = [
  '04:00 PM', '04:15 PM', '04:30 PM', '04:45 PM',
  '05:00 PM', '05:15 PM', '05:30 PM', '05:45 PM',
  '06:00 PM', '06:15 PM', '06:30 PM', '06:45 PM',
  '07:00 PM', '07:15 PM', '07:30 PM', '07:45 PM',
];

export const DoctorCalendarPage: React.FC = () => {
  const {
    db,
    activeBranchId,
    bookAppointment,
    cancelAppointment,
    markAppointmentNoShow,
    toggleDoctorDuty,
    blockDoctorSlots,
    quickCreatePatient,
    notify,
  } = useClinic();
  const scoped = useScopedData();
  const navigate = useNavigate();

  const doctors = useMemo(() => db.staff.filter((s) => s.role === 'doctor'), [db.staff]);
  const [deptFilter, setDeptFilter] = useState('all');
  const [docSearch, setDocSearch] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState(doctors[0]?.id || 'st-doc-1');
  const [selectedDate, setSelectedDate] = useState(TODAY_ISO);
  const [viewMode, setViewMode] = useState<'Day' | 'Week' | 'Month'>('Day');

  // Right Booking Panel State
  const [patientQuery, setPatientQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [session, setSession] = useState<'morning' | 'evening'>('morning');
  const [slotTime, setSlotTime] = useState('09:45 AM');
  const [visitType, setVisitType] = useState<VisitType | 'Follow-up' | 'Procedure'>('New Visit');
  const [notes, setNotes] = useState('');

  // Quick New Patient Modal + Block Slot Modal
  const [showNewPat, setShowNewPat] = useState(false);
  const [npName, setNpName] = useState('');
  const [npMobile, setNpMobile] = useState('');
  const [npAge, setNpAge] = useState('32');
  const [npSex, setNpSex] = useState<SexType>('Female');
  const [npPlace, setNpPlace] = useState('Beach Road, Kozhikode');

  const [showBlockModal, setShowBlockModal] = useState(false);
  const [blockType, setBlockType] = useState<'Blocked' | 'Leave / Unavailable'>('Blocked');
  const [blockReason, setBlockReason] = useState('Doctor Rounds / Break');

  const filteredDoctors = doctors.filter((d) => {
    const matchDept = deptFilter === 'all' || d.departmentId === deptFilter;
    const matchQ = !docSearch || d.fullName.toLowerCase().includes(docSearch.toLowerCase());
    return matchDept && matchQ;
  });

  const selectedDoc = doctors.find((d) => d.id === selectedDoctorId) || doctors[0];
  const selectedDeptName = db.departments.find((dp) => dp.id === selectedDoc?.departmentId)?.name || '';

  const docAppointments = scoped.appointments.filter(
    (a) =>
      a.doctorId === selectedDoctorId &&
      a.slotDate === selectedDate &&
      a.status !== 'cancelled'
  );

  const docBlocks = db.slotBlocks.filter(
    (b) => b.branchId === activeBranchId && b.doctorId === selectedDoctorId && b.blockDate === selectedDate
  );

  const allSlots = [...MORNING_SLOTS, ...EVENING_SLOTS];
  const bookedCount = docAppointments.length;
  const availableCount = Math.max(0, allSlots.length - bookedCount - docBlocks.length);
  const utilization = Math.round((bookedCount / allSlots.length) * 100);

  const branchTodayApts = scoped.appointments.filter((a) => a.slotDate === selectedDate);
  const cancellationsToday = branchTodayApts.filter((a) => a.status === 'cancelled').length;
  const noShowsToday = branchTodayApts.filter((a) => a.status === 'no_show').length;

  const patSearchMatches = useMemo(() => {
    const q = patientQuery.trim().toLowerCase();
    if (!q || selectedPatientId) return [];
    return scoped.patients.filter((p) => p.fullName.toLowerCase().includes(q) || p.mobile.includes(q) || p.pid.toLowerCase().includes(q)).slice(0, 5);
  }, [patientQuery, selectedPatientId, scoped.patients]);

  const shiftDate = (delta: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + delta);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) {
      notify('Please select or create a Patient first.');
      return;
    }
    const res = await bookAppointment({
      branchId: activeBranchId,
      patientId: selectedPatientId,
      departmentId: selectedDoc.departmentId || 'dept-skin',
      doctorId: selectedDoctorId,
      slotDate: selectedDate,
      session,
      slotTime,
      visitType,
      notes,
    });
    if (!res.ok && res.error) {
      notify(res.error);
      return;
    }
    setSelectedPatientId('');
    setPatientQuery('');
    setNotes('');
  };

  const handleCheckIn = (aptId: string) => {
    navigate('/op-registration', { state: { checkinAppointmentId: aptId } });
  };

  const renderSlotRow = (time: string, sess: 'morning' | 'evening') => {
    const apt = docAppointments.find((a) => a.slotTime === time);
    const blk = docBlocks.find((b) => b.slotTime === time || b.slotTime === 'ALL_DAY');
    const pat = apt ? db.patients.find((p) => p.id === apt.patientId) : null;
    const slotList = sess === 'morning' ? MORNING_SLOTS : EVENING_SLOTS;
    const isWalkInReserved = slotList.indexOf(time) >= slotList.length - 2;

    return (
      <div
        key={time}
        className={`flex items-center justify-between px-3 py-1.5 rounded-lg border text-xs ${
          blk
            ? 'bg-rose-50/70 border-rose-200'
            : apt
            ? 'bg-violet-50/60 border-violet-200'
            : isWalkInReserved
            ? 'bg-amber-50/50 border-amber-200'
            : 'bg-white border-slate-100 hover:border-blue-200'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono font-semibold text-slate-600 w-16 shrink-0">{time}</span>
          {blk ? (
            <span className="text-rose-700 font-semibold truncate">{blk.blockType}: {blk.reason}</span>
          ) : apt && pat ? (
            <span className="font-semibold text-slate-900 truncate">
              {apt.aptCode} — {pat.fullName}
              {apt.notes && <span className="text-slate-500 font-normal"> ({apt.notes})</span>}
            </span>
          ) : isWalkInReserved ? (
            <span className="text-amber-700 font-semibold">Walk-in Reserved</span>
          ) : (
            <span className="text-slate-400">Available</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {blk ? (
            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold text-[11px]">{blk.blockType}</span>
          ) : apt ? (
            <>
              <span
                className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                  apt.status === 'checked_in'
                    ? 'bg-emerald-100 text-emerald-800'
                    : apt.status === 'no_show'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-violet-100 text-violet-800'
                }`}
              >
                {apt.status === 'checked_in' ? 'Checked In' : apt.status === 'no_show' ? 'No-Show' : 'Booked'}
              </span>
              {apt.status === 'booked' && (
                <>
                  <button
                    onClick={() => handleCheckIn(apt.id)}
                    className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
                    title="Send to OP Registration & Generate Token"
                  >
                    <Ticket className="w-3 h-3" /> Check-in
                  </button>
                  <button
                    onClick={() => markAppointmentNoShow(apt.id)}
                    className="px-1.5 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] cursor-pointer"
                    title="Mark as No-Show & create rebook task"
                  >
                    No-Show
                  </button>
                  <button
                    onClick={() => cancelAppointment(apt.id, 'Cancelled from calendar')}
                    className="px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              )}
            </>
          ) : isWalkInReserved ? (
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">Walk-in Only</span>
          ) : (
            <button
              onClick={() => {
                setSession(sess);
                setSlotTime(time);
              }}
              className={`px-2.5 py-0.5 rounded border font-semibold text-[11px] cursor-pointer ${
                slotTime === time && session === sess
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
              }`}
            >
              + Book
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <AppShell
      title="Doctor Calendar – Appointment Booking"
      subtitle="Book, reschedule, check-in or manage doctor slot availability"
    >
      <div className="space-y-4">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-blue-800">Today's Bookings</div>
            <div className="text-2xl font-extrabold text-blue-950">{branchTodayApts.filter((a) => a.status !== 'cancelled').length}</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-emerald-800">Available Slots ({selectedDoc?.fullName.split(' ')[1]})</div>
            <div className="text-2xl font-extrabold text-emerald-950">{availableCount}</div>
          </div>
          <div className="bg-violet-50 border border-violet-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-violet-800">Upcoming (All Dates)</div>
            <div className="text-2xl font-extrabold text-violet-950">{db.appointments.filter((a) => a.branchId === activeBranchId && a.status === 'booked').length}</div>
          </div>
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-rose-800">Cancellations Today</div>
            <div className="text-2xl font-extrabold text-rose-950">{cancellationsToday}</div>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-amber-800">No-shows Today</div>
            <div className="text-2xl font-extrabold text-amber-950">{noShowsToday}</div>
          </div>
        </div>

        {/* Main 3-Column Calendar Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 3 Cols: Find & Select Doctor */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-800">Find &amp; Select Doctor</h2>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Departments</option>
              {db.departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Search doctor..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>

            <div className="space-y-2">
              {filteredDoctors.map((doc) => {
                const dept = db.departments.find((dp) => dp.id === doc.departmentId);
                const active = doc.id === selectedDoctorId;
                const duty = (db.doctorDutyStatus || {})[doc.id] || 'Available';
                return (
                  <div
                    key={doc.id}
                    onClick={() => setSelectedDoctorId(doc.id)}
                    className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer ${
                      active ? 'bg-blue-50 border-blue-400' : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{doc.fullName}</div>
                      <div className="text-[11px] text-slate-500 truncate">{dept?.name}</div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleDoctorDuty(doc.id);
                      }}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 cursor-pointer ${
                        duty === 'Break' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                      title="Click to toggle Available / Break"
                    >
                      {duty}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center 6 Cols: Slots Grid */}
          <div className="lg:col-span-6 space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              {/* View Mode + Date Nav */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs font-semibold">
                  {(['Day', 'Week', 'Month'] as const).map((vm) => (
                    <button
                      key={vm}
                      onClick={() => setViewMode(vm)}
                      className={`px-3 py-1.5 cursor-pointer ${viewMode === vm ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600'}`}
                    >
                      {vm}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => shiftDate(-1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"><ChevronLeft className="w-4 h-4" /></button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold"
                  />
                  <button onClick={() => shiftDate(1)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"><ChevronRight className="w-4 h-4" /></button>
                  <button
                    onClick={() => setShowBlockModal(true)}
                    className="ml-2 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Lock className="w-3 h-3" /> Block / Leave
                  </button>
                </div>
              </div>

              {/* Doctor Hours Banner */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{selectedDoc?.fullName}</div>
                  <div className="text-slate-500">{selectedDeptName}</div>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <span className="px-2 py-1 rounded bg-white border border-slate-200">09:00 AM – 01:00 PM, 04:00 PM – 08:00 PM</span>
                  <span className="px-2 py-1 rounded bg-white border border-slate-200">Slot: 15 min</span>
                </div>
              </div>

              {viewMode === 'Day' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 mb-2">
                      <Sun className="w-4 h-4" /> Morning Session (09:00 AM – 01:00 PM)
                    </div>
                    <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
                      {MORNING_SLOTS.map((s) => renderSlotRow(s, 'morning'))}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 mb-2">
                      <Moon className="w-4 h-4" /> Evening Session (04:00 PM – 08:00 PM)
                    </div>
                    <div className="space-y-1.5 max-h-96 overflow-y-auto pr-1">
                      {EVENING_SLOTS.map((s) => renderSlotRow(s, 'evening'))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="font-bold text-sm text-slate-800 mb-2">{viewMode} Overview — {selectedDoc?.fullName}</div>
                  <p className="mb-3">
                    Total active appointments scheduled for {selectedDoc?.fullName}:{' '}
                    <strong>{db.appointments.filter((a) => a.doctorId === selectedDoctorId && a.status !== 'cancelled').length}</strong>
                  </p>
                  <button onClick={() => setViewMode('Day')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">
                    Switch to Day Slot Grid
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Utilization & Legend */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between text-xs">
                <div><div className="text-slate-500">Total Slots</div><div className="font-bold text-lg">{allSlots.length}</div></div>
                <div><div className="text-slate-500">Booked</div><div className="font-bold text-lg text-violet-700">{bookedCount}</div></div>
                <div><div className="text-slate-500">Available</div><div className="font-bold text-lg text-emerald-700">{availableCount}</div></div>
                <div><div className="text-slate-500">Utilization</div><div className="font-bold text-lg text-blue-700">{utilization}%</div></div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-around text-[11px] font-semibold">
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded border border-slate-300 bg-white inline-block" /> Available</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-violet-200 inline-block" /> Booked</span>
                <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-200 inline-block" /> Blocked / Leave</span>
              </div>
            </div>
          </div>

          {/* Right 3 Cols: Book Appointment Form */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 h-fit">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 mb-3 pb-2 border-b">
              <CalIcon className="w-4 h-4 text-blue-600" />
              <span>Book Appointment</span>
            </div>

            <form onSubmit={handleBook} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Patient *</label>
                <div className="flex gap-1.5">
                  <input
                    value={patientQuery}
                    onChange={(e) => {
                      setPatientQuery(e.target.value);
                      setSelectedPatientId('');
                    }}
                    placeholder="Search Name / Mobile / PID"
                    className="flex-1 px-2.5 py-2 rounded-lg border border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPat(true)}
                    className="px-2.5 py-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> New
                  </button>
                </div>
                {patSearchMatches.length > 0 && (
                  <div className="mt-1 border rounded-lg divide-y bg-white shadow">
                    {patSearchMatches.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedPatientId(p.id);
                          setPatientQuery(`${p.fullName} (${p.mobile})`);
                        }}
                        className="w-full text-left px-2.5 py-1.5 hover:bg-blue-50"
                      >
                        <strong>{p.fullName}</strong> • {p.mobile}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Doctor *</label>
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>{d.fullName}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date *</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Session *</label>
                <div className="space-y-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={session === 'morning'} onChange={() => { setSession('morning'); setSlotTime(MORNING_SLOTS[0]); }} />
                    Morning (09:00 AM – 01:00 PM)
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={session === 'evening'} onChange={() => { setSession('evening'); setSlotTime(EVENING_SLOTS[0]); }} />
                    Evening (04:00 PM – 08:00 PM)
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Time Slot *</label>
                <select
                  value={slotTime}
                  onChange={(e) => setSlotTime(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {(session === 'morning' ? MORNING_SLOTS.slice(0, -2) : EVENING_SLOTS.slice(0, -2)).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Visit Type *</label>
                <select
                  value={visitType}
                  onChange={(e) => setVisitType(e.target.value as VisitType | 'Follow-up' | 'Procedure')}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {['New Visit', 'Revisit', 'Renewal', 'Follow-up', 'Procedure'].map((vt) => (
                    <option key={vt} value={vt}>{vt}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Add remark (e.g., reason, preference)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer">
                  Book Appointment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPatientId('');
                    setPatientQuery('');
                    setNotes('');
                  }}
                  className="px-3 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-700"
                >
                  Clear
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Quick New Patient Modal */}
      {showNewPat && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-sm">Quick New Patient</h3>
              <button onClick={() => setShowNewPat(false)}><X className="w-4 h-4" /></button>
            </div>
            <input value={npName} onChange={(e) => setNpName(e.target.value)} placeholder="Full Name *" className="w-full px-3 py-2 border rounded-lg" />
            <input value={npMobile} maxLength={10} onChange={(e) => setNpMobile(e.target.value.replace(/\D/g, ''))} placeholder="10-digit Mobile *" className="w-full px-3 py-2 border rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={npAge} onChange={(e) => setNpAge(e.target.value)} placeholder="Age" className="px-3 py-2 border rounded-lg" />
              <select value={npSex} onChange={(e) => setNpSex(e.target.value as SexType)} className="px-3 py-2 border rounded-lg bg-white">
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <input value={npPlace} onChange={(e) => setNpPlace(e.target.value)} placeholder="Place" className="w-full px-3 py-2 border rounded-lg" />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  if (!npName || npMobile.length !== 10) return notify('Enter valid Name & 10-digit Mobile.');
                  void (async () => {
                    const created = await quickCreatePatient(npName, npMobile, Number(npAge) || 30, npSex, npPlace);
                    setSelectedPatientId(created.id);
                    setPatientQuery(`${created.fullName} (${created.mobile})`);
                    setShowNewPat(false);
                  })();
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold"
              >
                Save &amp; Select
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block / Leave Modal */}
      {showBlockModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-sm">Block Slot / Mark Doctor Leave</h3>
              <button onClick={() => setShowBlockModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block font-semibold mb-1">Type</label>
              <select value={blockType} onChange={(e) => setBlockType(e.target.value as 'Blocked' | 'Leave / Unavailable')} className="w-full px-3 py-2 border rounded-lg bg-white">
                <option value="Blocked">Blocked (Single Slot)</option>
                <option value="Leave / Unavailable">Leave / Unavailable (Full Day)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Reason</label>
              <input value={blockReason} onChange={(e) => setBlockReason(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  blockDoctorSlots(
                    selectedDoctorId,
                    selectedDate,
                    blockType === 'Leave / Unavailable' ? 'ALL_DAY' : slotTime,
                    blockType,
                    blockReason
                  );
                  setShowBlockModal(false);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white font-bold"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
