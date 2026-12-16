import type { AgeUnit } from '../types/clinic';

export interface CalculatedAgeResult {
  value: number;
  unit: AgeUnit;
  years: number;
  months: number;
  days: number;
  summary: string;
}

/**
 * Computes exact calendar age (years, months, days) from an ISO YYYY-MM-DD DOB.
 */
export function calculateAgeFromDob(dobIso: string): CalculatedAgeResult | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobIso)) return null;
  const [y, m, d] = dobIso.split('-').map(Number);
  const birth = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (isNaN(birth.getTime()) || birth > today) return null;

  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();
  let days = today.getDate() - birth.getDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  let value = years;
  let unit: AgeUnit = 'Years';
  if (years === 0 && months === 0) {
    value = days;
    unit = 'Days';
  } else if (years === 0) {
    value = months;
    unit = 'Months';
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} yr${years === 1 ? '' : 's'}`);
  if (months > 0) parts.push(`${months} mo${months === 1 ? '' : 's'}`);
  if (years === 0 && days >= 0) parts.push(`${days} day${days === 1 ? '' : 's'}`);

  return {
    value,
    unit,
    years,
    months,
    days,
    summary: parts.join(' ') || '0 days',
  };
}
