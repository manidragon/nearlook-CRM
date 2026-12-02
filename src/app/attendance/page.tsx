'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Clock, ArrowRight } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { AttendanceRecord, HolidayItem, StaffMember } from '@/lib/types';
import AttendanceChartView from '@/components/AttendanceChartView';

export default function AttendanceChartPage() {
  const { currentStaff, isOwnerOrAdmin, isAccountManager, allProfiles } = useAuth();
  const canInspectTeam = isOwnerOrAdmin || isAccountManager;

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string>(currentStaff.id);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canInspectTeam) {
      setSelectedStaffId(currentStaff.id);
    }
  }, [currentStaff.id, canInspectTeam]);

  useEffect(() => {
    const loadAttendance = async () => {
      try {
        setLoading(true);
        const [attRes, staffRes] = await Promise.all([
          fetch('/api/attendance', { cache: 'no-store' }).then(r => r.json()),
          fetch('/api/staff', { cache: 'no-store' }).then(r => r.json())
        ]);
        if (attRes.success) {
          setRecords(attRes.attendance || attRes.data || []);
          setHolidays(attRes.calendar?.holidays || []);
        }
        if (staffRes.success && Array.isArray(staffRes.data)) {
          setStaffList(staffRes.data);
        } else {
          setStaffList(allProfiles);
        }
      } catch (err) {
        console.error('Failed to load attendance chart:', err);
      } finally {
        setLoading(false);
      }
    };

    loadAttendance();
  }, [allProfiles]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-500 font-medium">Loading monthly attendance calendar...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16 animate-fadeIn">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-amber-600" />
            <h1 className="text-xl font-black text-slate-900">Attendance Chart & Monthly Calendar</h1>
            <span className="bg-amber-100 text-amber-900 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-amber-200">
              Time & Attendance
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Inspect Present, Half Day, Leave, and Absent records by month with recorded check-in and check-out times.
          </p>
        </div>

        <Link
          href="/portal"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-sm transition self-start sm:self-auto"
        >
          <Clock className="w-4 h-4" />
          <span>Mark Attendance in Portal</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <AttendanceChartView
        records={records}
        holidays={holidays}
        staffList={canInspectTeam ? staffList : undefined}
        selectedStaffId={canInspectTeam ? selectedStaffId : currentStaff.id}
        onSelectStaffId={canInspectTeam ? setSelectedStaffId : undefined}
      />
    </div>
  );
}
