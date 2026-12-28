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
} from 'lucide-react';
import { useApartment } from '../contexts/ApartmentContext.js';
import api from '../services/api.js';
import type { ApartmentMonthlyReport, MeterReading } from '../types/index.js';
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

const formatThaiShortMonth = (monthStr: string): string => {
  if (!/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const [y, m] = monthStr.split('-');
  const idx = parseInt(m, 10) - 1;
  return `${THAI_SHORT_MONTHS[idx] || m} ${parseInt(y, 10) + 543}`;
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
                        className={`min-h-[42px] rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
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
                        className="min-h-[42px] rounded-xl bg-indigo-50 active:bg-indigo-100 border border-indigo-200/80 text-indigo-700 font-bold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>ดูบิล</span>
                      </button>
                    </div>
                  ) : (
                    <Link
                      to={`/meters?month=${selectedMonth}`}
                      className="min-h-[42px] w-full rounded-xl bg-indigo-50 active:bg-indigo-100 border border-indigo-200/80 text-indigo-700 font-bold text-sm flex items-center justify-center gap-1.5 transition-colors"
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

      {/* ==================== DESKTOP VIEW (>= md) — Preserved Unchanged ==================== */}
      <div className="hidden md:block space-y-6">
      {/* Apartment Header Banner */}
      <div className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {selectedApartment.name}
            </h2>
            {selectedApartment.nickname && (
              <span className="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-base font-bold">
                {selectedApartment.nickname}
              </span>
            )}
          </div>
          <p className="text-base text-slate-500 mt-1">
            {selectedApartment.address || 'ไม่ได้ระบุที่อยู่'}
          </p>
          {/* Active rates badges */}
          <div className="flex flex-wrap items-center gap-2.5 mt-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-50 text-amber-800 text-sm sm:text-base font-semibold border border-amber-200">
              <Zap className="w-4 h-4 text-amber-600" /> ค่าไฟ: {selectedApartment.defaultElectricityRate} บ./หน่วย
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-sky-50 text-sky-800 text-sm sm:text-base font-semibold border border-sky-200">
              <Droplets className="w-4 h-4 text-sky-600" />
              {selectedApartment.waterBillingType === 'FLAT_RATE'
                ? `ค่าน้ำเหมา: ${selectedApartment.flatWaterRate} บ./เดือน`
                : `ค่าน้ำ: ${selectedApartment.defaultWaterRate} บ./หน่วย`}
            </span>
            {selectedApartment.commonFee ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 text-slate-700 text-sm sm:text-base font-medium">
                ส่วนกลาง: {selectedApartment.commonFee} บ.
              </span>
            ) : null}
            {selectedApartment.trashFee ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-sm sm:text-base font-medium border border-emerald-200">
                ค่าขยะ: {selectedApartment.trashFee} บ.
              </span>
            ) : null}
            {selectedApartment.promptPayNumber && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-indigo-50 text-indigo-700 text-sm sm:text-base font-bold border border-indigo-200">
                <QrCode className="w-4 h-4 text-indigo-600" /> พร้อมเพย์: {selectedApartment.promptPayNumber}
              </span>
            )}
          </div>
        </div>

        {/* Month Selector */}
        <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-2 bg-slate-50 p-2 sm:p-2.5 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-5 h-5 text-indigo-600 ml-1 shrink-0" />
            <span className="text-base font-bold text-slate-700 shrink-0">รอบบิล:</span>
          </div>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="flex-1 sm:flex-none min-w-0 max-w-[170px] sm:max-w-none bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <button
            onClick={fetchMonthlyData}
            className="p-2 rounded-xl text-slate-500 hover:text-indigo-600 hover:bg-white transition-colors shrink-0"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        {/* Total Revenue */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-base sm:text-lg font-semibold text-slate-600">ยอดรวมประจำเดือน</span>
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign className="w-6 h-6" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900">
            ฿{(report?.totalRevenue || 0).toLocaleString('th-TH', { minimumFractionDigits: 0 })}
          </div>
          <p className="text-sm text-slate-500 mt-1">ค่าเช่า + ค่าน้ำ + ค่าไฟ + ค่าบริการ</p>
        </div>

        {/* Electricity Consumption */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-base sm:text-lg font-semibold text-slate-600">ไฟฟ้ารวม</span>
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Zap className="w-6 h-6" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-amber-700">
            {(report?.totalElectricityUnits || 0).toLocaleString('th-TH')} <span className="text-lg font-bold text-slate-600">หน่วย</span>
          </div>
          <p className="text-sm text-slate-500 mt-1">คิดเป็นค่าไฟรวมทุกห้อง</p>
        </div>

        {/* Water Consumption */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-base sm:text-lg font-semibold text-slate-600">น้ำประปารวม</span>
            <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <Droplets className="w-6 h-6" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-sky-700">
            {(report?.totalWaterUnits || 0).toLocaleString('th-TH')} <span className="text-lg font-bold text-slate-600">หน่วย</span>
          </div>
          <p className="text-sm text-slate-500 mt-1">คิดเป็นค่าน้ำรวมทุกห้อง</p>
        </div>

        {/* Paid / Unpaid Status */}
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-base sm:text-lg font-semibold text-slate-600">สถานะการชำระ</span>
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600">
              {report?.paidCount || 0}
            </span>
            {(report?.partiallyPaidCount ?? 0) > 0 && (
              <span className="text-xs sm:text-sm font-bold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full border border-sky-200">
                {report?.partiallyPaidCount} ชำระบางส่วน
              </span>
            )}
            <span className="text-base font-medium text-slate-400">/</span>
            <span className="text-xl sm:text-2xl font-bold text-amber-600">
              {report?.unpaidCount || 0} ยังไม่จ่าย
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            จดมิเตอร์แล้ว {report?.recordedRooms || 0} จาก {report?.totalRooms || 0} ห้อง
          </p>
        </div>
      </div>

      {/* Quick Meter Action Callout */}
      <div className="bg-linear-to-r from-indigo-900 to-indigo-700 text-white rounded-3xl p-5 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg shadow-indigo-200/50">
        <div>
          <h3 className="text-xl sm:text-2xl font-black">
            📝 บันทึกมิเตอร์ประจำเดือน {selectedMonth}
          </h3>
          <p className="text-base sm:text-lg text-indigo-100 mt-1">
            เหลืออีก {report?.unrecordedRooms || 0} ห้องที่ยังไม่ได้จดมิเตอร์น้ำไฟรอบนี้
          </p>
        </div>
        <Link
          to={`/meters?month=${selectedMonth}`}
          className="w-full sm:w-auto px-7 py-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-lg flex items-center justify-center gap-2 shadow-md transition-all hover:scale-102"
        >
          <Zap className="w-6 h-6 text-slate-950" />
          <span>เปิดหน้าจดมิเตอร์ทันที</span>
          <ChevronRight className="w-5 h-5" />
        </Link>
      </div>

      {/* Past Month Leftover Warning Alert Banner */}
      {pastLeftoverRooms.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-amber-950 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-200/90 flex items-center justify-center shrink-0 text-amber-800 shadow-2xs">
              <AlertTriangle className="w-6 h-6 text-amber-700" />
            </div>
            <div>
              <div className="font-extrabold text-base sm:text-lg text-amber-950 flex items-center gap-2">
                <span>⚠️ แจ้งเตือน: มีห้องพักที่มียอดค้างชำระจากเดือนที่แล้ว ({pastLeftoverRooms.length} ห้อง)</span>
              </div>
              <p className="text-xs sm:text-sm text-amber-800 mt-0.5">
                มียอดค้างชำระสะสมรวมทั้งสิ้น <strong className="text-red-600 font-bold font-mono">฿{totalPastLeftoverAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</strong> บาท (ดูรายละเอียดและออกบิลที่แต่ละห้องด้านล่าง ยอดนี้จะไม่แสดงบนใบเสร็จเดือนใหม่)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <span className="text-xs sm:text-sm font-bold bg-white text-amber-900 border border-amber-300 px-3.5 py-1.5 rounded-xl shadow-2xs">
              ค้างชำระ {pastLeftoverRooms.length} ห้อง
            </span>
          </div>
        </div>
      )}

      {/* Room Table / Cards */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 sm:p-7 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg sm:text-2xl font-bold text-slate-900">
              รายการห้องพักประจำรอบบิล ({report?.items?.length || 0} ห้อง)
            </h3>
            <p className="text-base text-slate-500">
              แสดงสถานะค่าเช่า ค่าน้ำ ค่าไฟ ค่าบริการ และยอดรวมที่ต้องชำระ
            </p>
          </div>
          <Link
            to="/rooms"
            className="text-base font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 self-start sm:self-auto"
          >
            <span>จัดการห้องพักทั้งหมด</span>
            <ChevronRight className="w-5 h-5" />
          </Link>
        </div>

        {report?.items && report.items.length > 0 ? (
          <>
            {/* Mobile View: Stacked on new lines (< md screens) */}
            <div className="block md:hidden divide-y divide-slate-150">
              {report.items.map(({ room, reading }) => {
                const isRecorded = reading !== null;
                const isPaid = reading?.status === 'PAID';
                const isPartiallyPaid = reading?.status === 'PARTIALLY_PAID';

                return (
                  <div key={room.id} className="p-4 space-y-3 hover:bg-slate-50/70 transition-colors">
                    {/* Top Row: Room & Tenant on left, Status & Bill Button on right */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-slate-900 text-lg flex items-center gap-1.5">
                          <span>ห้อง {room.roomNumber}</span>
                          {room.floor && (
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              ชั้น {room.floor}
                            </span>
                          )}
                        </div>
                        {room.tenantName && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            ผู้เช่า: <span className="font-medium text-slate-700">{room.tenantName}</span>
                          </div>
                        )}
                        {((reading?.previousLeftover?.totalLeftoverAmount ?? 0) > 0 || (room.previousLeftover?.totalLeftoverAmount ?? 0) > 0) && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-bold mt-1">
                            <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                            <span>ค้างเดือนก่อน: ฿{(reading?.previousLeftover?.totalLeftoverAmount || room.previousLeftover?.totalLeftoverAmount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {/* Payment Status */}
                        {isRecorded ? (
                          <div className="flex flex-col items-end gap-1">
                            <button
                              onClick={() => handleToggleStatus(reading.id, reading.status)}
                              disabled={updatingReadingId === reading.id}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                                updatingReadingId === reading.id
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : isPaid
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : isPartiallyPaid
                                  ? 'bg-sky-100 text-sky-800 border-sky-300'
                                  : 'bg-amber-100 text-amber-800 border-amber-300'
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
                              <span className="text-[10px] text-sky-900 font-bold">
                                จ่าย ฿{(reading.paidAmount ?? 0).toLocaleString()} (ค้าง ฿{Math.max(0, reading.totalAmount - (reading.paidAmount ?? 0)).toLocaleString()})
                              </span>
                            )}
                            {reading.paymentRemark && (
                              <span className="text-[10px] text-slate-500 font-medium truncate max-w-[120px]" title={reading.paymentRemark}>
                                {reading.paymentRemark}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                            รอบันทึก
                          </span>
                        )}

                        {/* View Bill */}
                        {isRecorded ? (
                          <button
                            onClick={() => handleOpenBill(reading, room)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>ดูบิล</span>
                          </button>
                        ) : (
                          <Link
                            to={`/meters?month=${selectedMonth}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs transition-colors"
                          >
                            จดมิเตอร์
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Middle Row: Breakdown Details on New Line */}
                    <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-xl text-xs">
                      <div>
                        <span className="text-slate-500 block">ค่าเช่าห้อง</span>
                        <span className="font-bold text-slate-800 text-sm">
                          ฿{room.basePrice.toLocaleString('th-TH')}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">⚡ ค่าไฟฟ้า</span>
                        {isRecorded ? (
                          <div>
                            <span className="font-bold text-amber-700 block">
                              {reading.electricityUnits} หน่วย
                            </span>
                            <span className="text-[11px] text-slate-500">
                              (฿{reading.electricityCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">ยังไม่จด</span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500 block">💧 ค่าน้ำประปา</span>
                        {isRecorded ? (
                          <div>
                            <span className="font-bold text-sky-700 block">
                              {reading.waterUnits} หน่วย
                            </span>
                            <span className="text-[11px] text-slate-500">
                              (฿{reading.waterCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">ยังไม่จด</span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Row: Total Amount on New Line */}
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                      <span className="text-xs font-semibold text-slate-500">
                        ยอดรวมสุทธิ:
                      </span>
                      <div className="text-right">
                        {isRecorded ? (
                          <div className="flex items-baseline gap-1.5 justify-end">
                            <span className="text-base font-black text-indigo-950">
                              ฿{reading.totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                            </span>
                            {(reading.commonFee > 0 || reading.trashFee > 0 || reading.otherFees !== 0) && (
                              <span className="text-[10px] text-slate-400">
                                {reading.otherFees < 0 ? "(มีส่วนลด)" : "(รวมค่าบริการ)"}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (>= md screens) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm lg:text-base">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 font-semibold">
                <tr>
                  <th className="py-4 px-5">ห้อง / ผู้เช่า</th>
                  <th className="py-4 px-5">ค่าเช่าห้อง</th>
                  <th className="py-4 px-5">ไฟฟ้า (หน่วย/บาท)</th>
                  <th className="py-4 px-5">น้ำประปา (หน่วย/บาท)</th>
                  <th className="py-4 px-5 text-right">ยอดรวมสุทธิ</th>
                  <th className="py-4 px-5 text-center">สถานะ</th>
                  <th className="py-4 px-5 text-center">ใบเสร็จ / บิล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.items.map(({ room, reading }) => {
                  const isRecorded = reading !== null;
                  const isPaid = reading?.status === 'PAID';
                  const isPartiallyPaid = reading?.status === 'PARTIALLY_PAID';

                  return (
                    <tr key={room.id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Room & Tenant */}
                      <td className="py-4 px-5">
                        <div className="font-extrabold text-slate-900 text-lg">
                          ห้อง {room.roomNumber}
                        </div>
                        {room.tenantName && (
                          <div className="text-xs text-slate-500">
                            {room.tenantName}
                          </div>
                        )}
                        {((reading?.previousLeftover?.totalLeftoverAmount ?? 0) > 0 || (room.previousLeftover?.totalLeftoverAmount ?? 0) > 0) && (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold mt-1.5"
                            title="มียอดค้างชำระจากเดือนก่อนหน้า"
                          >
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span>ค้างเดือนก่อน: ฿{(reading?.previousLeftover?.totalLeftoverAmount || room.previousLeftover?.totalLeftoverAmount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                          </div>
                        )}
                      </td>

                      {/* Base Room Rent */}
                      <td className="py-4 px-5 font-semibold text-slate-800">
                        ฿{room.basePrice.toLocaleString('th-TH')}
                      </td>

                      {/* Electricity */}
                      <td className="py-4 px-5">
                        {isRecorded ? (
                          <div>
                            <span className="font-bold text-amber-700">
                              {reading.electricityUnits} หน่วย
                            </span>
                            <span className="text-sm text-slate-500 block">
                              (฿{reading.electricityCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-base italic">ยังไม่จดมิเตอร์</span>
                        )}
                      </td>

                      {/* Water */}
                      <td className="py-4 px-5">
                        {isRecorded ? (
                          <div>
                            <span className="font-bold text-sky-700">
                              {reading.waterUnits} หน่วย
                            </span>
                            <span className="text-sm text-slate-500 block">
                              (฿{reading.waterCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })})
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-base italic">ยังไม่จดมิเตอร์</span>
                        )}
                      </td>

                      {/* Total Amount */}
                      <td className="py-4 px-5 text-right font-black text-slate-900 text-xl">
                        {isRecorded ? (
                          <div>
                            <div>฿{reading.totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</div>
                            {(reading.commonFee > 0 || reading.trashFee > 0 || reading.otherFees !== 0) && (
                              <div className="text-xs text-slate-400 font-normal">
                                {reading.otherFees < 0 ? "มีส่วนลด / ค่าบริการ" : "รวมค่าบริการเพิ่มเติม"}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-base font-normal">-</span>
                        )}
                      </td>

                      {/* Payment Status Toggle */}
                      <td className="py-4 px-5 text-center">
                        {isRecorded ? (
                          <div className="flex flex-col items-center gap-1">
                            <button
                              onClick={() => handleToggleStatus(reading.id, reading.status)}
                              disabled={updatingReadingId === reading.id}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-base font-bold transition-all cursor-pointer border ${
                                updatingReadingId === reading.id
                                  ? 'bg-slate-100 text-slate-700 border-slate-300 shadow-xs cursor-wait'
                                  : isPaid
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200'
                                  : isPartiallyPaid
                                  ? 'bg-sky-100 text-sky-800 border-sky-300 hover:bg-sky-200'
                                  : 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200'
                              }`}
                              title="คลิกเพื่อสลับสถานะ หรือคลิกดูบิลเพื่อระบุยอดชำระ/ธนาคาร"
                            >
                              {updatingReadingId === reading.id ? (
                                <span className="inline-flex items-center justify-center px-4 tracking-widest text-indigo-600 font-black text-xl leading-none">
                                  <span className="animate-bounce inline-block" style={{ animationDelay: '0ms' }}>.</span>
                                  <span className="animate-bounce inline-block" style={{ animationDelay: '150ms' }}>.</span>
                                  <span className="animate-bounce inline-block" style={{ animationDelay: '300ms' }}>.</span>
                                </span>
                              ) : isPaid ? (
                                <>
                                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                                  <span>ชำระแล้ว</span>
                                </>
                              ) : isPartiallyPaid ? (
                                <>
                                  <Banknote className="w-5 h-5 text-sky-600" />
                                  <span>จ่ายบางส่วน</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="w-5 h-5 text-amber-600" />
                                  <span>รอชำระ</span>
                                </>
                              )}
                            </button>

                            {isPartiallyPaid && (
                              <span className="text-xs font-semibold text-sky-900">
                                จ่าย ฿{(reading.paidAmount ?? 0).toLocaleString()} (ค้าง ฿{Math.max(0, reading.totalAmount - (reading.paidAmount ?? 0)).toLocaleString()})
                              </span>
                            )}

                            {reading.paymentRemark && (
                              <span className="text-xs text-slate-500 font-medium truncate max-w-[160px]" title={reading.paymentRemark}>
                                {reading.paymentRemark}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-slate-400">รอบันทึก</span>
                        )}
                      </td>

                      {/* View Bill Action */}
                      <td className="py-4 px-5 text-center">
                        {isRecorded ? (
                          <button
                            onClick={() => handleOpenBill(reading, room)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-indigo-50 text-indigo-700 font-bold text-base transition-colors cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                            <span>ดูบิล</span>
                          </button>
                        ) : (
                          <Link
                            to={`/meters?month=${selectedMonth}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-base transition-colors"
                          >
                            จดมิเตอร์
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
        ) : (
          <div className="text-center py-12 text-slate-500">
            <p className="text-lg">ยังไม่มีห้องพักในหอพักนี้</p>
            <Link
              to="/rooms"
              className="mt-3 inline-block font-bold text-indigo-600 hover:text-indigo-800 text-base"
            >
              + เพิ่มห้องพักแรกของคุณ
            </Link>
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
