import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Zap,
  Droplets,
  DollarSign,
  CheckCircle2,
  Clock,
  Printer,
  ChevronRight,
  ChevronLeft,
  Calendar,
  RefreshCw,
  QrCode,
  Loader2,
  Banknote,
  AlertTriangle,
  Receipt,
  Check,
  Search,
} from 'lucide-react';
import { useApartment } from '../contexts/ApartmentContext.js';
import api from '../services/api.js';
import type { ApartmentMonthlyReport, MeterReading } from '../types';
import { BillModal } from '../components/BillModal.js';
import { DashboardSkeleton } from '../components/Skeleton.js';

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const THAI_FULL_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const formatThaiShortMonth = (monthStr: string): string => {
  if (!/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const [y, m] = monthStr.split('-');
  const idx = parseInt(m, 10) - 1;
  return `${THAI_SHORT_MONTHS[idx] || m} ${parseInt(y, 10) + 543}`;
};

const formatThaiFullMonth = (monthStr: string): string => {
  if (!/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const [y, m] = monthStr.split('-');
  const idx = parseInt(m, 10) - 1;
  return `${THAI_FULL_MONTHS[idx] || m} ${parseInt(y, 10) + 543}`;
};

const stepBillingMonth = (monthStr: string, delta: number): string => {
  if (!/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const [yStr, mStr] = monthStr.split('-');
  const date = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

export const DashboardPage: React.FC = () => {
  const { selectedApartment, isLoading: isApartmentLoading } = useApartment();
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [report, setReport] = useState<ApartmentMonthlyReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeBillReading, setActiveBillReading] = useState<MeterReading | null>(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);
  const [updatingReadingId, setUpdatingReadingId] = useState<string | null>(null);
  const [mobileStatusFilter, setMobileStatusFilter] = useState<'ALL' | 'UNPAID' | 'PAID' | 'UNRECORDED'>('ALL');
  const [desktopStatusFilter, setDesktopStatusFilter] = useState<'ALL' | 'UNPAID' | 'PAID' | 'UNRECORDED'>('ALL');
  const [desktopSearch, setDesktopSearch] = useState('');

  const fetchMonthlyData = async () => {
    if (!selectedApartment) return;
    setIsLoading(true);
    try {
      const res = await api.get(
        `/meters/apartment/${selectedApartment.id}?month=${selectedMonth}`,
      );
      setReport(res.data);
    } catch (err) {
      console.error('Failed to load dashboard report:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMonthlyData();
  }, [selectedApartment?.id, selectedMonth]);

  const handleToggleStatus = async (readingId: string, currentStatus: string) => {
    if (updatingReadingId) return;
    const nextStatus = currentStatus === 'PAID' ? 'UNPAID' : 'PAID';
    setUpdatingReadingId(readingId);
    try {
      await api.patch(`/meters/${readingId}/status`, { status: nextStatus });
      await fetchMonthlyData();
      if (activeBillReading && activeBillReading.id === readingId) {
        setActiveBillReading((prev) => (prev ? { ...prev, status: nextStatus } : null));
      }
    } catch (err) {
      alert('เกิดข้อผิดพลาดในการเปลี่ยนสถานะการชำระเงิน');
    } finally {
      setUpdatingReadingId(null);
    }
  };

  const handleOpenBill = (reading: MeterReading, room?: any) => {
    setActiveBillReading({
      ...reading,
      room: {
        ...(room || reading.room),
        apartment: selectedApartment,
      },
    });
    setIsBillModalOpen(true);
  };

  // Skeleton state on refresh or while initial data loads
  if ((isApartmentLoading && !selectedApartment) || (isLoading && !report)) {
    return <DashboardSkeleton />;
  }

  if (!selectedApartment) {
    return (
      <div className="text-center py-12">
        <p className="text-xl text-slate-600">กรุณาเลือกหอพักเพื่อดูข้อมูล</p>
      </div>
    );
  }

  const pastLeftoverRooms = report?.items.filter(
    (item) => ((item.reading?.previousLeftover?.totalLeftoverAmount ?? 0) > 0 || (item.room?.previousLeftover?.totalLeftoverAmount ?? 0) > 0)
  ) || [];

  const totalPastLeftoverAmount = pastLeftoverRooms.reduce(
    (sum, item) => sum + (item.reading?.previousLeftover?.totalLeftoverAmount || item.room?.previousLeftover?.totalLeftoverAmount || 0),
    0
  );

  // Mobile-specific counts and filtered items
  const allItems = report?.items || [];
  const totalRoomsCount = report?.totalRooms || allItems.length;
  const paidCount = report?.paidCount || 0;
  const partialCount = report?.partiallyPaidCount || 0;
  const unpaidCount = report?.unpaidCount || 0;
  const unrecordedCount = report?.unrecordedRooms || 0;
  const unpaidOrPartialCount = unpaidCount + partialCount;
  const progressDenominator = Math.max(totalRoomsCount, 1);
  const paidPercent = Math.min(100, (paidCount / progressDenominator) * 100);
  const partialPercent = Math.min(100 - paidPercent, (partialCount / progressDenominator) * 100);

  const mobileFilteredItems = allItems.filter(({ reading }) => {
    if (mobileStatusFilter === 'ALL') return true;
    if (mobileStatusFilter === 'PAID') return reading?.status === 'PAID';
    if (mobileStatusFilter === 'UNPAID') {
      return reading !== null && reading.status !== 'PAID';
    }
    if (mobileStatusFilter === 'UNRECORDED') return reading === null;
    return true;
  });

  const desktopFilteredItems = allItems.filter(({ room, reading }) => {
    const q = desktopSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      room.roomNumber.toLowerCase().includes(q) ||
      (room.tenantName && room.tenantName.toLowerCase().includes(q));
    if (!matchesSearch) return false;

    if (desktopStatusFilter === 'ALL') return true;
    if (desktopStatusFilter === 'PAID') return reading?.status === 'PAID';
    if (desktopStatusFilter === 'UNPAID') {
      return reading !== null && reading.status !== 'PAID';
    }
    if (desktopStatusFilter === 'UNRECORDED') return reading === null;
    return true;
  });

  const unpaidPercent = Math.min(
    Math.max(0, 100 - paidPercent - partialPercent),
    (unpaidCount / progressDenominator) * 100,
  );

  return (
    <div className="space-y-6">
      {/* ==================== MOBILE VIEW (< md) ==================== */}
      <div className="md:hidden space-y-4">
        {/* Indigo Hero Revenue & Month Summary Card */}
        <div className="bg-linear-to-br from-indigo-700 via-indigo-700 to-indigo-900 text-white rounded-3xl p-5 shadow-lg shadow-indigo-200/70">
          {/* Top Row: Month Stepper Pill + Refresh */}
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="inline-flex items-center gap-1 bg-white/15 backdrop-blur-xs border border-white/20 rounded-full px-1.5 py-1">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => stepBillingMonth(m, -1))}
                className="w-7 h-7 rounded-full hover:bg-white/20 active:bg-white/30 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="เดือนก่อนหน้า"
              >
                <ChevronLeft className="w-4 h-4 text-white" />
              </button>
              <label className="relative inline-flex items-center gap-1.5 px-2 text-sm font-bold text-white cursor-pointer">
                <span>{formatThaiShortMonth(selectedMonth)}</span>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  aria-label="เลือกรอบบิล"
                />
              </label>
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => stepBillingMonth(m, 1))}
                className="w-7 h-7 rounded-full hover:bg-white/20 active:bg-white/30 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="เดือนถัดไป"
              >
                <ChevronRight className="w-4 h-4 text-white" />
              </button>
            </div>

            <button
              type="button"
              onClick={fetchMonthlyData}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 active:bg-white/30 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
              title="รีเฟรชข้อมูล"
              aria-label="รีเฟรชข้อมูล"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Revenue Total */}
          <div>
            <div className="text-[32px] leading-tight font-black tracking-tight text-white">
              ฿{(report?.totalRevenue || 0).toLocaleString('th-TH', { minimumFractionDigits: 0 })}
            </div>
            <p className="text-sm text-indigo-100/90 font-medium mt-0.5">
              ยอดรวมประจำเดือน (ค่าเช่า + น้ำ + ไฟ + บริการ)
            </p>
          </div>

          {/* Collection Progress Bar */}
          <div className="mt-4">
            <div className="h-2.5 w-full rounded-full bg-white/20 overflow-hidden flex">
              {paidPercent > 0 && (
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${paidPercent}%` }}
                />
              )}
              {partialPercent > 0 && (
                <div
                  className="h-full bg-sky-300 transition-all duration-300"
                  style={{ width: `${partialPercent}%` }}
                />
              )}
            </div>
            <div className="flex items-center justify-between text-xs font-semibold text-indigo-100 mt-1.5">
              <span>
                ชำระแล้ว <strong className="text-white">{paidCount}/{totalRoomsCount}</strong> ห้อง
                {partialCount > 0 ? ` • บางส่วน ${partialCount}` : ''}
              </span>
              <span className="text-amber-300 font-bold">
                รอชำระ {unpaidCount} ห้อง
              </span>
            </div>
          </div>

          {/* Inline Active Rate Tags */}
          <div className="flex flex-wrap items-center gap-1.5 mt-4 pt-3 border-t border-white/15 text-xs font-semibold text-indigo-50">
            <span className="inline-flex items-center gap-1 bg-white/12 px-2.5 py-1 rounded-full">
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              {selectedApartment.defaultElectricityRate} บ./น.
            </span>
            <span className="inline-flex items-center gap-1 bg-white/12 px-2.5 py-1 rounded-full">
              <Droplets className="w-3.5 h-3.5 text-sky-300" />
              {selectedApartment.waterBillingType === 'FLAT_RATE'
                ? `เหมา ${selectedApartment.flatWaterRate} บ.`
                : `${selectedApartment.defaultWaterRate} บ./น.`}
            </span>
            {selectedApartment.trashFee ? (
              <span className="inline-flex items-center gap-1 bg-white/12 px-2.5 py-1 rounded-full">
                ขยะ {selectedApartment.trashFee} บ.
              </span>
            ) : null}
            {selectedApartment.commonFee ? (
              <span className="inline-flex items-center gap-1 bg-white/12 px-2.5 py-1 rounded-full">
                ส่วนกลาง {selectedApartment.commonFee} บ.
              </span>
            ) : null}
            {selectedApartment.promptPayNumber && (
              <span className="inline-flex items-center gap-1 bg-white/12 px-2.5 py-1 rounded-full">
                <QrCode className="w-3.5 h-3.5 text-indigo-200" />
                พร้อมเพย์
              </span>
            )}
          </div>
        </div>

        {/* 2-Column Utility Consumption Tiles */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-white rounded-2xl p-3.5 border border-amber-200/80 shadow-xs relative overflow-hidden">
            <div className="flex items-center gap-1.5 text-amber-800 text-sm font-bold mb-1">
              <Zap className="w-4 h-4 text-amber-500 shrink-0" />
              <span>ไฟฟ้ารวม</span>
            </div>
            <div className="text-xl font-black text-slate-900">
              {(report?.totalElectricityUnits || 0).toLocaleString('th-TH')}{' '}
              <span className="text-sm font-semibold text-slate-500">หน่วย</span>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-3.5 border border-sky-200/80 shadow-xs relative overflow-hidden">
            <div className="flex items-center gap-1.5 text-sky-800 text-sm font-bold mb-1">
              <Droplets className="w-4 h-4 text-sky-500 shrink-0" />
              <span>น้ำประปารวม</span>
            </div>
            <div className="text-xl font-black text-slate-900">
              {(report?.totalWaterUnits || 0).toLocaleString('th-TH')}{' '}
              <span className="text-sm font-semibold text-slate-500">หน่วย</span>
            </div>
          </div>
        </div>

        {/* Compact Quick Meter CTA Strip */}
        <Link
          to={`/meters?month=${selectedMonth}`}
          className="flex items-center justify-between gap-2 bg-amber-50 active:bg-amber-100 border border-amber-300/90 rounded-2xl px-4 py-3 shadow-2xs transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Zap className="w-5 h-5 text-amber-600 shrink-0" />
            <span className="text-sm font-bold text-amber-950 truncate">
              {unrecordedCount > 0
                ? `เหลือ ${unrecordedCount} ห้องยังไม่จดมิเตอร์`
                : `จดมิเตอร์ครบ ${totalRoomsCount} ห้องแล้ว`}
            </span>
          </div>
          <span className="inline-flex items-center gap-0.5 text-sm font-extrabold text-amber-800 shrink-0">
            <span>{unrecordedCount > 0 ? 'จดเลย' : 'ดูมิเตอร์'}</span>
            <ChevronRight className="w-4 h-4" />
          </span>
        </Link>

        {/* Compact Past Month Leftover Warning */}
        {pastLeftoverRooms.length > 0 && (
          <div className="bg-rose-50/90 border border-rose-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-rose-950 leading-tight">
                  ค้างชำระเดือนก่อน {pastLeftoverRooms.length} ห้อง
                </div>
                <div className="text-xs font-semibold text-rose-700 mt-0.5">
                  รวมสะสม ฿{totalPastLeftoverAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Horizontal Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
          {[
            { key: 'ALL' as const, label: `ทั้งหมด ${allItems.length}` },
            { key: 'UNPAID' as const, label: `รอชำระ ${unpaidOrPartialCount}` },
            { key: 'PAID' as const, label: `ชำระแล้ว ${paidCount}` },
            { key: 'UNRECORDED' as const, label: `ยังไม่จด ${unrecordedCount}` },
          ].map((tab) => {
            const active = mobileStatusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMobileStatusFilter(tab.key)}
                className={`px-3.5 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer border ${
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 active:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Mobile Room Cards List */}
        {mobileFilteredItems.length > 0 ? (
          <div className="space-y-3">
            {mobileFilteredItems.map(({ room, reading }) => {
              const isRecorded = reading !== null;
              const isPaid = reading?.status === 'PAID';
              const isPartiallyPaid = reading?.status === 'PARTIALLY_PAID';
              const leftoverAmount =
                reading?.previousLeftover?.totalLeftoverAmount ||
                room.previousLeftover?.totalLeftoverAmount ||
                0;

              return (
                <div
                  key={room.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs space-y-3"
                >
                  {/* Top Row: Room Badge + Tenant on Left, Total + Status on Right */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white font-black text-base flex items-center justify-center shrink-0 shadow-xs">
                        {room.roomNumber}
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900 text-base leading-tight truncate">
                          {room.tenantName || `ห้อง ${room.roomNumber}`}
                        </div>
                        <div className="text-xs font-medium text-slate-500 mt-0.5 flex items-center gap-1.5">
                          <span>ห้อง {room.roomNumber}</span>
                          {room.floor ? <span>• ชั้น {room.floor}</span> : null}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {isRecorded ? (
                        <>
                          <div className="text-lg font-black text-slate-900 leading-tight">
                            ฿{reading.totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              isPaid
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : isPartiallyPaid
                                ? 'bg-sky-50 text-sky-700 border-sky-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {isPaid ? 'ชำระแล้ว' : isPartiallyPaid ? 'จ่ายบางส่วน' : 'รอชำระ'}
                          </span>
                        </>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600">
                          ยังไม่จดมิเตอร์
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Leftover Alert Tag */}
                  {leftoverAmount > 0 && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-300 text-xs font-bold">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        ค้างเดือนก่อน: ฿{leftoverAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}

                  {/* Compact Utility Breakdown Strip */}
                  <div className="bg-slate-50 rounded-xl px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
                    <span>
                      เช่า <strong className="text-slate-900">฿{room.basePrice.toLocaleString('th-TH')}</strong>
                    </span>
                    <span className="text-slate-300">•</span>
                    {isRecorded ? (
                      <>
                        <span className="inline-flex items-center gap-0.5">
                          <Zap className="w-3.5 h-3.5 text-amber-500" />
                          <strong className="text-amber-800">{reading.electricityUnits} น.</strong>
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Droplets className="w-3.5 h-3.5 text-sky-500" />
                          <strong className="text-sky-800">{reading.waterUnits} น.</strong>
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400">รอบันทึกเลขมิเตอร์น้ำ-ไฟ</span>
                    )}
                  </div>

                  {/* Partial Payment / Remark Note */}
                  {isRecorded && (isPartiallyPaid || reading.paymentRemark) && (
                    <div className="text-xs font-semibold text-slate-600 flex flex-wrap items-center justify-between gap-1 px-0.5">
                      {isPartiallyPaid && (
                        <span className="text-sky-800">
                          จ่ายแล้ว ฿{(reading.paidAmount ?? 0).toLocaleString()} (ค้าง ฿
                          {Math.max(0, reading.totalAmount - (reading.paidAmount ?? 0)).toLocaleString()})
                        </span>
                      )}
                      {reading.paymentRemark && (
                        <span className="text-slate-500 truncate max-w-full">
                          หมายเหตุ: {reading.paymentRemark}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Bottom Touch-Friendly Action Buttons */}
                  {isRecorded ? (
                    <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(reading.id, reading.status)}
                        disabled={updatingReadingId === reading.id}
                        className={`min-h-10.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
                          updatingReadingId === reading.id
                            ? 'bg-slate-100 text-slate-600 border-slate-200'
                            : isPaid
                            ? 'bg-emerald-600 active:bg-emerald-700 text-white border-emerald-600'
                            : 'bg-emerald-50 active:bg-emerald-100 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {updatingReadingId === reading.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Check className="w-4 h-4" />
                        )}
                        <span>{isPaid ? 'ชำระแล้ว' : 'รับชำระ'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenBill(reading, room)}
                        className="min-h-10.5 rounded-xl bg-indigo-50 active:bg-indigo-100 border border-indigo-200/80 text-indigo-700 font-bold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>ดูบิล</span>
                      </button>
                    </div>
                  ) : (
                    <Link
                      to={`/meters?month=${selectedMonth}`}
                      className="min-h-10.5 w-full rounded-xl bg-indigo-50 active:bg-indigo-100 border border-indigo-200/80 text-indigo-700 font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Zap className="w-4 h-4" />
                      <span>จดมิเตอร์ห้อง {room.roomNumber}</span>
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-500">
            <p className="text-base font-semibold">
              {allItems.length === 0 ? 'ยังไม่มีห้องพักในหอพักนี้' : 'ไม่พบห้องพักในหมวดหมู่นี้'}
            </p>
            {allItems.length === 0 && (
              <Link
                to="/rooms"
                className="mt-3 inline-block font-bold text-indigo-600 text-sm"
              >
                + เพิ่มห้องพักแรกของคุณ
              </Link>
            )}
          </div>
        )}
      </div>

      {/* ==================== DESKTOP VIEW (>= md) ==================== */}
      <div className="hidden md:block space-y-5">
        {/* Clean Top Header Row (Fixes Month Input Overlap & Removes Heavy Stacked Banner) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <h1 className="text-2xl xl:text-3xl font-black text-slate-900 tracking-tight leading-tight truncate">
                {selectedApartment.name}
              </h1>
              {selectedApartment.nickname && (
                <span className="bg-indigo-100 text-indigo-700 px-3 py-0.5 rounded-full text-sm font-bold shrink-0">
                  {selectedApartment.nickname}
                </span>
              )}
            </div>

            {/* Right Controls: Non-Overlapping Month Stepper Pill + Refresh + Quick Meter CTA */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="inline-flex items-center bg-white border border-slate-200/90 rounded-xl p-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => stepBillingMonth(m, -1))}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="เดือนก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <label className="relative inline-flex items-center justify-center gap-1.5 px-3 min-w-36 h-8 text-sm font-bold text-slate-900 whitespace-nowrap cursor-pointer hover:text-indigo-700 transition-colors">
                  <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>{formatThaiFullMonth(selectedMonth)}</span>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                    aria-label="เลือกรอบบิล"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => stepBillingMonth(m, 1))}
                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="เดือนถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={fetchMonthlyData}
                className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 hover:border-indigo-300 text-slate-600 hover:text-indigo-600 flex items-center justify-center shadow-2xs transition-colors cursor-pointer shrink-0"
                title="รีเฟรชข้อมูล"
                aria-label="รีเฟรชข้อมูล"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>

              <Link
                to={`/meters?month=${selectedMonth}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm shadow-indigo-200/80 transition-all whitespace-nowrap shrink-0"
              >
                <Zap className="w-4 h-4 text-amber-300" />
                <span>จดมิเตอร์รอบนี้</span>
                {unrecordedCount > 0 && (
                  <span className="bg-amber-400 text-slate-950 text-xs font-extrabold px-1.5 py-0.5 rounded-md leading-none">
                    {unrecordedCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          {/* Compact Active Rates Ribbon */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-amber-800 border border-amber-200/90 shadow-2xs">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              {selectedApartment.defaultElectricityRate} บ./น.
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-sky-800 border border-sky-200/90 shadow-2xs">
              <Droplets className="w-3.5 h-3.5 text-sky-500" />
              {selectedApartment.waterBillingType === 'FLAT_RATE'
                ? `เหมา ${selectedApartment.flatWaterRate} บ./ด.`
                : `${selectedApartment.defaultWaterRate} บ./น.`}
            </span>
            {selectedApartment.commonFee ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-slate-700 border border-slate-200/90 shadow-2xs">
                ส่วนกลาง {selectedApartment.commonFee} บ.
              </span>
            ) : null}
            {selectedApartment.trashFee ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-emerald-800 border border-emerald-200/90 shadow-2xs">
                ขยะ {selectedApartment.trashFee} บ.
              </span>
            ) : null}
            {selectedApartment.promptPayNumber && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-indigo-700 border border-indigo-200/90 shadow-2xs">
                <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                พร้อมเพย์: {selectedApartment.promptPayNumber}
              </span>
            )}
          </div>
        </div>

        {/* 4-Column KPI Row */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Total Revenue */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-sm font-semibold text-slate-500">ยอดรวมประจำเดือน</span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <DollarSign className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl xl:text-[28px] font-black text-slate-900 tracking-tight tabular-nums leading-tight">
              ฿{(report?.totalRevenue || 0).toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-slate-500 mt-1.5">ค่าเช่า + น้ำ + ไฟ + บริการ</p>
          </div>

          {/* Electricity Consumption */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-sm font-semibold text-slate-500">ไฟฟ้ารวม</span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl xl:text-[28px] font-black text-slate-900 tracking-tight tabular-nums leading-tight">
              {(report?.totalElectricityUnits || 0).toLocaleString('th-TH')}{' '}
              <span className="text-base font-bold text-slate-500">หน่วย</span>
            </div>
            <p className="text-xs text-slate-500 mt-1.5">รวมทุกห้องที่จดแล้ว</p>
          </div>

          {/* Water Consumption */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-sm font-semibold text-slate-500">น้ำประปารวม</span>
              <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <Droplets className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl xl:text-[28px] font-black text-slate-900 tracking-tight tabular-nums leading-tight">
              {(report?.totalWaterUnits || 0).toLocaleString('th-TH')}{' '}
              <span className="text-base font-bold text-slate-500">หน่วย</span>
            </div>
            <p className="text-xs text-slate-500 mt-1.5">รวมทุกห้องที่จดแล้ว</p>
          </div>

          {/* Paid / Unpaid Status with Progress Bar */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-sm font-semibold text-slate-500">สถานะการชำระ</span>
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl xl:text-[28px] font-black text-slate-900 tabular-nums leading-tight">
                {paidCount} / {totalRoomsCount}
              </span>
              <span className="text-sm font-bold text-slate-500">ห้อง</span>
            </div>
            <div className="mt-2 space-y-1.5">
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                {paidPercent > 0 && (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${paidPercent}%` }}
                  />
                )}
                {partialPercent > 0 && (
                  <div
                    className="h-full bg-sky-400 transition-all duration-300"
                    style={{ width: `${partialPercent}%` }}
                  />
                )}
                {unpaidPercent > 0 && (
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${unpaidPercent}%` }}
                  />
                )}
              </div>
              <p className="text-xs font-medium text-slate-500 truncate">
                รอชำระ <strong className="text-amber-700">{unpaidCount}</strong>
                {partialCount > 0 ? (
                  <>
                    {' '}• บางส่วน <strong className="text-sky-700">{partialCount}</strong>
                  </>
                ) : null}{' '}
                • จดแล้ว {report?.recordedRooms || 0}/{totalRoomsCount}
              </p>
            </div>
          </div>
        </div>

        {/* Compact Inline Past Month Leftover Warning Strip */}
        {pastLeftoverRooms.length > 0 && (
          <div className="bg-amber-50/90 border border-amber-300 rounded-2xl px-4 py-3 flex items-center justify-between gap-4 text-amber-950 shadow-2xs">
            <div className="flex items-center gap-3 min-w-0">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <p className="text-sm text-amber-950 truncate">
                <strong className="font-extrabold">แจ้งเตือน:</strong> มีห้องพักค้างชำระจากเดือนที่แล้ว{' '}
                <strong>{pastLeftoverRooms.length} ห้อง</strong> — ยอดค้างสะสม{' '}
                <strong className="text-rose-600 font-extrabold tabular-nums">
                  ฿{totalPastLeftoverAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                </strong>{' '}
                <span className="text-amber-800">(ไม่แสดงบนใบเสร็จเดือนใหม่)</span>
              </p>
            </div>
            <span className="text-xs font-bold bg-white text-amber-900 border border-amber-300 px-3 py-1 rounded-lg shrink-0 whitespace-nowrap">
              ค้างชำระ {pastLeftoverRooms.length} ห้อง
            </span>
          </div>
        )}

        {/* Room Billing Table Card */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          {/* Table Header Toolbar with Search & Status Filter Pills */}
          <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-extrabold text-slate-900 whitespace-nowrap">
                รายการห้องพักประจำรอบบิล ({allItems.length} ห้อง)
              </h2>
              <Link
                to="/rooms"
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-0.5 whitespace-nowrap"
              >
                <span>จัดการห้องพัก</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Compact Search Input */}
              <div className="relative w-52 xl:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={desktopSearch}
                  onChange={(e) => setDesktopSearch(e.target.value)}
                  placeholder="ค้นหาห้อง / ผู้เช่า..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-400 transition-all"
                />
              </div>

              {/* Status Filter Pills */}
              <div className="inline-flex items-center gap-1.5">
                {[
                  { key: 'ALL' as const, label: `ทั้งหมด ${allItems.length}` },
                  { key: 'UNPAID' as const, label: `รอชำระ ${unpaidOrPartialCount}` },
                  { key: 'PAID' as const, label: `ชำระแล้ว ${paidCount}` },
                  { key: 'UNRECORDED' as const, label: `ยังไม่จด ${unrecordedCount}` },
                ].map((tab) => {
                  const active = desktopStatusFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setDesktopStatusFilter(tab.key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200/80'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {desktopFilteredItems.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200/80 text-xs uppercase tracking-wide font-bold">
                  <tr>
                    <th className="py-3.5 px-5">ห้อง / ผู้เช่า</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">ค่าเช่าห้อง</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">ไฟฟ้า</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">น้ำประปา</th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">ยอดรวมสุทธิ</th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">สถานะ</th>
                    <th className="py-3.5 px-5 text-right whitespace-nowrap">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {desktopFilteredItems.map(({ room, reading }) => {
                    const isRecorded = reading !== null;
                    const isPaid = reading?.status === 'PAID';
                    const isPartiallyPaid = reading?.status === 'PARTIALLY_PAID';
                    const leftoverAmt =
                      reading?.previousLeftover?.totalLeftoverAmount ||
                      room.previousLeftover?.totalLeftoverAmount ||
                      0;

                    return (
                      <tr key={room.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Room Badge & Tenant */}
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-xl font-extrabold text-sm flex items-center justify-center shrink-0 ${
                                isRecorded
                                  ? 'bg-indigo-600 text-white shadow-2xs'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {room.roomNumber}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 text-[15px] leading-tight truncate">
                                {room.tenantName || `ห้อง ${room.roomNumber}`}
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                <span>ห้อง {room.roomNumber}</span>
                                {room.floor ? <span>• ชั้น {room.floor}</span> : null}
                                {leftoverAmt > 0 && (
                                  <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold"
                                    title="มียอดค้างชำระจากเดือนก่อนหน้า"
                                  >
                                    <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                                    ค้างเดือนก่อน ฿{leftoverAmt.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Base Room Rent */}
                        <td className="py-3.5 px-4 font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                          ฿{room.basePrice.toLocaleString('th-TH')}
                        </td>

                        {/* Electricity */}
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                          {isRecorded ? (
                            <div>
                              <span className="font-bold text-amber-700">
                                {reading.electricityUnits} หน่วย
                              </span>
                              <span className="text-xs text-slate-500 block">
                                (฿{reading.electricityCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })})
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-xs">ยังไม่จดมิเตอร์</span>
                          )}
                        </td>

                        {/* Water */}
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums">
                          {isRecorded ? (
                            <div>
                              <span className="font-bold text-sky-700">
                                {reading.waterUnits} หน่วย
                              </span>
                              <span className="text-xs text-slate-500 block">
                                (฿{reading.waterCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })})
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-xs">ยังไม่จดมิเตอร์</span>
                          )}
                        </td>

                        {/* Total Amount */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap tabular-nums">
                          {isRecorded ? (
                            <div>
                              <div className="font-black text-slate-900 text-base">
                                ฿{reading.totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                              </div>
                              {(reading.commonFee > 0 || reading.trashFee > 0 || reading.otherFees !== 0) && (
                                <div className="text-[11px] text-slate-400">
                                  {reading.otherFees < 0 ? 'มีส่วนลด / ค่าบริการ' : 'รวมค่าบริการ'}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>

                        {/* Payment Status Toggle */}
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          {isRecorded ? (
                            <div className="flex flex-col items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(reading.id, reading.status)}
                                disabled={updatingReadingId === reading.id}
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                                  updatingReadingId === reading.id
                                    ? 'bg-slate-100 text-slate-700 border-slate-300 cursor-wait'
                                    : isPaid
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : isPartiallyPaid
                                    ? 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100'
                                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                }`}
                                title="คลิกเพื่อสลับสถานะ หรือคลิกดูบิลเพื่อระบุยอดชำระ/ธนาคาร"
                              >
                                {updatingReadingId === reading.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
                                ) : isPaid ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>ชำระแล้ว</span>
                                  </>
                                ) : isPartiallyPaid ? (
                                  <>
                                    <Banknote className="w-3.5 h-3.5 text-sky-600" />
                                    <span>จ่ายบางส่วน</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                                    <span>รอชำระ</span>
                                  </>
                                )}
                              </button>

                              {isPartiallyPaid && (
                                <span className="text-[11px] font-semibold text-sky-800">
                                  จ่าย ฿{(reading.paidAmount ?? 0).toLocaleString()} (ค้าง ฿{Math.max(0, reading.totalAmount - (reading.paidAmount ?? 0)).toLocaleString()})
                                </span>
                              )}

                              {reading.paymentRemark && (
                                <span className="text-[11px] text-slate-500 truncate max-w-37.5" title={reading.paymentRemark}>
                                  {reading.paymentRemark}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-500">
                              รอบันทึก
                            </span>
                          )}
                        </td>

                        {/* Action */}
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          {isRecorded ? (
                            <button
                              type="button"
                              onClick={() => handleOpenBill(reading, room)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 font-bold text-xs shadow-2xs transition-colors cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>ดูบิล</span>
                            </button>
                          ) : (
                            <Link
                              to={`/meters?month=${selectedMonth}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs transition-colors"
                            >
                              <Zap className="w-3.5 h-3.5" />
                              <span>จดมิเตอร์</span>
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-12 text-slate-500">
              <p className="text-base font-semibold">
                {allItems.length === 0
                  ? 'ยังไม่มีห้องพักในหอพักนี้'
                  : 'ไม่พบห้องพักที่ตรงกับเงื่อนไขการค้นหา'}
              </p>
              {allItems.length === 0 && (
                <Link
                  to="/rooms"
                  className="mt-3 inline-block font-bold text-indigo-600 hover:text-indigo-800 text-sm"
                >
                  + เพิ่มห้องพักแรกของคุณ
                </Link>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bill Print Modal */}
      <BillModal
        isOpen={isBillModalOpen}
        onClose={() => setIsBillModalOpen(false)}
        reading={activeBillReading}
        apartment={selectedApartment}
        apartmentName={selectedApartment.name}
        apartmentNickname={selectedApartment.nickname}
        onToggleStatus={handleToggleStatus}
        onReadingUpdated={() => fetchMonthlyData()}
        isUpdatingStatus={activeBillReading ? updatingReadingId === activeBillReading.id : false}
      />
    </div>
  );
};
