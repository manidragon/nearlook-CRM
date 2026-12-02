'use client';

import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  BarChart3
} from 'lucide-react';
import { AttendanceRecord, HolidayItem, StaffMember } from '@/lib/types';
import {
  ATTENDANCE_STATUS_META,
  getDisplayCheckInTime,
  getLocalDateString,
  getLocalYearMonth
} from '@/lib/attendanceUtils';

interface AttendanceChartViewProps {
  records: AttendanceRecord[];
  holidays?: HolidayItem[];
  staffList?: StaffMember[];
  selectedStaffId?: string;
  onSelectStaffId?: (staffId: string) => void;
  title?: string;
  subtitle?: string;
  onQuickMarkDate?: (dateStr: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export default function AttendanceChartView({
  records,
  holidays = [],
  staffList,
  selectedStaffId,
  onSelectStaffId,
  title = 'Monthly Attendance Chart & Calendar',
  subtitle = 'Interactive monthly calendar breakdown of Present, Half Day, Leave, and Absent records with check-in times.',
  onQuickMarkDate
}: AttendanceChartViewProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getLocalYearMonth());
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString());

  const [yearNum, monthNum] = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    return [y || new Date().getFullYear(), m || new Date().getMonth() + 1];
  }, [selectedMonth]);

  const shiftMonth = (delta: number) => {
    const d = new Date(yearNum, monthNum - 1 + delta, 1);
    const nextYm = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setSelectedMonth(nextYm);
    setSelectedDate(`${nextYm}-01`);
  };

  // Filter records by selected staff (if applicable) and selected month
  const scopedRecords = useMemo(() => {
    if (!selectedStaffId || selectedStaffId === 'ALL') return records;
    return records.filter(r => r.staffId === selectedStaffId);
  }, [records, selectedStaffId]);

  const monthRecords = useMemo(() => {
    return scopedRecords
      .filter(r => r.date && r.date.startsWith(selectedMonth))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [scopedRecords, selectedMonth]);

  // Index records by date for fast calendar cell lookup
  const recordsByDate = useMemo(() => {
    const map: Record<string, AttendanceRecord[]> = {};
    for (const rec of monthRecords) {
      if (!map[rec.date]) map[rec.date] = [];
      map[rec.date].push(rec);
    }
    return map;
  }, [monthRecords]);

  const holidaysByDate = useMemo(() => {
    const map: Record<string, HolidayItem> = {};
    for (const h of holidays) {
      map[h.date] = h;
    }
    return map;
  }, [holidays]);

  // Monthly statistics
  const stats = useMemo(() => {
    const present = monthRecords.filter(r => r.status === 'PRESENT').length;
    const halfDay = monthRecords.filter(r => r.status === 'HALF_DAY').length;
    const absent = monthRecords.filter(r => r.status === 'ABSENT').length;
    const leave = monthRecords.filter(r => r.status === 'PRE_APPLIED_LEAVE').length;
    const total = monthRecords.length;
    const effectivePresent = present + halfDay * 0.5;
    const attendanceRate = total > 0 ? Math.round((effectivePresent / total) * 100) : 0;

    return { present, halfDay, absent, leave, total, attendanceRate };
  }, [monthRecords]);

  // Build calendar cells for selectedMonth
  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(yearNum, monthNum - 1, 1).getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
    const cells: Array<{ day: number | null; dateStr: string | null }> = [];

    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null, dateStr: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${yearNum}-${String(monthNum).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({ day, dateStr });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, dateStr: null });
    }
    return cells;
  }, [yearNum, monthNum]);

  const todayStr = getLocalDateString();
  const selectedDayRecords = recordsByDate[selectedDate] || [];
  const selectedHoliday = holidaysByDate[selectedDate];

  const isAllTeamMode = selectedStaffId === 'ALL';

  return (
    <div className="space-y-5">
      {/* Header & Month Selector Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-600" />
            <h2 className="text-base font-black text-slate-900">{title}</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {staffList && staffList.length > 0 && onSelectStaffId && (
            <select
              value={selectedStaffId || 'ALL'}
              onChange={(e) => onSelectStaffId(e.target.value)}
              aria-label="Filter attendance by staff member"
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="ALL">All Staff Members</option>
              {staffList.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.userId})
                </option>
              ))}
            </select>
          )}

          {/* Month Switcher Controls */}
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1.5 hover:bg-white rounded-lg text-slate-700 transition shadow-2xs"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedMonth(e.target.value);
                  setSelectedDate(`${e.target.value}-01`);
                }
              }}
              aria-label="Select Month"
              className="bg-transparent px-2 py-1 text-xs font-black text-slate-900 focus:outline-none cursor-pointer"
            />

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1.5 hover:bg-white rounded-lg text-slate-700 transition shadow-2xs"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const currentYm = getLocalYearMonth();
              setSelectedMonth(currentYm);
              setSelectedDate(getLocalDateString());
            }}
            className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition"
          >
            This Month
          </button>
        </div>
      </div>

      {/* Monthly KPI Summary Cards + Stacked Attendance Chart Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              {MONTH_NAMES[monthNum - 1]} {yearNum} Overview
            </span>
            <h3 className="text-sm font-black text-slate-900 mt-0.5">
              Monthly Attendance Breakdown ({stats.total} {stats.total === 1 ? 'Entry' : 'Entries'})
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-semibold">Attendance Score:</span>
            <span className={`px-3 py-1 rounded-full text-xs font-black border ${
              stats.attendanceRate >= 85
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : stats.attendanceRate >= 60
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}>
              {stats.attendanceRate}%
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-emerald-700 uppercase block">Present</span>
              <span className="text-2xl font-black text-emerald-900">{stats.present}</span>
            </div>
            <CheckCircle2 className="w-6 h-6 text-emerald-600/80" />
          </div>

          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-amber-700 uppercase block">Half Day</span>
              <span className="text-2xl font-black text-amber-900">{stats.halfDay}</span>
            </div>
            <Clock className="w-6 h-6 text-amber-600/80" />
          </div>

          <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-rose-700 uppercase block">Absent</span>
              <span className="text-2xl font-black text-rose-900">{stats.absent}</span>
            </div>
            <XCircle className="w-6 h-6 text-rose-600/80" />
          </div>

          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-blue-700 uppercase block">Approved Leave</span>
              <span className="text-2xl font-black text-blue-900">{stats.leave}</span>
            </div>
            <AlertCircle className="w-6 h-6 text-blue-600/80" />
          </div>
        </div>

        {/* Visual Proportion Bar Chart */}
        {stats.total > 0 && (
          <div className="space-y-1.5">
            <div className="h-3 w-full rounded-full overflow-hidden bg-slate-100 flex">
              {stats.present > 0 && (
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${(stats.present / stats.total) * 100}%` }}
                  title={`Present: ${stats.present}`}
                />
              )}
              {stats.halfDay > 0 && (
                <div
                  className="bg-amber-400 h-full transition-all"
                  style={{ width: `${(stats.halfDay / stats.total) * 100}%` }}
                  title={`Half Day: ${stats.halfDay}`}
                />
              )}
              {stats.leave > 0 && (
                <div
                  className="bg-blue-500 h-full transition-all"
                  style={{ width: `${(stats.leave / stats.total) * 100}%` }}
                  title={`Approved Leave: ${stats.leave}`}
                />
              )}
              {stats.absent > 0 && (
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{ width: `${(stats.absent / stats.total) * 100}%` }}
                  title={`Absent: ${stats.absent}`}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />Present ({stats.present})</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" />Half Day ({stats.halfDay})</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500" />Approved Leave ({stats.leave})</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" />Absent ({stats.absent})</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Calendar Grid + Selected Date Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-amber-600" />
              <span>{MONTH_NAMES[monthNum - 1]} {yearNum} Calendar</span>
            </h3>
            <span className="text-[11px] text-slate-400 font-semibold">Click any date to inspect details</span>
          </div>

          <div className="grid grid-cols-7 gap-2 mb-2">
            {WEEKDAYS.map(day => (
              <div key={day} className="text-center text-[11px] font-extrabold uppercase tracking-wider text-slate-400 py-1">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-2">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.dateStr) {
                return <div key={`empty-${idx}`} className="h-24 rounded-xl bg-slate-50/50 border border-slate-100/80" />;
              }

              const dayRecs = recordsByDate[cell.dateStr] || [];
              const holiday = holidaysByDate[cell.dateStr];
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDate;
              const primaryRec = dayRecs[0];
              const meta = primaryRec ? ATTENDANCE_STATUS_META[primaryRec.status] : null;
              const checkIn = primaryRec && !isAllTeamMode ? getDisplayCheckInTime(primaryRec) : null;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr!)}
                  className={`h-24 p-2 rounded-xl border text-left flex flex-col justify-between transition cursor-pointer ${
                    !isAllTeamMode && meta
                      ? meta.cellClass
                      : dayRecs.length > 0
                      ? 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      : 'bg-white border-slate-200/80 hover:bg-slate-50'
                  } ${isSelected ? 'ring-2 ring-slate-900 shadow-sm' : isToday ? 'ring-2 ring-amber-400' : ''}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className={`text-xs font-black ${
                      isToday
                        ? 'px-1.5 py-0.5 rounded-md bg-amber-500 text-slate-950'
                        : 'text-slate-800'
                    }`}>
                      {cell.day}
                    </span>
                    {holiday && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 truncate max-w-[60px]" title={holiday.name}>
                        Holiday
                      </span>
                    )}
                  </div>

                  {dayRecs.length === 0 ? (
                    <span className="text-[10px] text-slate-300 font-medium">—</span>
                  ) : isAllTeamMode ? (
                    <div className="space-y-0.5 w-full">
                      <div className="flex flex-wrap gap-1">
                        {dayRecs.filter(r => r.status === 'PRESENT').length > 0 && (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            {dayRecs.filter(r => r.status === 'PRESENT').length}P
                          </span>
                        )}
                        {dayRecs.filter(r => r.status === 'HALF_DAY').length > 0 && (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-100 text-amber-800">
                            {dayRecs.filter(r => r.status === 'HALF_DAY').length}HD
                          </span>
                        )}
                        {dayRecs.filter(r => r.status === 'ABSENT').length > 0 && (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-rose-100 text-rose-800">
                            {dayRecs.filter(r => r.status === 'ABSENT').length}A
                          </span>
                        )}
                        {dayRecs.filter(r => r.status === 'PRE_APPLIED_LEAVE').length > 0 && (
                          <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-blue-100 text-blue-800">
                            {dayRecs.filter(r => r.status === 'PRE_APPLIED_LEAVE').length}L
                          </span>
                        )}
                      </div>
                      <span className="text-[9px] text-slate-500 block font-semibold truncate">
                        {dayRecs.length} logged
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-0.5 w-full">
                      <span className={`inline-block text-[9px] font-extrabold px-1.5 py-0.5 rounded border ${meta?.badgeClass}`}>
                        {meta?.label}
                      </span>
                      {checkIn && (
                        <span className="block text-[9px] font-mono font-bold text-slate-700 truncate">
                          In: {checkIn}
                        </span>
                      )}
                      {primaryRec.checkOutTime && (
                        <span className="block text-[9px] font-mono text-slate-500 truncate">
                          Out: {primaryRec.checkOutTime}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Details Panel */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Selected Date</span>
                <h3 className="text-base font-black text-slate-900 font-mono">{selectedDate}</h3>
                <p className="text-[11px] text-slate-500">
                  {new Date(`${selectedDate}T00:00:00`).toLocaleDateString('en-US', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                  })}
                </p>
              </div>
              {onQuickMarkDate && selectedDate.startsWith(selectedMonth) && (
                <button
                  type="button"
                  onClick={() => onQuickMarkDate(selectedDate)}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition"
                >
                  Mark / Edit
                </button>
              )}
            </div>

            {selectedHoliday && (
              <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-xs text-purple-900 font-bold">
                Holiday: {selectedHoliday.name}
              </div>
            )}

            {selectedDayRecords.length === 0 ? (
              <div className="p-6 text-center bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-400">
                No attendance marked for {selectedDate}.
              </div>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {selectedDayRecords.map(rec => {
                  const meta = ATTENDANCE_STATUS_META[rec.status];
                  const checkIn = getDisplayCheckInTime(rec);
                  return (
                    <div key={rec.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-slate-900">
                          {rec.staffName || 'Staff Member'}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-3 text-[11px] font-mono text-slate-700">
                        {checkIn && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                            In: <strong>{checkIn}</strong>
                          </span>
                        )}
                        {rec.checkOutTime && (
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                            Out: <strong>{rec.checkOutTime}</strong>
                          </span>
                        )}
                      </div>

                      {rec.reason && (
                        <p className="text-[11px] text-slate-600">{rec.reason}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Monthly Attendance Detailed Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-black text-sm text-slate-900">
              {MONTH_NAMES[monthNum - 1]} {yearNum} — Detailed Attendance Register
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              All marked attendance entries, check-in/out times, and status details for the selected month.
            </p>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
            {monthRecords.length} {monthRecords.length === 1 ? 'Record' : 'Records'}
          </span>
        </div>

        {monthRecords.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No attendance records found for {MONTH_NAMES[monthNum - 1]} {yearNum}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold text-[11px]">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  {isAllTeamMode && <th className="py-3 px-4">Staff Member</th>}
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Check-In Time</th>
                  <th className="py-3 px-4">Check-Out Time</th>
                  <th className="py-3 px-4">Notes / Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthRecords.map(rec => {
                  const meta = ATTENDANCE_STATUS_META[rec.status];
                  const checkIn = getDisplayCheckInTime(rec);
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {rec.date}
                        <span className="block text-[10px] font-sans font-normal text-slate-400">
                          {new Date(`${rec.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' })}
                        </span>
                      </td>
                      {isAllTeamMode && (
                        <td className="py-3 px-4 font-bold text-slate-800">
                          {rec.staffName || rec.staffId}
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-800 font-semibold">
                        {checkIn || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {rec.checkOutTime || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {rec.reason || 'Regular workday'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
