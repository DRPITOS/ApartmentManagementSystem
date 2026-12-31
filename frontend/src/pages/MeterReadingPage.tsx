import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Zap,
  RefreshCw,
  RotateCcw,
  Droplets,
  CheckCircle,
  Save,
  Calendar,
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Receipt,
  FileText,
} from 'lucide-react';
import { useApartment } from '../contexts/ApartmentContext.js';
import api from '../services/api.js';
import type { MeterReading, PreviousLeftoverInfo } from '../types';
import { MeterReadingSkeleton } from '../components/Skeleton.js';
import { BillModal } from '../components/BillModal.js';

interface RoomReadingState {
  isResetElec?: boolean;
  originalPreviousElectricity?: string;
  isResetWater?: boolean;
  originalPreviousWater?: string;
  roomId: string;
  roomNumber: string;
  floor: number | null;
  basePrice: number;
  tenantName: string | null;
  tenantPhone: string | null;
  previousElectricity: string;
  currentElectricity: string;
  electricityRate: number;
  previousWater: string;
  currentWater: string;
  waterRate: number;
  waterBillingType: 'PER_UNIT' | 'FLAT_RATE';
  flatWaterRate: number;
  commonFee: number | string;
  trashFee: number | string;
  otherFees: number | string;
  otherFeesNote: string;
  slipNote: string;
  isSaved: boolean;
  isSaving: boolean;
  error?: string | null;
  lastReadingId?: string;
  lastReading?: MeterReading | null;
  previousLeftover?: PreviousLeftoverInfo | null;
}

