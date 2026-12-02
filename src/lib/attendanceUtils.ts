import { AttendanceRecord, AttendanceStatus } from './types';

/**
 * Returns local calendar date string in YYYY-MM-DD format.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns local year-month string in YYYY-MM format.
 */
export function getLocalYearMonth(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Returns current local time formatted in 12-hour AM/PM format (e.g., "11:15 AM").
 */
export function getCurrentFormattedTime(date: Date = new Date()): string {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

/**
 * Returns current local time in HH:MM 24-hour format for HTML <input type="time">.
 */
export function getCurrentTimeInputValue(date: Date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Converts HTML time input ("14:30") to display time ("02:30 PM").
 */
export function formatTimeInputTo12Hour(time24?: string): string {
  if (!time24) return '';
  if (time24.toUpperCase().includes('AM') || time24.toUpperCase().includes('PM')) {
    return time24;
  }
  const parts = time24.split(':');
  if (parts.length < 2) return time24;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Converts a stored time ("02:30 PM" or "14:30") into "HH:MM" for HTML <input type="time">.
 */
export function formatTimeTo24HourInput(timeStr?: string): string {
  if (!timeStr) return '';
  const match12 = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = match12[2];
    const period = match12[3].toUpperCase();
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  const match24 = timeStr.trim().match(/^(\d{1,2}):(\d{2})/);
  if (match24) {
    return `${match24[1].padStart(2, '0')}:${match24[2]}`;
  }
  return '';
}

/**
 * Resolves displayable check-in time from a record, falling back to createdAt if checkInTime wasn't set.
 */
export function getDisplayCheckInTime(rec: AttendanceRecord): string | null {
  if (rec.checkInTime) return rec.checkInTime;
  if (rec.status === 'ABSENT' || rec.status === 'PRE_APPLIED_LEAVE') return null;
  if (rec.createdAt) {
    const parsed = new Date(rec.createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return getCurrentFormattedTime(parsed);
    }
  }
  return null;
}

export const ATTENDANCE_STATUS_META: Record<
  AttendanceStatus,
  { label: string; shortLabel: string; badgeClass: string; cellClass: string; dotClass: string }
> = {
  PRESENT: {
    label: 'Present',
    shortLabel: 'P',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    cellClass: 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100/70',
    dotClass: 'bg-emerald-500'
  },
  HALF_DAY: {
    label: 'Half Day',
    shortLabel: 'HD',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    cellClass: 'bg-amber-50 border-amber-200 hover:bg-amber-100/70',
    dotClass: 'bg-amber-500'
  },
  ABSENT: {
    label: 'Absent',
    shortLabel: 'A',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    cellClass: 'bg-rose-50 border-rose-200 hover:bg-rose-100/70',
    dotClass: 'bg-rose-500'
  },
  PRE_APPLIED_LEAVE: {
    label: 'Approved Leave',
    shortLabel: 'L',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    cellClass: 'bg-blue-50 border-blue-200 hover:bg-blue-100/70',
    dotClass: 'bg-blue-500'
  }
};
