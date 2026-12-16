import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { calculateAgeFromDob } from '../lib/ageUtils';

function isoToDisplay(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d} / ${m} / ${y}`;
}

interface DobCalendarPickerProps {
  value: string; // ISO YYYY-MM-DD
  onChange: (isoDate: string) => void;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950];

export const DobCalendarPicker: React.FC<DobCalendarPickerProps> = ({ value, onChange }) => {
  const today = useMemo(() => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return t;
  }, []);
  const currentYear = today.getFullYear();

  const [open, setOpen] = useState(false);
  const [typedText, setTypedText] = useState(() => isoToDisplay(value));

  const parsedSelected = useMemo(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [value]);

  const [viewYear, setViewYear] = useState(() => parsedSelected?.getFullYear() ?? currentYear - 30);
  const [viewMonth, setViewMonth] = useState(() => parsedSelected?.getMonth() ?? today.getMonth());

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTypedText(isoToDisplay(value));
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m] = value.split('-').map(Number);
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleMaskedInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)} / ${digits.slice(2, 4)} / ${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)} / ${digits.slice(2)}`;
    }
    setTypedText(formatted);

    if (digits.length === 8) {
      const dd = Number(digits.slice(0, 2));
      const mm = Number(digits.slice(2, 4));
      const yyyy = Number(digits.slice(4, 8));
      const candidate = new Date(yyyy, mm - 1, dd);
      if (
        yyyy >= 1900 &&
        yyyy <= currentYear &&
        candidate.getFullYear() === yyyy &&
        candidate.getMonth() === mm - 1 &&
        candidate.getDate() === dd &&
        candidate <= today
      ) {
        const iso = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        onChange(iso);
      }
    } else if (digits.length === 0) {
      onChange('');
    }
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    if (d.getFullYear() > currentYear || (d.getFullYear() === currentYear && d.getMonth() > today.getMonth())) {
      return;
    }
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const selectDay = (day: number) => {
    const d = new Date(viewYear, viewMonth, day);
    if (d > today) return;
    const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    onChange(iso);
    setOpen(false);
  };

  const agePreview = calculateAgeFromDob(value);
  const yearOptions = useMemo(() => {
    const arr: number[] = [];
    for (let y = currentYear; y >= 1905; y--) arr.push(y);
    return arr;
  }, [currentYear]);

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center rounded-xl border border-[#DFD1BC] bg-white focus-within:ring-2 focus-within:ring-[#8B5A2B] focus-within:border-[#8B5A2B] overflow-hidden">
        <input
          type="text"
          inputMode="numeric"
          value={typedText}
          onChange={(e) => handleMaskedInput(e.target.value)}
          placeholder="DD / MM / YYYY"
          className="w-full px-3 py-2 text-sm text-[#24160C] font-medium focus:outline-none bg-transparent"
        />
        {typedText && (
          <button
            type="button"
            onClick={() => {
              setTypedText('');
              onChange('');
            }}
            className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
            title="Clear DOB"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`px-3 py-2 border-l border-[#EDE4D6] transition-colors cursor-pointer ${
            open ? 'bg-[#8B5A2B] text-white' : 'bg-[#FAF4EA] text-[#6E451E] hover:bg-[#F3E7D4]'
          }`}
          title="Open DOB Calendar Picker"
        >
          <Calendar className="w-4 h-4" />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 mt-2 w-[min(310px,calc(100vw-2rem))] bg-white rounded-2xl shadow-2xl border border-[#E2D2BC] p-3.5 z-50 text-xs">
          {/* Quick Decade Pills */}
          <div className="flex flex-wrap gap-1 mb-2.5">
            {DECADES.filter((dec) => dec <= currentYear).map((dec) => {
              const activeDec = Math.floor(viewYear / 10) * 10 === dec;
              return (
                <button
                  key={dec}
                  type="button"
                  onClick={() => setViewYear(Math.min(currentYear, dec + 5))}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                    activeDec
                      ? 'bg-[#F5B461] text-white'
                      : 'bg-[#FAF4EA] text-[#6E451E] hover:bg-[#EFE2CE]'
                  }`}
                >
                  {dec}s
                </button>
              );
            })}
          </div>

          {/* Month + Year Header */}
          <div className="flex items-center justify-between gap-1.5 pb-2.5 mb-2 border-b border-[#EFE6D8]">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 rounded-lg border border-[#E9DFCE] hover:bg-[#FAF4EA] text-[#5C3A1B] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex items-center gap-1.5 flex-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="flex-1 px-2 py-1 rounded-lg border border-[#DFD1BC] bg-[#FAF7F2] font-bold text-[#24160C] focus:outline-none"
              >
                {MONTHS.map((m, idx) => (
                  <option
                    key={m}
                    value={idx}
                    disabled={viewYear === currentYear && idx > today.getMonth()}
                  >
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => {
                  const yr = Number(e.target.value);
                  setViewYear(yr);
                  if (yr === currentYear && viewMonth > today.getMonth()) {
                    setViewMonth(today.getMonth());
                  }
                }}
                className="w-20 px-2 py-1 rounded-lg border border-[#DFD1BC] bg-[#FAF7F2] font-bold text-[#24160C] focus:outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 rounded-lg border border-[#E9DFCE] hover:bg-[#FAF4EA] text-[#5C3A1B] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 text-center text-[10px] font-bold text-[#8B5A2B] mb-1">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((wd) => (
              <div key={wd} className="py-1">{wd}</div>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({ length: firstWeekday }).map((_, idx) => (
              <div key={`empty-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const cellDate = new Date(viewYear, viewMonth, day);
              const isFuture = cellDate > today;
              const isSelected =
                parsedSelected &&
                parsedSelected.getFullYear() === viewYear &&
                parsedSelected.getMonth() === viewMonth &&
                parsedSelected.getDate() === day;
              const isToday =
                today.getFullYear() === viewYear &&
                today.getMonth() === viewMonth &&
                today.getDate() === day;

              return (
                <button
                  key={day}
                  type="button"
                  disabled={isFuture}
                  onClick={() => selectDay(day)}
                  className={`h-8 rounded-lg font-semibold transition-all ${
                    isFuture
                      ? 'text-slate-300 cursor-not-allowed'
                      : isSelected
                      ? 'bg-[#8B5A2B] text-white font-bold shadow-xs cursor-pointer'
                      : isToday
                      ? 'border border-[#F5B461] bg-[#FFF7EA] text-[#8B5A2B] cursor-pointer'
                      : 'text-[#24160C] hover:bg-[#FAF4EA] cursor-pointer'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Live Calculated Age Footer */}
          <div className="mt-3 pt-2.5 border-t border-[#EFE6D8] flex items-center justify-between gap-2">
            <div className="text-[11px] font-semibold text-[#5C3A1B]">
              {agePreview ? (
                <span>
                  Age: <strong className="text-[#8B5A2B]">{agePreview.summary}</strong>
                </span>
              ) : (
                <span className="text-slate-400">Pick a birth date</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-3 py-1 rounded-full bg-[#F5B461] hover:bg-[#EDA64B] text-white font-bold text-[11px] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