export const MeterReadingPage: React.FC = () => {
  const { selectedApartment, isLoading: isApartmentLoading } = useApartment();
  const [searchParams, setSearchParams] = useSearchParams();

  const [selectedMonth, setSelectedMonth] = useState(() => {
    return (
      searchParams.get('month') ||
      (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      })()
    );
  });

  const [readingDate, setReadingDate] = useState(() => {
    return new Date().toISOString().split('T')[0];
  });

  const [roomStates, setRoomStates] = useState<RoomReadingState[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [globalMessage, setGlobalMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [expandedFeesRoomIds, setExpandedFeesRoomIds] = useState<Record<string, boolean>>({});

  // Bill modal for instant preview
  const [activeBillReading, setActiveBillReading] = useState<MeterReading | null>(null);
  const [isBillModalOpen, setIsBillModalOpen] = useState(false);

  // Mobile & desktop floor/status filters
  const [mobileFilter, setMobileFilter] = useState<'ALL' | 'UNSAVED' | number>('ALL');
  const [desktopFilter, setDesktopFilter] = useState<'ALL' | 'UNSAVED' | number>('ALL');

  // Load rooms and previous/current readings
  const loadData = async () => {
    if (!selectedApartment) return;
    setIsLoading(true);
    setGlobalMessage(null);

    try {
      // Get current month report with baseline data computed by server
      const monthlyRes = await api.get(
        `/meters/apartment/${selectedApartment.id}?month=${selectedMonth}`,
      );
      const monthlyItems: { room: any; reading: MeterReading | null }[] = monthlyRes.data.items;

      if (monthlyItems.length > 0) {
        const firstWithDate = monthlyItems.find((item) => item.reading?.readingDate);
        if (firstWithDate?.reading?.readingDate) {
          try {
            setReadingDate(new Date(firstWithDate.reading.readingDate).toISOString().split('T')[0]);
          } catch {}
        }
      }

      const states: RoomReadingState[] = [];

      for (const item of monthlyItems) {
        const r = item.room;
        const existingReading = item.reading;

        const electricityRate =
          r.customElectricityRate ?? selectedApartment.defaultElectricityRate ?? 7.0;
        const waterRate =
          r.customWaterRate ?? selectedApartment.defaultWaterRate ?? 18.0;
        const waterBillingType = selectedApartment.waterBillingType || 'PER_UNIT';
        const flatWaterRate = selectedApartment.flatWaterRate ?? 100;
        const defaultCommonFee = selectedApartment.commonFee ?? 0;
        const defaultTrashFee = selectedApartment.trashFee ?? 0;
        const defaultOtherFee = selectedApartment.defaultOtherFee ?? 0;
        const defaultOtherFeeNote = selectedApartment.defaultOtherFeeNote ?? '';
        const defaultRemarkTemplate = selectedApartment.remarkTemplate ?? '';

        // Baseline numbers from previous record or room initial meter setting
        const baselineElec = String(r.baselineElectricity ?? r.initialElectricity ?? 0);
        const baselineWater = String(r.baselineWater ?? r.initialWater ?? 0);

        if (existingReading) {
          states.push({
            roomId: r.id,
            roomNumber: r.roomNumber,
            floor: r.floor ?? 1,
            basePrice: existingReading.baseRentPrice ?? r.basePrice,
            tenantName: r.tenantName ?? null,
            tenantPhone: r.tenantPhone ?? null,
            previousElectricity: String(existingReading.previousElectricity),
            currentElectricity: String(existingReading.currentElectricity),
            electricityRate: existingReading.electricityRate ?? electricityRate,
            previousWater: String(existingReading.previousWater),
            currentWater: String(existingReading.currentWater),
            waterRate: existingReading.waterRate ?? waterRate,
            waterBillingType,
            flatWaterRate,
            commonFee: (existingReading.commonFee !== undefined && existingReading.commonFee !== null) ? existingReading.commonFee : defaultCommonFee,
            trashFee: (existingReading.trashFee !== undefined && existingReading.trashFee !== null) ? existingReading.trashFee : defaultTrashFee,
            otherFees: (existingReading.otherFees !== undefined && existingReading.otherFees !== null) ? existingReading.otherFees : defaultOtherFee,
            otherFeesNote: existingReading.otherFeesNote || defaultOtherFeeNote,
            slipNote: existingReading.note || defaultRemarkTemplate,
            isSaved: true,
            isSaving: false,
            lastReadingId: existingReading.id,
            lastReading: existingReading,
            previousLeftover: (r as any).previousLeftover || existingReading?.previousLeftover || null,
          });
        } else {
          states.push({
            roomId: r.id,
            roomNumber: r.roomNumber,
            floor: r.floor ?? 1,
            basePrice: r.basePrice,
            tenantName: r.tenantName ?? null,
            tenantPhone: r.tenantPhone ?? null,
            previousElectricity: baselineElec,
            currentElectricity: '', // Let user put only the new number!
            electricityRate,
            previousWater: baselineWater,
            currentWater: '', // Let user put only the new number!
            waterRate,
            waterBillingType,
            flatWaterRate,
            commonFee: defaultCommonFee,
            trashFee: defaultTrashFee,
            otherFees: defaultOtherFee,
            otherFeesNote: defaultOtherFeeNote,
            slipNote: defaultRemarkTemplate,
            isSaved: false,
            isSaving: false,
            previousLeftover: (r as any).previousLeftover || null,
          });
        }
      }

      setRoomStates(states);
    } catch (err) {
      console.error('Error loading meter data:', err);
      setGlobalMessage({ type: 'error', text: 'ไม่สามารถโหลดข้อมูลห้องพักและมิเตอร์ได้' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedApartment?.id, selectedMonth]);

  const handleMonthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newMonth = e.target.value;
    setSelectedMonth(newMonth);
    setSearchParams({ month: newMonth });
  };

  const stepMonth = (delta: number) => {
    if (!/^\d{4}-\d{2}$/.test(selectedMonth)) return;
    const [yStr, mStr] = selectedMonth.split('-');
    const date = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1 + delta, 1);
    const nextMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    setSelectedMonth(nextMonth);
    setSearchParams({ month: nextMonth });
  };

  const handleInputChange = (
    roomId: string,
    field: keyof RoomReadingState,
    value: any,
  ) => {
    setRoomStates((prev) =>
      prev.map((item) => {
        if (item.roomId !== roomId) return item;
        return {
          ...item,
          [field]: value,
          isSaved: false,
          error: null,
        };
      }),
    );
  };

  const toggleResetMeter = (roomId: string, type: 'electricity' | 'water') => {
    setRoomStates((prev) =>
      prev.map((r) => {
        if (r.roomId !== roomId) return r;
        if (type === 'electricity') {
          const nextState = !r.isResetElec;
          return {
            ...r,
            isResetElec: nextState,
            originalPreviousElectricity: r.originalPreviousElectricity ?? r.previousElectricity,
            previousElectricity: nextState ? '0' : (r.originalPreviousElectricity ?? r.previousElectricity),
            isSaved: false,
            error: null,
          };
        } else {
          const nextState = !r.isResetWater;
          return {
            ...r,
            isResetWater: nextState,
            originalPreviousWater: r.originalPreviousWater ?? r.previousWater,
            previousWater: nextState ? '0' : (r.originalPreviousWater ?? r.previousWater),
            isSaved: false,
            error: null,
          };
        }
      }),
    );
  };

  const toggleFeesExpanded = (roomId: string) => {
    setExpandedFeesRoomIds((prev) => ({
      ...prev,
      [roomId]: !prev[roomId],
    }));
  };

  // Calculation helpers
  const calculateRoom = (state: RoomReadingState) => {
    const prevE = parseFloat(state.previousElectricity) || 0;
    const currE = parseFloat(state.currentElectricity);
    const hasCurrE = !isNaN(currE);
    const eUnits = hasCurrE && currE >= prevE ? Math.round((currE - prevE) * 100) / 100 : 0;
    const eCost = Math.round(eUnits * state.electricityRate * 100) / 100;

    const prevW = parseFloat(state.previousWater) || 0;
    const currW = parseFloat(state.currentWater);
    const hasCurrW = !isNaN(currW);
    const wUnits = hasCurrW && currW >= prevW ? Math.round((currW - prevW) * 100) / 100 : 0;

    let wCost;
    if (state.waterBillingType === 'FLAT_RATE') {
      wCost = state.flatWaterRate;
    } else {
      wCost = Math.round(wUnits * state.waterRate * 100) / 100;
    }

    const basePrice = parseFloat(String(state.basePrice)) || 0;
    const commonFee = parseFloat(String(state.commonFee)) || 0;
    const trashFee = parseFloat(String(state.trashFee)) || 0;
    const otherFees = parseFloat(String(state.otherFees)) || 0;
    const total = Math.max(0, Math.round((basePrice + eCost + wCost + commonFee + trashFee + otherFees) * 100) / 100);

    return { eUnits, eCost, wUnits, wCost, basePrice, commonFee, trashFee, otherFees, total, hasCurrE, hasCurrW };
  };

  // Single room save
  const handleSaveSingleRoom = async (roomId: string) => {
    const state = roomStates.find((r) => r.roomId === roomId);
    if (!state) return;

    // Syntax validation
    const prevE = parseFloat(state.previousElectricity) || 0;
    const currE = parseFloat(state.currentElectricity);
    const prevW = parseFloat(state.previousWater) || 0;
    const currW = parseFloat(state.currentWater);
    const baseP = parseFloat(String(state.basePrice));

    if (isNaN(currE) || currE < 0) {
      setRoomError(roomId, 'กรุณากรอกเลขมิเตอร์ไฟใหม่ให้ถูกต้อง');
      return;
    }
    if (currE < prevE) {
      setRoomError(roomId, `เลขมิเตอร์ไฟใหม่ (${currE}) ต้องไม่น้อยกว่าเลขครั้งก่อน (${prevE})`);
      return;
    }

    if (isNaN(currW) || currW < 0) {
      setRoomError(roomId, 'กรุณากรอกเลขมิเตอร์น้ำใหม่ให้ถูกต้อง');
      return;
    }
    if (currW < prevW) {
      setRoomError(roomId, `เลขมิเตอร์น้ำใหม่ (${currW}) ต้องไม่น้อยกว่าเลขครั้งก่อน (${prevW})`);
      return;
    }

    if (isNaN(baseP) || baseP < 0) {
      setRoomError(roomId, 'ราคาค่าเช่าห้องต้องไม่ติดลบ');
      return;
    }

    // Set saving
    setRoomStates((prev) =>
      prev.map((r) => (r.roomId === roomId ? { ...r, isSaving: true, error: null } : r)),
    );

    try {
      const res = await api.post('/meters', {
        roomId: state.roomId,
        billingMonth: selectedMonth,
        readingDate,
        previousElectricity: prevE,
        currentElectricity: currE,
        electricityRate: state.electricityRate,
        previousWater: prevW,
        currentWater: currW,
        waterRate: state.waterRate,
        baseRentPrice: baseP,
        commonFee: parseFloat(String(state.commonFee)) || 0,
        trashFee: parseFloat(String(state.trashFee)) || 0,
        otherFees: !isNaN(parseFloat(String(state.otherFees))) ? parseFloat(String(state.otherFees)) : 0,
        otherFeesNote: state.otherFeesNote.trim() || undefined,
        note: state.slipNote.trim() || undefined,
      });

      setRoomStates((prev) =>
        prev.map((r) =>
          r.roomId === roomId
            ? {
                ...r,
                isSaving: false,
                isSaved: true,
                lastReadingId: res.data.id,
                lastReading: res.data,
                error: null,
              }
            : r,
        ),
      );
    } catch (err: any) {
      const msg = err.response?.data?.message || 'เกิดข้อผิดพลาดในการบันทึกมิเตอร์';
      setRoomError(roomId, msg);
    }
  };

  const setRoomError = (roomId: string, error: string) => {
    setRoomStates((prev) =>
      prev.map((r) => (r.roomId === roomId ? { ...r, isSaving: false, error } : r)),
    );
  };

  // Save all rooms batch
  const handleSaveAll = async () => {
    if (!selectedApartment) return;

    // Validate that rooms have inputs
    const unenteredRooms = roomStates.filter(
      (r) => r.currentElectricity.trim() === '' || r.currentWater.trim() === '',
    );
    if (unenteredRooms.length > 0) {
      setGlobalMessage({
        type: 'error',
        text: `กรุณากรอกเลขมิเตอร์ใหม่ให้ครบทุกห้อง (ห้องที่ยังไม่ได้กรอก: ${unenteredRooms.map((r) => r.roomNumber).join(', ')})`,
      });
      return;
    }

    // Validate all rooms
    for (const r of roomStates) {
      const prevE = parseFloat(r.previousElectricity) || 0;
      const currE = parseFloat(r.currentElectricity);
      const prevW = parseFloat(r.previousWater) || 0;
      const currW = parseFloat(r.currentWater);
      if (currE < prevE) {
        setGlobalMessage({
          type: 'error',
          text: `ห้อง ${r.roomNumber}: เลขมิเตอร์ไฟใหม่ (${currE}) ต้องไม่น้อยกว่าเลขครั้งก่อน (${prevE})`,
        });
        return;
      }
      if (currW < prevW) {
        setGlobalMessage({
          type: 'error',
          text: `ห้อง ${r.roomNumber}: เลขมิเตอร์น้ำใหม่ (${currW}) ต้องไม่น้อยกว่าเลขครั้งก่อน (${prevW})`,
        });
        return;
      }
    }

    setIsLoading(true);
    setGlobalMessage(null);

    try {
      const batchPayload = {
        apartmentId: selectedApartment.id,
        billingMonth: selectedMonth,
        readingDate,
        readings: roomStates.map((r) => ({
          roomId: r.roomId,
          readingDate,
          previousElectricity: parseFloat(r.previousElectricity) || 0,
          currentElectricity: parseFloat(r.currentElectricity) || 0,
          previousWater: parseFloat(r.previousWater) || 0,
          currentWater: parseFloat(r.currentWater) || 0,
          baseRentPrice: parseFloat(String(r.basePrice)) || 0,
          commonFee: parseFloat(String(r.commonFee)) || 0,
          trashFee: parseFloat(String(r.trashFee)) || 0,
          otherFees: !isNaN(parseFloat(String(r.otherFees))) ? parseFloat(String(r.otherFees)) : 0,
          otherFeesNote: r.otherFeesNote.trim() || undefined,
          note: r.slipNote.trim() || undefined,
        })),
      };

      await api.post('/meters/batch', batchPayload);
      setGlobalMessage({ type: 'success', text: `บันทึกมิเตอร์ทุกห้องประจำเดือน ${selectedMonth} สำเร็จเรียบร้อย!` });
      await loadData();
    } catch (err: any) {
      setGlobalMessage({
        type: 'error',
        text: err.response?.data?.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูลแบบกลุ่ม',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenSlip = (state: RoomReadingState) => {
    if (!state.lastReading) return;
    setActiveBillReading({
      ...state.lastReading,
      readingDate: readingDate ? new Date(readingDate).toISOString() : state.lastReading.readingDate,
      commonFee: (state.lastReading.commonFee !== undefined && state.lastReading.commonFee !== null) ? state.lastReading.commonFee : (!isNaN(parseFloat(String(state.commonFee))) ? parseFloat(String(state.commonFee)) : (selectedApartment?.commonFee ?? 0)),
      trashFee: (state.lastReading.trashFee !== undefined && state.lastReading.trashFee !== null) ? state.lastReading.trashFee : (!isNaN(parseFloat(String(state.trashFee))) ? parseFloat(String(state.trashFee)) : (selectedApartment?.trashFee ?? 0)),
      otherFees: (state.lastReading.otherFees !== undefined && state.lastReading.otherFees !== null) ? state.lastReading.otherFees : (!isNaN(parseFloat(String(state.otherFees))) ? parseFloat(String(state.otherFees)) : (selectedApartment?.defaultOtherFee ?? 0)),
      otherFeesNote: state.lastReading.otherFeesNote || state.otherFeesNote || selectedApartment?.defaultOtherFeeNote || '',
      note: state.lastReading.note || state.slipNote || selectedApartment?.remarkTemplate || '',
      previousLeftover: state.previousLeftover || state.lastReading.previousLeftover,
      room: {
        id: state.roomId,
        roomNumber: state.roomNumber,
        floor: state.floor,
        basePrice: state.basePrice,
        tenantName: state.tenantName,
        tenantPhone: state.tenantPhone,
        apartmentId: selectedApartment?.id || '',
        status: 'OCCUPIED',
        apartment: selectedApartment || undefined,
      },
    });
    setIsBillModalOpen(true);
  };

  if ((isApartmentLoading && !selectedApartment) || (isLoading && roomStates.length === 0)) {
    return <MeterReadingSkeleton />;
  }

  if (!selectedApartment) {
    return (
      <div className="text-center py-12">
        <p className="text-xl text-slate-600">กรุณาเลือกหอพักก่อนจดมิเตอร์</p>
      </div>
    );
  }

  // Mobile derived metrics & floor filters
  const savedRoomsCount = roomStates.filter((r) => r.isSaved).length;
  const unsavedRoomsCount = roomStates.length - savedRoomsCount;
  const meterProgressPercent =
    roomStates.length > 0 ? Math.round((savedRoomsCount / roomStates.length) * 100) : 0;
  const availableFloors = Array.from(
    new Set(roomStates.map((r) => r.floor ?? 1)),
  ).sort((a, b) => a - b);

  const filteredMobileRoomStates = roomStates.filter((r) => {
    if (mobileFilter === 'ALL') return true;
    if (mobileFilter === 'UNSAVED') return !r.isSaved;
    return (r.floor ?? 1) === mobileFilter;
  });

  const filteredDesktopRoomStates = roomStates.filter((r) => {
    if (desktopFilter === 'ALL') return true;
    if (desktopFilter === 'UNSAVED') return !r.isSaved;
    return (r.floor ?? 1) === desktopFilter;
  });

  const formatDesktopThaiMonth = (monthStr: string) => {
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    if (!/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
    const [y, m] = monthStr.split('-');
    return `${months[parseInt(m, 10) - 1] || m} ${parseInt(y, 10) + 543}`;
  };

  const formatDesktopThaiDate = (dateStr: string) => {
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
  };

  const formatShortThaiMonth = (monthStr: string) => {
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    if (!/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
    const [y, m] = monthStr.split('-');
    const shortYear = String(parseInt(y, 10) + 543).slice(-2);
    return `${months[parseInt(m, 10) - 1] || m} ${shortYear}`;
  };

  const formatShortThaiDate = (dateStr: string) => {
    const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return `${d.getDate()} ${months[d.getMonth()]}`;
  };

  return (
    <div className="space-y-6">
      {/* ==================== MOBILE VIEW (< md) ==================== */}
      <div className="md:hidden space-y-3.5 pb-4">
        {/* Compact Control Bar: Month, Date, Progress & Floor Filters */}
        <div className="bg-white rounded-3xl p-4 border border-slate-200/90 shadow-xs space-y-3">
          {/* Date Pills Row */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="relative flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 cursor-pointer">
              <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
              <div className="min-w-0 leading-tight">
                <span className="block text-[11px] font-semibold text-slate-500">รอบบิล</span>
                <span className="block text-sm font-extrabold text-slate-900 truncate">
                  {formatShortThaiMonth(selectedMonth)}
                </span>
              </div>
              <input
                type="month"
                value={selectedMonth}
                onChange={handleMonthChange}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                aria-label="เลือกรอบบิล"
              />
            </label>

            <label className="relative flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 cursor-pointer">
              <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="min-w-0 leading-tight">
                <span className="block text-[11px] font-semibold text-slate-500">จดวันที่</span>
                <span className="block text-sm font-extrabold text-slate-900 truncate">
                  {formatShortThaiDate(readingDate)}
                </span>
              </div>
              <input
                type="date"
                value={readingDate}
                onChange={(e) => setReadingDate(e.target.value)}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                aria-label="เลือกวันที่จดมิเตอร์"
              />
            </label>
          </div>

          {/* Progress Bar + Quick Save All Action */}
          <div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${meterProgressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 mt-2">
              <span className="text-xs font-bold text-slate-700">
                จดแล้ว <span className="text-emerald-700">{savedRoomsCount}</span> / {roomStates.length} ห้อง ({meterProgressPercent}%)
              </span>
              {roomStates.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 active:bg-indigo-700 text-white font-bold text-xs shadow-xs disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>บันทึกทั้งหมด</span>
                </button>
              )}
            </div>
          </div>

          {/* Floor & Unsaved Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setMobileFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                mobileFilter === 'ALL'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              ทุกชั้น
            </button>
            {availableFloors.map((floor) => (
              <button
                key={floor}
                type="button"
                onClick={() => setMobileFilter(floor)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  mobileFilter === floor
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                ชั้น {floor}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMobileFilter('UNSAVED')}
              className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                mobileFilter === 'UNSAVED'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              ยังไม่จด ({unsavedRoomsCount})
            </button>
          </div>
        </div>

        {/* Mobile Global Message */}
        {globalMessage && (
          <div
            className={`p-3.5 rounded-2xl border font-bold text-sm flex items-start gap-2 ${
              globalMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {globalMessage.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            )}
            <span>{globalMessage.text}</span>
          </div>
        )}

        {/* Streamlined Door-to-Door Room Cards */}
        {filteredMobileRoomStates.length > 0 ? (
          <div className="space-y-3.5">
            {filteredMobileRoomStates.map((state) => {
              const { eUnits, eCost, wUnits, wCost, commonFee, trashFee, otherFees, total } =
                calculateRoom(state);
              const isFeesExpanded = expandedFeesRoomIds[state.roomId] || false;

              return (
                <div
                  key={state.roomId}
                  className={`bg-white rounded-3xl p-4 border-2 transition-all space-y-3 ${
                    state.isSaved
                      ? 'border-emerald-300 shadow-xs'
                      : 'border-slate-200/90 shadow-sm'
                  }`}
                >
                  {/* Compact Card Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl font-black text-base flex items-center justify-center shrink-0 ${
                          state.isSaved
                            ? 'bg-emerald-600 text-white'
                            : 'bg-indigo-600 text-white'
                        }`}
                      >
                        {state.roomNumber}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-slate-900 text-base truncate">
                            ห้อง {state.roomNumber}
                          </span>
                          {state.isSaved && (
                            <span className="inline-flex items-center gap-0.5 text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full shrink-0">
                              <Check className="w-3 h-3" /> บันทึกแล้ว
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-medium text-slate-500 truncate">
                          {state.tenantName || 'ห้องว่าง'} • เช่า ฿{state.basePrice.toLocaleString('th-TH')}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-lg font-black text-indigo-700 leading-none">
                        ฿{total.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-400">ยอดรวมบิล</span>
                    </div>
                  </div>

                  {/* Error Message */}
                  {state.error && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-xs flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{state.error}</span>
                    </div>
                  )}

                  {/* Electricity Compact Box */}
                  <div className="bg-amber-50/75 border border-amber-200 rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-950">
                        <Zap className="w-4 h-4 text-amber-600" />
                        <span>ไฟฟ้า ({state.electricityRate} บ./หน่วย)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleResetMeter(state.roomId, 'electricity')}
                        className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                          state.isResetElec
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100/90 text-amber-800'
                        }`}
                        title={state.isResetElec ? 'ยกเลิกการรีเซ็ต' : 'เปลี่ยนมิเตอร์/รีเซ็ต'}
                      >
                        {state.isResetElec ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>ยกเลิก</span>
                          </>
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {state.isResetElec ? (
                        <div className="relative flex-1">
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            placeholder="0"
                            value={state.previousElectricity}
                            onChange={(e) =>
                              handleInputChange(state.roomId, 'previousElectricity', e.target.value)
                            }
                            className="w-full bg-white border-2 border-amber-500 rounded-xl px-2.5 py-2 text-base font-bold text-amber-950 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleInputChange(state.roomId, 'previousElectricity', '0')}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded"
                          >
                            =0
                          </button>
                        </div>
                      ) : (
                        <div className="flex-1 bg-slate-100/95 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-600 truncate">
                          ก่อน: <span className="text-slate-900">{state.previousElectricity}</span>
                        </div>
                      )}

                      <span className="text-slate-400 font-bold shrink-0">→</span>

                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min={parseFloat(state.previousElectricity) || 0}
                        placeholder={`≥ ${state.previousElectricity || 0}`}
                        value={state.currentElectricity}
                        onChange={(e) =>
                          handleInputChange(state.roomId, 'currentElectricity', e.target.value)
                        }
                        className="flex-1 min-w-0 bg-white border-2 border-amber-400 rounded-xl px-3 py-2 text-lg font-extrabold text-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-300"
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs font-bold text-amber-900 pt-0.5">
                      <span>ใช้ไป {eUnits} หน่วย</span>
                      <span className="text-sm font-extrabold">
                        = ฿{eCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  {/* Water Compact Box */}
                  <div className="bg-sky-50/75 border border-sky-200 rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-sky-950">
                        <Droplets className="w-4 h-4 text-sky-600" />
                        <span>
                          น้ำประปา (
                          {state.waterBillingType === 'FLAT_RATE'
                            ? `เหมา ${state.flatWaterRate} บ.`
                            : `${state.waterRate} บ./หน่วย`}
                          )
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleResetMeter(state.roomId, 'water')}
                        className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                          state.isResetWater
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-sky-100/90 text-sky-800'
                        }`}
                        title={state.isResetWater ? 'ยกเลิกการรีเซ็ต' : 'เปลี่ยนมิเตอร์/รีเซ็ต'}
                      >
                        {state.isResetWater ? (
                          <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>ยกเลิก</span>
                          </>
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {state.isResetWater ? (
                        <div className="relative flex-1">
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            placeholder="0"
                            value={state.previousWater}
                            onChange={(e) =>
                              handleInputChange(state.roomId, 'previousWater', e.target.value)
                            }
                            className="w-full bg-white border-2 border-sky-500 rounded-xl px-2.5 py-2 text-base font-bold text-sky-950 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleInputChange(state.roomId, 'previousWater', '0')}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] bg-sky-100 text-sky-800 font-bold px-1.5 py-0.5 rounded"
                          >
                            =0
                          </button>
                        </div>
                      ) : (
                        <div className="flex-1 bg-slate-100/95 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-600 truncate">
                          ก่อน: <span className="text-slate-900">{state.previousWater}</span>
                        </div>
                      )}

                      <span className="text-slate-400 font-bold shrink-0">→</span>

                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min={parseFloat(state.previousWater) || 0}
                        placeholder={`≥ ${state.previousWater || 0}`}
                        value={state.currentWater}
                        onChange={(e) =>
                          handleInputChange(state.roomId, 'currentWater', e.target.value)
                        }
                        className="flex-1 min-w-0 bg-white border-2 border-sky-400 rounded-xl px-3 py-2 text-lg font-extrabold text-sky-950 focus:outline-none focus:ring-2 focus:ring-sky-300"
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs font-bold text-sky-900 pt-0.5">
                      <span>
                        {state.waterBillingType === 'FLAT_RATE'
                          ? 'เหมาจ่ายรายเดือน'
                          : `ใช้ไป ${wUnits} หน่วย`}
                      </span>
                      <span className="text-sm font-extrabold">
                        = ฿{wCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  {/* Collapsible Extra Fees & Slip Note */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleFeesExpanded(state.roomId)}
                      className="flex items-center justify-between w-full px-3 py-2.5 rounded-xl bg-slate-50 active:bg-slate-100 border border-slate-200/80 text-slate-700 font-bold text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="truncate">ค่าบริการเพิ่มเติม & หมายเหตุ</span>
                        {(commonFee > 0 || trashFee > 0 || otherFees !== 0 || state.slipNote) && (
                          <span className="bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded text-[10px] shrink-0">
                            มีข้อมูล
                          </span>
                        )}
                      </span>
                      {isFeesExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isFeesExpanded && (
                      <div className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              ส่วนกลาง
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              value={state.commonFee}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'commonFee', e.target.value)
                              }
                              className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              ค่าขยะ
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              value={state.trashFee}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'trashFee', e.target.value)
                              }
                              className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              อื่นๆ (+/-)
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              value={state.otherFees}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'otherFees', e.target.value)
                              }
                              className="w-full bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-sm font-bold text-slate-900"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            รายละเอียดค่าใช้จ่ายอื่นๆ
                          </label>
                          <input
                            type="text"
                            placeholder="เช่น ค่าที่จอดรถ, ค่าล้างแอร์"
                            value={state.otherFeesNote}
                            onChange={(e) =>
                              handleInputChange(state.roomId, 'otherFeesNote', e.target.value)
                            }
                            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            หมายเหตุบนสลิป
                          </label>
                          <textarea
                            rows={2}
                            placeholder="ข้อความบนสลิปของห้องนี้"
                            value={state.slipNote}
                            onChange={(e) =>
                              handleInputChange(state.roomId, 'slipNote', e.target.value)
                            }
                            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm text-slate-900"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Action Buttons */}
                  <div className={state.isSaved && state.lastReading ? 'grid grid-cols-2 gap-2.5' : ''}>
                    <button
                      type="button"
                      onClick={() => handleSaveSingleRoom(state.roomId)}
                      disabled={state.isSaving}
                      className={`w-full min-h-11.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-xs ${
                        state.isSaved
                          ? 'bg-slate-100 active:bg-slate-200 text-slate-800 border border-slate-200'
                          : 'bg-emerald-600 active:bg-emerald-700 text-white'
                      }`}
                    >
                      {state.isSaving ? (
                        <span>กำลังบันทึก...</span>
                      ) : state.isSaved ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span>อัปเดต</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4" />
                          <span>บันทึกห้อง {state.roomNumber}</span>
                        </>
                      )}
                    </button>

                    {state.isSaved && state.lastReading && (
                      <button
                        type="button"
                        onClick={() => handleOpenSlip(state)}
                        className="w-full min-h-11.5 rounded-xl bg-indigo-50 active:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>ดูสลิปบิล</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-500">
            <p className="text-base font-semibold">
              {roomStates.length === 0 ? 'ยังไม่มีห้องพักในหอพักนี้' : 'ไม่มีห้องพักในตัวกรองนี้'}
            </p>
          </div>
        )}
      </div>

      {/* ==================== DESKTOP VIEW (>= md) ==================== */}
      <div className="hidden md:block space-y-5">
        {/* Sticky Meter Control Toolbar */}
        <div className="sticky top-4 z-20 bg-white/95 backdrop-blur-md rounded-2xl p-4 xl:p-5 border border-slate-200/90 shadow-sm space-y-3">
          {/* Top Row: Title on Left, Month/Date/SaveAll on Right */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-slate-900 tracking-tight leading-tight whitespace-nowrap">
                  จดมิเตอร์น้ำ - ไฟฟ้า
                </h1>
                <span className="hidden 2xl:inline-flex bg-indigo-50 text-indigo-700 border border-indigo-200/80 px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap">
                  {selectedApartment.name}
                  {selectedApartment.nickname ? ` (${selectedApartment.nickname})` : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <strong className="text-slate-700">{selectedApartment.defaultElectricityRate} บ./น.</strong>
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Droplets className="w-3.5 h-3.5 text-sky-500" />
                  <strong className="text-slate-700">
                    {selectedApartment.waterBillingType === 'FLAT_RATE'
                      ? `เหมา ${selectedApartment.flatWaterRate} บ./ด.`
                      : `${selectedApartment.defaultWaterRate} บ./น.`}
                  </strong>
                </span>
                {selectedApartment.commonFee ? (
                  <>
                    <span>•</span>
                    <span className="whitespace-nowrap">
                      ส่วนกลาง <strong className="text-slate-700">{selectedApartment.commonFee} บ.</strong>
                    </span>
                  </>
                ) : null}
                {selectedApartment.trashFee ? (
                  <>
                    <span>•</span>
                    <span className="whitespace-nowrap">
                      ขยะ <strong className="text-slate-700">{selectedApartment.trashFee} บ.</strong>
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {/* Aligned Non-Overlapping Controls */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Month Stepper Pill */}
              <div className="inline-flex items-center bg-slate-50 border border-slate-200/90 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => stepMonth(-1)}
                  className="w-7 h-7 rounded-lg hover:bg-white text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="เดือนก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <label className="relative inline-flex items-center justify-center px-2 min-w-23 h-7 text-xs font-bold text-slate-900 whitespace-nowrap cursor-pointer hover:text-indigo-700">
                  <span>{formatDesktopThaiMonth(selectedMonth)}</span>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={handleMonthChange}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                    aria-label="เลือกรอบบิล"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => stepMonth(1)}
                  className="w-7 h-7 rounded-lg hover:bg-white text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="เดือนถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Reading Date Pill */}
              <label className="relative inline-flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/90 rounded-xl px-3 h-9 text-xs font-bold text-slate-800 whitespace-nowrap cursor-pointer transition-colors">
                <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-slate-500 font-semibold">จดวันที่:</span>
                <span>{formatDesktopThaiDate(readingDate)}</span>
                <input
                  type="date"
                  value={readingDate}
                  onChange={(e) => setReadingDate(e.target.value)}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  title="วันที่จดมิเตอร์ (ค่าเริ่มต้นคือวันนี้ สามารถปรับเปลี่ยนได้ตามต้องการ)"
                />
              </label>

              {/* Save All Primary CTA */}
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={isLoading || roomStates.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm shadow-indigo-200/80 transition-all disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>บันทึกทั้งหมด ({roomStates.length} ห้อง)</span>
              </button>
            </div>
          </div>

          {/* Bottom Row: Floor/Status Filter Pills + Live Progress Bar */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDesktopFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                  desktopFilter === 'ALL'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200/80'
                }`}
              >
                ทุกชั้น ({roomStates.length})
              </button>
              {availableFloors.map((floor) => {
                const floorCount = roomStates.filter((r) => (r.floor ?? 1) === floor).length;
                const active = desktopFilter === floor;
                return (
                  <button
                    key={floor}
                    type="button"
                    onClick={() => setDesktopFilter(floor)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200/80'
                    }`}
                  >
                    ชั้น {floor} ({floorCount})
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setDesktopFilter('UNSAVED')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                  desktopFilter === 'UNSAVED'
                    ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                }`}
              >
                ยังไม่จด ({unsavedRoomsCount})
              </button>
            </div>

            {/* Live Progress Indicator */}
            <div className="flex items-center gap-3">
              <div className="w-28 xl:w-36 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${meterProgressPercent}%` }}
                />
              </div>
              <span className="text-xs font-bold text-slate-700 whitespace-nowrap tabular-nums">
                จดแล้ว <strong className="text-emerald-700">{savedRoomsCount}</strong> / {roomStates.length} ห้อง ({meterProgressPercent}%)
              </span>
            </div>
          </div>
        </div>

        {/* Global Alerts */}
        {globalMessage && (
          <div
            className={`p-4 rounded-2xl border font-bold text-sm flex items-center gap-2.5 ${
              globalMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {globalMessage.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span>{globalMessage.text}</span>
          </div>
        )}

        {/* Streamlined Desktop Room Meter Cards */}
        {filteredDesktopRoomStates.length > 0 ? (
          <div className="space-y-4">
            {filteredDesktopRoomStates.map((state) => {
              const { eUnits, eCost, wUnits, wCost, basePrice, commonFee, trashFee, otherFees, total } =
                calculateRoom(state);
              const isFeesExpanded = expandedFeesRoomIds[state.roomId] || false;

              return (
                <div
                  key={state.roomId}
                  className={`bg-white rounded-2xl p-5 border-2 transition-all space-y-4 ${
                    state.isSaved
                      ? 'border-emerald-300/90 shadow-xs'
                      : 'border-slate-200/90 shadow-xs hover:border-indigo-200'
                  }`}
                >
                  {/* Compact Room Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl font-black text-base flex items-center justify-center shrink-0 shadow-2xs ${
                          state.isSaved
                            ? 'bg-emerald-600 text-white'
                            : 'bg-indigo-600 text-white'
                        }`}
                      >
                        {state.roomNumber}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-lg font-extrabold text-slate-900 leading-tight">
                            ห้อง {state.roomNumber}
                          </span>
                          <span className="text-sm font-medium text-slate-500">
                            • {state.tenantName || 'ห้องว่าง'}
                          </span>
                          {state.floor && (
                            <span className="text-xs font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md">
                              ชั้น {state.floor}
                            </span>
                          )}
                          {state.isSaved && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                              <Check className="w-3.5 h-3.5 text-emerald-600" /> บันทึกแล้ว
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Live Total + Slip & Save Actions */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="flex items-baseline gap-1.5 mr-1">
                        <span className="text-xs font-semibold text-slate-500">รวมบิล</span>
                        <span className="text-xl font-black text-indigo-700 tabular-nums">
                          ฿{total.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      {state.isSaved && state.lastReading && (
                        <button
                          type="button"
                          onClick={() => handleOpenSlip(state)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200/90 text-sm font-bold transition-colors shadow-2xs cursor-pointer whitespace-nowrap"
                        >
                          <Receipt className="w-4 h-4" />
                          <span>ดูสลิปบิล</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSaveSingleRoom(state.roomId)}
                        disabled={state.isSaving}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-colors shadow-2xs cursor-pointer whitespace-nowrap ${
                          state.isSaved
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {state.isSaving ? (
                          <span>กำลังบันทึก...</span>
                        ) : state.isSaved ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-600" />
                            <span>อัปเดต</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-4 h-4" />
                            <span>บันทึกห้องนี้</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Error message for room */}
                  {state.error && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-sm flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{state.error}</span>
                    </div>
                  )}

                  {/* 2-Column Side-by-Side Electricity & Water Boxes */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {/* Electricity Box */}
                    <div className="bg-amber-50/60 border border-amber-200/90 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="font-bold text-amber-950 text-sm">มิเตอร์ไฟฟ้า</span>
                          <span className="text-xs font-bold text-amber-800 bg-amber-100/90 px-2 py-0.5 rounded-md">
                            {state.electricityRate} บ./หน่วย
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleResetMeter(state.roomId, 'electricity')}
                          className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            state.isResetElec
                              ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                              : 'bg-white/80 text-amber-800 hover:bg-amber-100 border border-amber-200/80'
                          }`}
                          title={state.isResetElec ? 'ยกเลิกการรีเซ็ต และใช้เลขครั้งก่อนเดิม' : 'คลิกเพื่อรีเซ็ตเลขมิเตอร์ กรณีเปลี่ยนมิเตอร์ใหม่'}
                        >
                          {state.isResetElec ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>ยกเลิก</span>
                            </>
                          ) : (
                            <>
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>รีเซ็ต</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {state.isResetElec ? (
                          <div className="relative flex-1 min-w-0">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0"
                              value={state.previousElectricity}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'previousElectricity', e.target.value)
                              }
                              className="w-full bg-white border-2 border-amber-500 rounded-xl px-3 py-2 text-base font-bold text-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-300"
                            />
                            <button
                              type="button"
                              onClick={() => handleInputChange(state.roomId, 'previousElectricity', '0')}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-xs bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold px-2 py-0.5 rounded cursor-pointer"
                            >
                              = 0
                            </button>
                          </div>
                        ) : (
                          <div className="flex-1 min-w-0 bg-white/80 border border-slate-200/90 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-500 flex items-center justify-between gap-2">
                            <span className="truncate">เลขครั้งก่อน:</span>
                            <strong className="text-base font-extrabold text-slate-800 tabular-nums">
                              {state.previousElectricity}
                            </strong>
                          </div>
                        )}

                        <span className="text-slate-400 font-bold shrink-0">→</span>

                        <input
                          type="number"
                          step="0.01"
                          min={parseFloat(state.previousElectricity) || 0}
                          placeholder={`เลขจดใหม่ (≥ ${state.previousElectricity || 0})`}
                          value={state.currentElectricity}
                          onChange={(e) =>
                            handleInputChange(state.roomId, 'currentElectricity', e.target.value)
                          }
                          className="flex-1 min-w-0 bg-white border-2 border-amber-400 rounded-xl px-3.5 py-2 text-lg font-extrabold text-amber-950 tabular-nums focus:outline-none focus:ring-2 focus:ring-amber-300"
                        />
                      </div>

                      <div className="flex items-center justify-between text-sm pt-1 border-t border-amber-200/60">
                        <span className="font-medium text-amber-900">
                          ใช้ไป <strong className="font-extrabold text-amber-800 tabular-nums">{eUnits}</strong> หน่วย
                        </span>
                        <span className="font-extrabold text-amber-950 text-base tabular-nums">
                          = ฿{eCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>

                    {/* Water Box */}
                    <div className="bg-sky-50/60 border border-sky-200/90 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Droplets className="w-4 h-4 text-sky-600 shrink-0" />
                          <span className="font-bold text-sky-950 text-sm">มิเตอร์น้ำประปา</span>
                          <span className="text-xs font-bold text-sky-800 bg-sky-100/90 px-2 py-0.5 rounded-md">
                            {state.waterBillingType === 'FLAT_RATE'
                              ? `เหมาจ่าย ${state.flatWaterRate} บ.`
                              : `${state.waterRate} บ./หน่วย`}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleResetMeter(state.roomId, 'water')}
                          className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            state.isResetWater
                              ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                              : 'bg-white/80 text-sky-800 hover:bg-sky-100 border border-sky-200/80'
                          }`}
                          title={state.isResetWater ? 'ยกเลิกการรีเซ็ต และใช้เลขครั้งก่อนเดิม' : 'คลิกเพื่อรีเซ็ตเลขมิเตอร์ กรณีเปลี่ยนมิเตอร์ใหม่'}
                        >
                          {state.isResetWater ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>ยกเลิก</span>
                            </>
                          ) : (
                            <>
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>รีเซ็ต</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {state.isResetWater ? (
                          <div className="relative flex-1 min-w-0">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0"
                              value={state.previousWater}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'previousWater', e.target.value)
                              }
                              className="w-full bg-white border-2 border-sky-500 rounded-xl px-3 py-2 text-base font-bold text-sky-950 focus:outline-none focus:ring-2 focus:ring-sky-300"
                            />
                            <button
                              type="button"
                              onClick={() => handleInputChange(state.roomId, 'previousWater', '0')}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-xs bg-sky-100 hover:bg-sky-200 text-sky-800 font-bold px-2 py-0.5 rounded cursor-pointer"
                            >
                              = 0
                            </button>
                          </div>
                        ) : (
                          <div className="flex-1 min-w-0 bg-white/80 border border-slate-200/90 rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-500 flex items-center justify-between gap-2">
                            <span className="truncate">เลขครั้งก่อน:</span>
                            <strong className="text-base font-extrabold text-slate-800 tabular-nums">
                              {state.previousWater}
                            </strong>
                          </div>
                        )}

                        <span className="text-slate-400 font-bold shrink-0">→</span>

                        <input
                          type="number"
                          step="0.01"
                          min={parseFloat(state.previousWater) || 0}
                          placeholder={`เลขจดใหม่ (≥ ${state.previousWater || 0})`}
                          value={state.currentWater}
                          onChange={(e) =>
                            handleInputChange(state.roomId, 'currentWater', e.target.value)
                          }
                          className="flex-1 min-w-0 bg-white border-2 border-sky-400 rounded-xl px-3.5 py-2 text-lg font-extrabold text-sky-950 tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-300"
                        />
                      </div>

                      <div className="flex items-center justify-between text-sm pt-1 border-t border-sky-200/60">
                        <span className="font-medium text-sky-900">
                          {state.waterBillingType === 'FLAT_RATE' ? (
                            <span>เหมาจ่ายรายเดือน</span>
                          ) : (
                            <>
                              ใช้ไป <strong className="font-extrabold text-sky-800 tabular-nums">{wUnits}</strong> หน่วย
                            </>
                          )}
                        </span>
                        <span className="font-extrabold text-sky-950 text-base tabular-nums">
                          = ฿{wCost.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Slim Footer: Extra Fees Accordion Trigger + Inline Cost Breakdown */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleFeesExpanded(state.roomId)}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>ค่าขยะ, ส่วนกลาง, ค่าอื่นๆ & หมายเหตุบนสลิป</span>
                        {(commonFee > 0 || trashFee > 0 || otherFees !== 0 || state.slipNote) && (
                          <span className="bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded text-[11px]">
                            มีข้อมูล
                          </span>
                        )}
                        {isFeesExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </button>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
                        <span>
                          เช่า <strong className="text-slate-800">฿{basePrice.toLocaleString('th-TH')}</strong>
                        </span>
                        <span>+</span>
                        <span>
                          ไฟ <strong className="text-slate-800">฿{eCost.toLocaleString('th-TH')}</strong>
                        </span>
                        <span>+</span>
                        <span>
                          น้ำ <strong className="text-slate-800">฿{wCost.toLocaleString('th-TH')}</strong>
                        </span>
                        {commonFee > 0 && (
                          <>
                            <span>+</span>
                            <span>
                              ส่วนกลาง <strong className="text-slate-800">฿{commonFee}</strong>
                            </span>
                          </>
                        )}
                        {trashFee > 0 && (
                          <>
                            <span>+</span>
                            <span>
                              ขยะ <strong className="text-slate-800">฿{trashFee}</strong>
                            </span>
                          </>
                        )}
                        {otherFees !== 0 && (
                          <>
                            <span>{otherFees > 0 ? '+' : ''}</span>
                            <span>
                              อื่นๆ <strong className="text-slate-800">฿{otherFees}</strong>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {isFeesExpanded && (
                      <div className="p-4 bg-slate-50/80 border border-slate-200 rounded-2xl space-y-3.5">
                        <div className="grid grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              ค่าส่วนกลาง (บาท)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={state.commonFee}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'commonFee', e.target.value)
                              }
                              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              ค่าขยะ (บาท)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={state.trashFee}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'trashFee', e.target.value)
                              }
                              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              ค่าใช้จ่ายอื่นๆ (บาท, ติดลบได้)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              value={state.otherFees}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'otherFees', e.target.value)
                              }
                              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              หมายเหตุสำหรับค่าใช้จ่ายอื่นๆ (แสดงในรายการบิล)
                            </label>
                            <input
                              type="text"
                              placeholder="เช่น ค่าที่จอดรถ, ค่าล้างแอร์, ค่าคีย์การ์ด"
                              value={state.otherFeesNote}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'otherFeesNote', e.target.value)
                              }
                              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              หมายเหตุบนสลิปสำหรับห้องนี้ (Remarks on Slip)
                            </label>
                            <textarea
                              rows={2}
                              placeholder="ข้อความหมายเหตุที่จะพิมพ์ลงบนสลิปของห้องนี้"
                              value={state.slipNote}
                              onChange={(e) =>
                                handleInputChange(state.roomId, 'slipNote', e.target.value)
                              }
                              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/90 text-slate-500">
            <p className="text-base font-semibold">
              {roomStates.length === 0
                ? 'ยังไม่มีห้องพักในหอพักนี้'
                : 'ไม่พบห้องพักในตัวกรองที่เลือก'}
            </p>
          </div>
        )}
      </div>

      {/* Bill Preview Modal */}
      <BillModal
        isOpen={isBillModalOpen}
        onClose={() => setIsBillModalOpen(false)}
        reading={activeBillReading}
        apartment={selectedApartment}
        apartmentName={selectedApartment.name}
        apartmentNickname={selectedApartment.nickname}
      />
    </div>
  );
};
