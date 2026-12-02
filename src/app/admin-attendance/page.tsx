'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Users,
  XCircle,
  AlertCircle,
  Search,
  Plus,
  Pencil,
  Trash2,
  ShieldCheck,
  Lock,
  BarChart3,
  ClipboardCheck,
  X
} from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { AttendanceRecord, AttendanceStatus, HolidayItem, LeaveApplication, StaffMember } from '@/lib/types';
import AttendanceChartView from '@/components/AttendanceChartView';
import {
  ATTENDANCE_STATUS_META,
  formatTimeInputTo12Hour,
  formatTimeTo24HourInput,
  getCurrentTimeInputValue,
  getDisplayCheckInTime,
  getLocalDateString
} from '@/lib/attendanceUtils';

type AdminTab = 'tracker' | 'calendar' | 'leaves';

export default function AdminAttendanceAndLeavesPage() {
  const { currentStaff, isOwnerOrAdmin } = useAuth();

  const [activeTab, setActiveTabState] = useState<AdminTab>('tracker');
  const setActiveTab = (tab: AdminTab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('nearlook_admin_att_tab', tab);
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState(null, '', url.toString());
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const t = params.get('tab') || sessionStorage.getItem('nearlook_admin_att_tab');
      if (t && ['tracker', 'calendar', 'leaves'].includes(t)) {
        setActiveTabState(t as AdminTab);
      }
    }
  }, []);

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [leaves, setLeaves] = useState<LeaveApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString());
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [calendarStaffId, setCalendarStaffId] = useState<string>('ALL');
  const [leaveFilter, setLeaveFilter] = useState<'PENDING' | 'REVIEWED' | 'ALL'>('PENDING');

  // Log / Edit Attendance Modal
  const [attModal, setAttModal] = useState<{
    mode: 'CREATE' | 'EDIT';
    recordId?: string;
    staffId: string;
    date: string;
    status: AttendanceStatus;
    checkInTime: string;
    checkOutTime: string;
    reason: string;
  } | null>(null);

  // Reject Leave Modal
  const [rejectLeaveModal, setRejectLeaveModal] = useState<LeaveApplication | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAllData = async () => {
    try {
      setLoading(true);
      const [staffRes, attRes, leavesRes] = await Promise.all([
        fetch('/api/staff', { cache: 'no-store' }).then(r => r.json()),
        fetch('/api/attendance', { cache: 'no-store' }).then(r => r.json()),
        fetch('/api/leaves', { cache: 'no-store' }).then(r => r.json())
      ]);

      if (staffRes.success) setStaff(staffRes.data || []);
      if (attRes.success) {
        setAttendanceRecords(attRes.attendance || attRes.data || []);
        setHolidays(attRes.calendar?.holidays || []);
      }
      if (leavesRes.success) setLeaves(leavesRes.data || []);
    } catch (e) {
      console.error('Failed to load admin attendance data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  const todayStr = getLocalDateString();

  const stats = useMemo(() => {
    const todayRecs = attendanceRecords.filter(r => r.date === todayStr);
    const presentToday = todayRecs.filter(r => r.status === 'PRESENT' || r.status === 'HALF_DAY').length;
    const absentToday = todayRecs.filter(r => r.status === 'ABSENT').length;
    const pendingLeaves = leaves.filter(l => l.status === 'PENDING').length;
    return {
      totalStaff: staff.length,
      presentToday,
      absentToday,
      pendingLeaves
    };
  }, [staff, attendanceRecords, leaves, todayStr]);

  const filteredStaffMatrix = useMemo(() => {
    return staff.filter(member => {
      const matchesSearch =
        !searchQuery ||
        member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (member.userId || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        member.role.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      if (statusFilter === 'ALL') return true;
      const rec = attendanceRecords.find(r => r.staffId === member.id && r.date === selectedDate);
      if (statusFilter === 'UNMARKED') return !rec;
      return rec?.status === statusFilter;
    });
  }, [staff, attendanceRecords, selectedDate, searchQuery, statusFilter]);

  const filteredLogs = useMemo(() => {
    return attendanceRecords
      .filter(r => {
        const matchesDate = !selectedDate || r.date === selectedDate;
        const matchesStatus = statusFilter === 'ALL' || statusFilter === 'UNMARKED' || r.status === statusFilter;
        const matchesSearch =
          !searchQuery ||
          (r.staffName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (r.reason || '').toLowerCase().includes(searchQuery.toLowerCase());
        return matchesDate && matchesStatus && matchesSearch;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceRecords, selectedDate, statusFilter, searchQuery]);

  const pendingLeavesList = useMemo(() => leaves.filter(l => l.status === 'PENDING'), [leaves]);
  const reviewedLeavesList = useMemo(() => leaves.filter(l => l.status !== 'PENDING'), [leaves]);
  const displayedLeaves = leaveFilter === 'PENDING' ? pendingLeavesList : leaveFilter === 'REVIEWED' ? reviewedLeavesList : leaves;

  const handleQuickMarkStatus = async (member: StaffMember, status: AttendanceStatus) => {
    try {
      const nowTime =
        status === 'PRESENT' || status === 'HALF_DAY'
          ? new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
          : undefined;
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: member.id,
          date: selectedDate,
          status,
          checkInTime: nowTime,
          reason: `Marked ${status.replace(/_/g, ' ')} by Admin (${currentStaff.name})`
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(`✓ Marked ${member.name} as ${status.replace(/_/g, ' ')} for ${selectedDate}`);
        await loadAllData();
      } else {
        showToast(data.error || 'Failed to update attendance');
      }
    } catch (err) {
      console.error(err);
      showToast('Error updating attendance');
    }
  };

  const handleSaveModalAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attModal) return;

    const isPresentLike = attModal.status === 'PRESENT' || attModal.status === 'HALF_DAY';
    const checkInFormatted = isPresentLike && attModal.checkInTime ? formatTimeInputTo12Hour(attModal.checkInTime) : undefined;
    const checkOutFormatted = isPresentLike && attModal.checkOutTime ? formatTimeInputTo12Hour(attModal.checkOutTime) : undefined;

    try {
      const isEdit = attModal.mode === 'EDIT' && attModal.recordId;
      const res = await fetch('/api/attendance', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? {
                id: attModal.recordId,
                date: attModal.date,
                status: attModal.status,
                checkInTime: checkInFormatted,
                checkOutTime: checkOutFormatted,
                reason: attModal.reason
              }
            : {
                staffId: attModal.staffId,
                date: attModal.date,
                status: attModal.status,
                checkInTime: checkInFormatted,
                checkOutTime: checkOutFormatted,
                reason: attModal.reason || `Logged by Admin (${currentStaff.name})`
              }
        )
      });
      const data = await res.json();
      if (data.success) {
        setAttModal(null);
        showToast('✓ Attendance entry saved.');
        await loadAllData();
      } else {
        showToast(data.error || 'Failed to save attendance');
      }
    } catch (err) {
      console.error(err);
      showToast('Error saving attendance');
    }
  };

  const handleDeleteAttendance = async (record: AttendanceRecord) => {
    if (!confirm(`Delete attendance record for ${record.staffName} on ${record.date}?`)) return;
    try {
      const res = await fetch(`/api/attendance?id=${record.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast('Attendance record moved to Recycle Bin.');
        await loadAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleReviewLeave = async (leave: LeaveApplication, status: 'APPROVED' | 'REJECTED', notes?: string) => {
    try {
      const res = await fetch('/api/leaves', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: leave.id,
          status,
          reviewNotes: notes || (status === 'APPROVED' ? 'Approved by Admin' : 'Rejected by Admin'),
          reviewerStaff: currentStaff
        })
      });
      const data = await res.json();
      if (data.success) {
        showToast(
          status === 'APPROVED'
            ? `✓ Approved leave for ${leave.staffName} & synced attendance.`
            : `✕ Rejected leave request for ${leave.staffName}.`
        );
        setRejectLeaveModal(null);
        setRejectNotes('');
        await loadAllData();
      } else {
        showToast(data.error || 'Failed to update leave status');
      }
    } catch (err) {
      console.error(err);
      showToast('Error reviewing leave application');
    }
  };

  if (!isOwnerOrAdmin) {
    return (
      <div className="p-12 bg-white rounded-3xl border border-slate-200 text-center max-w-lg mx-auto mt-12 shadow-sm">
        <Lock className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h2 className="text-lg font-black text-slate-900">Admin Access Only</h2>
        <p className="text-xs text-slate-500 mt-1">
          Staff attendance tracking and leave approval controls are restricted to Owner / Admin accounts.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-500 font-medium">Loading Staff Attendance & Leave Approvals...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16 animate-fadeIn">
      {toast && (
        <div className="fixed top-5 right-5 z-50 px-4 py-3 bg-emerald-600 text-white text-xs font-bold rounded-2xl shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-amber-300" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-amber-600" />
            <h1 className="text-xl font-black text-slate-900">Admin Staff Attendance & Leave Approvals</h1>
            <span className="bg-amber-100 text-amber-900 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-amber-200">
              HR & Operations
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Monitor daily team check-ins with timestamps, inspect monthly attendance calendars, and approve or reject staff leave requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setAttModal({
              mode: 'CREATE',
              staffId: staff[0]?.id || '',
              date: selectedDate || todayStr,
              status: 'PRESENT',
              checkInTime: getCurrentTimeInputValue(),
              checkOutTime: '',
              reason: `Logged by Admin (${currentStaff.name})`
            })
          }
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-sm transition self-start lg:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Log Staff Attendance</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase">Total Team</span>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{stats.totalStaff}</p>
            <span className="text-[11px] text-slate-500">Active staff profiles</span>
          </div>
          <Users className="w-7 h-7 text-slate-400" />
        </div>

        <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-emerald-700 uppercase">Present Today</span>
            <p className="text-2xl font-black text-emerald-900 mt-0.5">{stats.presentToday}</p>
            <span className="text-[11px] text-emerald-700">{todayStr}</span>
          </div>
          <CheckCircle2 className="w-7 h-7 text-emerald-600" />
        </div>

        <div className="bg-rose-50/70 p-4 rounded-2xl border border-rose-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-rose-700 uppercase">Absent Today</span>
            <p className="text-2xl font-black text-rose-900 mt-0.5">{stats.absentToday}</p>
            <span className="text-[11px] text-rose-700">Marked absent</span>
          </div>
          <XCircle className="w-7 h-7 text-rose-600" />
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('leaves')}
          className="bg-amber-50/80 hover:bg-amber-100/70 p-4 rounded-2xl border border-amber-200 shadow-sm flex items-center justify-between text-left transition cursor-pointer"
        >
          <div>
            <span className="text-[10px] font-bold text-amber-800 uppercase">Pending Leaves</span>
            <p className="text-2xl font-black text-amber-900 mt-0.5">{stats.pendingLeaves}</p>
            <span className="text-[11px] text-amber-700 font-semibold">Click to review queue →</span>
          </div>
          <AlertCircle className="w-7 h-7 text-amber-600" />
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('tracker')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition ${
            activeTab === 'tracker'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Daily Staff Attendance ({attendanceRecords.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('calendar')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition ${
            activeTab === 'calendar'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Monthly Attendance Chart</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('leaves')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition ${
            activeTab === 'leaves'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Leave Approvals</span>
          {stats.pendingLeaves > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
              {stats.pendingLeaves}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: DAILY STAFF ATTENDANCE TRACKER */}
      {activeTab === 'tracker' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search staff name, ID, role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-500">Date:</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                {selectedDate !== todayStr && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayStr)}
                    className="px-2.5 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl font-bold"
                  >
                    Today
                  </button>
                )}
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by attendance status"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="ALL">All Statuses</option>
                <option value="PRESENT">Present</option>
                <option value="HALF_DAY">Half Day</option>
                <option value="ABSENT">Absent</option>
                <option value="PRE_APPLIED_LEAVE">Approved Leave</option>
                <option value="UNMARKED">Not Marked Yet</option>
              </select>
            </div>
          </div>

          {/* Per-Staff Live Check-In Matrix for Selected Date */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-black text-sm text-slate-900">
                  Team Attendance Register — <span className="font-mono text-amber-700">{selectedDate}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Check real-time check-in/out timestamps and mark or update any staff member for {selectedDate}.
                </p>
              </div>
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                {filteredStaffMatrix.length} Staff
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Role & Shift</th>
                    <th className="py-3 px-4">Status ({selectedDate})</th>
                    <th className="py-3 px-4">Check-In / Out Time</th>
                    <th className="py-3 px-4">Notes</th>
                    <th className="py-3 px-4 text-right">Quick Mark / Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaffMatrix.map(member => {
                    const rec = attendanceRecords.find(r => r.staffId === member.id && r.date === selectedDate);
                    const meta = rec ? ATTENDANCE_STATUS_META[rec.status] : null;
                    const checkIn = rec ? getDisplayCheckInTime(rec) : null;

                    return (
                      <tr key={member.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{member.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{member.userId}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-700">{member.role.replace(/_/g, ' ')}</div>
                          <div className="text-[10px] text-slate-400">{member.shiftTiming || '09:30 AM - 07:30 PM'}</div>
                        </td>
                        <td className="py-3 px-4">
                          {meta ? (
                            <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border ${meta.badgeClass}`}>
                              {meta.label}
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full font-bold text-[10px] bg-slate-100 text-slate-500 border border-slate-200">
                              Not Marked
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px]">
                          {rec ? (
                            <div className="space-y-0.5">
                              <div className="text-slate-800 font-semibold">In: {checkIn || '—'}</div>
                              {rec.checkOutTime && <div className="text-slate-500">Out: {rec.checkOutTime}</div>}
                            </div>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                          {rec?.reason || '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleQuickMarkStatus(member, 'PRESENT')}
                              className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold transition"
                              title="Mark Present with current time"
                            >
                              Present
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickMarkStatus(member, 'HALF_DAY')}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold transition"
                              title="Mark Half Day"
                            >
                              Half
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickMarkStatus(member, 'ABSENT')}
                              className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold transition"
                              title="Mark Absent"
                            >
                              Absent
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setAttModal({
                                  mode: rec ? 'EDIT' : 'CREATE',
                                  recordId: rec?.id,
                                  staffId: member.id,
                                  date: selectedDate,
                                  status: rec?.status || 'PRESENT',
                                  checkInTime: rec ? formatTimeTo24HourInput(getDisplayCheckInTime(rec) || '') : getCurrentTimeInputValue(),
                                  checkOutTime: rec?.checkOutTime ? formatTimeTo24HourInput(rec.checkOutTime) : '',
                                  reason: rec?.reason || ''
                                })
                              }
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                              title="Edit Date/Time"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {rec && (
                              <button
                                type="button"
                                onClick={() => handleDeleteAttendance(rec)}
                                className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                                title="Delete Entry"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Attendance Log History for Selected Date */}
          {filteredLogs.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-black text-slate-900 mb-3">
                Logged Entries on {selectedDate} ({filteredLogs.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {filteredLogs.map(rec => {
                  const meta = ATTENDANCE_STATUS_META[rec.status];
                  const checkIn = getDisplayCheckInTime(rec);
                  return (
                    <div key={rec.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">{rec.staffName}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 flex gap-3">
                        <span>In: <strong>{checkIn || '—'}</strong></span>
                        {rec.checkOutTime && <span>Out: <strong>{rec.checkOutTime}</strong></span>}
                      </div>
                      {rec.reason && <p className="text-[11px] text-slate-500 truncate">{rec.reason}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MONTHLY ATTENDANCE CHART */}
      {activeTab === 'calendar' && (
        <AttendanceChartView
          records={attendanceRecords}
          holidays={holidays}
          staffList={staff}
          selectedStaffId={calendarStaffId}
          onSelectStaffId={setCalendarStaffId}
          title="Team & Staff Monthly Attendance Chart"
          subtitle="Switch months or filter by staff member to inspect Present, Half Day, Leave, and Absent records."
        />
      )}

      {/* TAB 3: LEAVE APPROVALS */}
      {activeTab === 'leaves' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['PENDING', 'REVIEWED', 'ALL'] as const).map(f => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLeaveFilter(f)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                    leaveFilter === f
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f === 'PENDING'
                    ? `Pending (${pendingLeavesList.length})`
                    : f === 'REVIEWED'
                    ? `Reviewed History (${reviewedLeavesList.length})`
                    : `All Requests (${leaves.length})`}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">
              Approving a leave automatically updates the staff member&apos;s attendance calendar.
            </span>
          </div>

          {displayedLeaves.length === 0 ? (
            <div className="p-12 bg-white rounded-2xl border border-slate-200 text-center text-slate-400">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-2" />
              <p className="font-bold text-sm text-slate-700">No Leave Applications Found</p>
              <p className="text-xs mt-1">
                {leaveFilter === 'PENDING' ? 'All staff leave requests have been reviewed.' : 'No leave records match this filter.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {displayedLeaves.map(leave => (
                <div
                  key={leave.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-amber-300 transition"
                >
                  <div className="space-y-1.5 text-xs flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-sm text-slate-900">{leave.staffName}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {leave.staffRole.replace(/_/g, ' ')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                        {leave.leaveType} LEAVE
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                        leave.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : leave.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800 border-rose-300'
                          : 'bg-amber-100 text-amber-800 border-amber-300'
                      }`}>
                        {leave.status}
                      </span>
                    </div>

                    <p className="text-slate-700 font-medium">{leave.reason}</p>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-500 pt-1">
                      <span>
                        Dates: <strong className="text-slate-800">{leave.startDate}</strong> → <strong className="text-slate-800">{leave.endDate}</strong>
                      </span>
                      <span>
                        Duration: <strong className="text-slate-800">{leave.daysCount} day(s)</strong>
                      </span>
                      {leave.reviewedByStaffName && (
                        <span className="font-sans text-slate-500">
                          Reviewed by <strong>{leave.reviewedByStaffName}</strong> ({leave.reviewNotes || leave.status})
                        </span>
                      )}
                    </div>
                  </div>

                  {leave.status === 'PENDING' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReviewLeave(leave, 'APPROVED')}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-sm transition cursor-pointer"
                      >
                        ✓ Approve Leave
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectLeaveModal(leave);
                          setRejectNotes('');
                        }}
                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        ✕ Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Log / Edit Staff Attendance */}
      {attModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-black text-sm">
                {attModal.mode === 'EDIT' ? 'Edit Staff Attendance' : 'Log Staff Attendance'}
              </h3>
              <button type="button" onClick={() => setAttModal(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModalAttendance} className="p-6 space-y-4 text-xs">
              {attModal.mode === 'CREATE' && (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Staff Member *</label>
                  <select
                    required
                    value={attModal.staffId}
                    onChange={(e) => setAttModal({ ...attModal, staffId: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                  >
                    {staff.map(s => (
                      <option key={s.id} value={s.id}>{s.name} ({s.userId})</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={attModal.date}
                    onChange={(e) => setAttModal({ ...attModal, date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Status *</label>
                  <select
                    value={attModal.status}
                    onChange={(e) => setAttModal({ ...attModal, status: e.target.value as AttendanceStatus })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                  >
                    <option value="PRESENT">Present</option>
                    <option value="HALF_DAY">Half Day</option>
                    <option value="ABSENT">Absent</option>
                    <option value="PRE_APPLIED_LEAVE">Approved Leave</option>
                  </select>
                </div>
              </div>

              {(attModal.status === 'PRESENT' || attModal.status === 'HALF_DAY') && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Check-In Time</label>
                    <input
                      type="time"
                      value={attModal.checkInTime}
                      onChange={(e) => setAttModal({ ...attModal, checkInTime: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Check-Out Time (Opt.)</label>
                    <input
                      type="time"
                      value={attModal.checkOutTime}
                      onChange={(e) => setAttModal({ ...attModal, checkOutTime: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">Notes / Reason</label>
                <input
                  type="text"
                  value={attModal.reason}
                  onChange={(e) => setAttModal({ ...attModal, reason: e.target.value })}
                  placeholder="Optional attendance note..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAttModal(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl"
                >
                  Save Attendance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Reject Leave Application */}
      {rejectLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
            <div className="px-6 py-4 bg-rose-600 text-white flex items-center justify-between">
              <h3 className="font-black text-sm">Reject Leave Request — {rejectLeaveModal.staffName}</h3>
              <button type="button" onClick={() => setRejectLeaveModal(null)} className="text-white/80 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-600">
                Leave Dates: <strong className="font-mono">{rejectLeaveModal.startDate}</strong> to{' '}
                <strong className="font-mono">{rejectLeaveModal.endDate}</strong> ({rejectLeaveModal.daysCount} day(s))
              </p>
              <div>
                <label className="font-bold text-slate-700 block mb-1">Rejection Reason</label>
                <textarea
                  rows={3}
                  value={rejectNotes}
                  onChange={(e) => setRejectNotes(e.target.value)}
                  placeholder="Provide reason for rejecting this leave..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectLeaveModal(null)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 font-bold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewLeave(rejectLeaveModal, 'REJECTED', rejectNotes)}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-black rounded-xl"
                >
                  Confirm Reject
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
