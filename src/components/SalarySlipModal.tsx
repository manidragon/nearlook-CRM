'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FileText,
  Printer,
  X,
  MessageCircle,
  Calendar,
  Building2,
  ShieldCheck
} from 'lucide-react';
import { AttendanceRecord, StaffMember } from '@/lib/types';
import { getLocalDateString, getLocalYearMonth } from '@/lib/attendanceUtils';

interface SalarySlipModalProps {
  isOpen: boolean;
  onClose: () => void;
  staff: StaffMember;
  attendanceRecords: AttendanceRecord[];
  workingDaysCount?: number;
  authorizedSignatoryName?: string;
  onShareWhatsApp?: (summary: {
    netPay: number;
    totalDeductions: number;
    absentDays: number;
    monthLabel: string;
  }) => void;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Converts a non-negative integer amount into Indian Rupee words (Lakhs / Crores).
 */
function numberToIndianWords(amount: number): string {
  const num = Math.max(0, Math.round(amount));
  if (num === 0) return 'Indian Rupees Zero Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
  };

  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const remainder = num % 100;

  if (crore > 0) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ones[hundred]} Hundred`);
  if (remainder > 0) parts.push(`${parts.length > 0 ? 'and ' : ''}${twoDigits(remainder)}`);

  return `Indian Rupees ${parts.join(' ')} Only`;
}

export default function SalarySlipModal({
  isOpen,
  onClose,
  staff,
  attendanceRecords,
  workingDaysCount = 26,
  authorizedSignatoryName = 'Managing Director / HR',
  onShareWhatsApp
}: SalarySlipModalProps) {
  const [mounted, setMounted] = useState(false);
  const [payMonth, setPayMonth] = useState<string>(() => getLocalYearMonth());
  const [bonusAmount, setBonusAmount] = useState<string>('0');
  const [otherDeductions, setOtherDeductions] = useState<string>('0');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('printing-salary-slip');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.classList.remove('printing-salary-slip');
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const monthLabel = useMemo(() => {
    const [y, m] = payMonth.split('-').map(Number);
    if (!y || !m) return payMonth;
    return `${MONTH_NAMES[m - 1]} ${y}`;
  }, [payMonth]);

  const calc = useMemo(() => {
    const baseSalary = Number(staff.monthlySalary) || 0;
    const bonus = Math.max(0, Number(bonusAmount) || 0);
    const extraDed = Math.max(0, Number(otherDeductions) || 0);
    const validWorkingDays = Math.max(1, workingDaysCount || 26);
    const dailyRate = Math.round(baseSalary / validWorkingDays);

    const monthRecs = attendanceRecords.filter(
      r => r.staffId === staff.id && r.date && r.date.startsWith(payMonth)
    );
    const presentDays = monthRecs.filter(r => r.status === 'PRESENT').length;
    const halfDays = monthRecs.filter(r => r.status === 'HALF_DAY').length;
    const absentDays = monthRecs.filter(r => r.status === 'ABSENT').length;
    const leaveDays = monthRecs.filter(r => r.status === 'PRE_APPLIED_LEAVE').length;

    const absenceDeduction = absentDays * dailyRate;
    const halfDayDeduction = halfDays * Math.round(dailyRate * 0.5);
    const totalDeductions = absenceDeduction + halfDayDeduction + extraDed;

    const grossEarnings = baseSalary + bonus;
    const netPayable = Math.max(0, grossEarnings - totalDeductions);

    return {
      baseSalary,
      bonus,
      grossEarnings,
      dailyRate,
      validWorkingDays,
      presentDays,
      halfDays,
      absentDays,
      leaveDays,
      absenceDeduction,
      halfDayDeduction,
      extraDed,
      totalDeductions,
      netPayable
    };
  }, [staff, attendanceRecords, payMonth, workingDaysCount, bonusAmount, otherDeductions]);

  if (!isOpen || !mounted) return null;

  const slipRef = `PAY-${payMonth.replace('-', '')}-${(staff.userId || staff.id).replace(/[^A-Za-z0-9]/g, '')}`;
  const generatedDate = getLocalDateString();

  return createPortal(
    <div className="salary-slip-portal-root fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6 animate-fadeIn">
      <div className="salary-slip-modal-card bg-white rounded-2xl max-w-4xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Modal Top Toolbar (Hidden when printing) */}
        <div className="no-print px-6 py-4 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-sm sm:text-base">Official Salary Slip Generator</h3>
              <p className="text-[11px] text-slate-400">
                A4 Corporate Payslip Template • {staff.name} ({staff.userId})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-400" />
              <input
                type="month"
                value={payMonth}
                onChange={(e) => e.target.value && setPayMonth(e.target.value)}
                aria-label="Select Pay Period Month"
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              title="Close Payslip"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Optional Payroll Adjustment Bar (Hidden when printing) */}
        <div className="no-print px-6 py-3 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <span>Bonus / Incentive (₹):</span>
              <input
                type="number"
                min="0"
                value={bonusAmount}
                onChange={(e) => setBonusAmount(e.target.value)}
                className="w-24 px-2.5 py-1 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              <span>PT / TDS / Other Ded. (₹):</span>
              <input
                type="number"
                min="0"
                value={otherDeductions}
                onChange={(e) => setOtherDeductions(e.target.value)}
                className="w-24 px-2.5 py-1 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
          </div>
          <span className="text-[11px] text-slate-500 font-medium">
            Attendance synced automatically for <strong>{monthLabel}</strong>
          </span>
        </div>

        {/* Scrollable Payslip Sheet Preview */}
        <div className="salary-slip-scroll-area overflow-y-auto flex-1 p-4 sm:p-8 bg-slate-200/70">
          <div
            id="printable-salary-slip"
            className="bg-white max-w-3xl mx-auto rounded-xl border border-slate-300 shadow-lg overflow-hidden text-slate-900"
          >
            {/* Brand Top Bar */}
            <div className="h-2 bg-gradient-to-r from-slate-900 via-orange-600 to-amber-500" />

            <div className="p-6 sm:p-8 space-y-6">
              {/* 1. Corporate Letterhead */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-200 pb-5">
                <div className="flex items-start gap-3.5">
                  <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-2xs shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/logo.png" alt="Nearlook Mart Pvt Ltd" className="h-11 w-auto object-contain" />
                  </div>
                  <div>
                    <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 uppercase">
                      Nearlook Mart Pvt Ltd
                    </h1>
                    <p className="text-[11px] font-bold text-orange-700 flex items-center gap-1">
                      <Building2 className="w-3 h-3" />
                      IT Services, Cloud Engineering & Digital Marketing Agency
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      42 MG Road, Indiranagar, Bengaluru, Karnataka • hr@nearlook.com
                    </p>
                    <p className="text-[10px] font-mono text-slate-400">
                      CIN: U72900KA2023PTC178491 • GSTIN: 29AABCN8891P1Z4
                    </p>
                  </div>
                </div>

                <div className="sm:text-right shrink-0">
                  <span className="inline-block px-3 py-1 rounded-md bg-slate-900 text-amber-400 text-[10px] font-black uppercase tracking-widest">
                    Salary Payslip
                  </span>
                  <p className="text-sm font-black text-slate-900 mt-2">{monthLabel}</p>
                  <p className="text-[11px] font-mono text-slate-500">Ref: {slipRef}</p>
                  <p className="text-[10px] font-mono text-slate-400">Issued: {generatedDate}</p>
                </div>
              </div>

              {/* 2. Employee Particulars Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="bg-slate-100 px-4 py-1.5 border-b border-slate-200 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                  Employee Particulars
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs">
                  <div className="p-3 space-y-2">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Employee Name</span>
                      <span className="font-black text-slate-900">{staff.name}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Employee ID</span>
                      <span className="font-mono font-bold text-slate-700">{staff.userId}</span>
                    </div>
                  </div>

                  <div className="p-3 space-y-2">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Designation</span>
                      <span className="font-bold text-slate-900">{staff.role.replace(/_/g, ' ')}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Department</span>
                      <span className="font-bold text-slate-700">{staff.team.replace(/_/g, ' ')}</span>
                    </div>
                  </div>

                  <div className="p-3 space-y-2">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Email</span>
                      <span className="font-medium text-slate-700 break-all">{staff.email || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Shift Timing</span>
                      <span className="font-semibold text-slate-700">{staff.shiftTiming || '09:30 AM - 07:30 PM'}</span>
                    </div>
                  </div>

                  <div className="p-3 space-y-2">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Payment Mode</span>
                      <span className="font-bold text-slate-800">Bank Transfer / NEFT</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">Payout Status</span>
                      <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        {staff.salaryPaidDate || 'Ready for Payout'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Attendance & Working Days Summary Strip */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Working Days</span>
                  <span className="font-mono font-black text-slate-900">{calc.validWorkingDays}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-emerald-700 uppercase block">Present</span>
                  <span className="font-mono font-black text-emerald-700">{calc.presentDays}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-amber-700 uppercase block">Half Days</span>
                  <span className="font-mono font-black text-amber-700">{calc.halfDays}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-blue-700 uppercase block">Leaves</span>
                  <span className="font-mono font-black text-blue-700">{calc.leaveDays}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-rose-700 uppercase block">Absent</span>
                  <span className="font-mono font-black text-rose-700">{calc.absentDays}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Daily Rate</span>
                  <span className="font-mono font-black text-slate-800">₹{calc.dailyRate.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* 4. Side-by-Side Earnings & Deductions Table */}
              <div className="grid grid-cols-1 sm:grid-cols-2 border border-slate-300 rounded-lg overflow-hidden text-xs">
                {/* Earnings Column */}
                <div className="sm:border-r border-slate-300 flex flex-col justify-between">
                  <div>
                    <div className="bg-emerald-50 px-4 py-2.5 border-b border-slate-300 font-black text-emerald-950 flex justify-between uppercase tracking-wider text-[11px]">
                      <span>Earnings</span>
                      <span>Amount (₹)</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      <div className="px-4 py-2.5 flex justify-between">
                        <span className="text-slate-700">Fixed Monthly Salary</span>
                        <span className="font-mono font-semibold text-slate-900">₹{calc.baseSalary.toLocaleString('en-IN')}</span>
                      </div>
                      {calc.bonus > 0 && (
                        <div className="px-4 py-2.5 flex justify-between bg-emerald-50/40">
                          <span className="text-emerald-800 font-semibold">Performance Bonus / Incentive</span>
                          <span className="font-mono font-bold text-emerald-700">₹{calc.bonus.toLocaleString('en-IN')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="bg-slate-50 px-4 py-3 border-t border-slate-300 flex justify-between font-black text-slate-900">
                    <span>Gross Earnings (A)</span>
                    <span className="font-mono text-emerald-700">₹{calc.grossEarnings.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* Deductions Column */}
                <div className="flex flex-col justify-between border-t sm:border-t-0 border-slate-300">
                  <div>
                    <div className="bg-rose-50 px-4 py-2.5 border-b border-slate-300 font-black text-rose-950 flex justify-between uppercase tracking-wider text-[11px]">
                      <span>Deductions</span>
                      <span>Amount (₹)</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      <div className="px-4 py-2.5 flex justify-between">
                        <span className="text-slate-700">Unapproved Absences ({calc.absentDays} day{calc.absentDays === 1 ? '' : 's'})</span>
                        <span className="font-mono font-semibold text-rose-600">₹{calc.absenceDeduction.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between">
                        <span className="text-slate-700">Half-Day Deductions ({calc.halfDays} day{calc.halfDays === 1 ? '' : 's'})</span>
                        <span className="font-mono font-semibold text-rose-600">₹{calc.halfDayDeduction.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between">
                        <span className="text-slate-700">PT / TDS / Other Deductions</span>
                        <span className="font-mono font-semibold text-slate-900">₹{calc.extraDed.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-50 px-4 py-3 border-t border-slate-300 flex justify-between font-black text-slate-900">
                    <span>Total Deductions (B)</span>
                    <span className="font-mono text-rose-700">₹{calc.totalDeductions.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              {/* 5. Net Salary Payable & Words */}
              <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-400 block">
                    Net Salary Payable (A − B)
                  </span>
                  <p className="text-xs text-slate-300 mt-1 font-medium">
                    In Words: <strong className="text-white">{numberToIndianWords(calc.netPayable)}</strong>
                  </p>
                </div>
                <div className="sm:text-right shrink-0">
                  <div className="text-2xl sm:text-3xl font-black font-mono text-emerald-400">
                    ₹{calc.netPayable.toLocaleString('en-IN')}
                  </div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">
                    Payable for {monthLabel}
                  </span>
                </div>
              </div>

              {/* 6. Signatories & Verification Footer */}
              <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-xs text-slate-600">
                <div className="text-center sm:text-left">
                  <div className="w-44 border-b border-slate-400 pb-1 mb-1.5 font-serif italic text-slate-800">
                    {staff.name}
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Employee Signature
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>Digitally verified via Nearlook Enterprise ERP</span>
                </div>

                <div className="text-center sm:text-right">
                  <div className="w-44 border-b border-slate-400 pb-1 mb-1.5 font-serif italic text-slate-800 sm:ml-auto">
                    {authorizedSignatoryName}
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Authorized Signatory (Nearlook Mart)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Buttons (Hidden when printing) */}
        <div className="no-print px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition"
          >
            Close
          </button>

          <div className="flex items-center gap-2.5">
            {onShareWhatsApp && (
              <button
                type="button"
                onClick={() =>
                  onShareWhatsApp({
                    netPay: calc.netPayable,
                    totalDeductions: calc.totalDeductions,
                    absentDays: calc.absentDays,
                    monthLabel
                  })
                }
                className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm transition cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Share WhatsApp</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs shadow-md transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save as PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
