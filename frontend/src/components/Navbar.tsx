import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Building2,
  Gauge,
  Zap,
  DoorClosed,
  Settings2,
  LogOut,
  User,
  Plus,
  ChevronDown,
  Check,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.js';
import { useApartment } from '../contexts/ApartmentContext.js';
import { Modal } from './Modal.js';

interface NavbarProps {
  onOpenCreateApartmentModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenCreateApartmentModal }) => {
  const { owner, logout } = useAuth();
  const { apartments, selectedApartment, setSelectedApartment } = useApartment();
  const location = useLocation();
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);

  const navLinks = [
    { to: '/', label: 'ภาพรวม', icon: Gauge },
    { to: '/meters', label: 'จดมิเตอร์', icon: Zap },
    { to: '/rooms', label: 'ห้องพัก', icon: DoorClosed },
    { to: '/apartments', label: 'ตั้งค่าหอพัก', icon: Settings2 },
  ];

  const ownerInitial = (owner?.name || 'เ').trim().charAt(0).toUpperCase();

  return (
    <>
      {/* ==================== MOBILE & TABLET TOP HEADER (< lg) ==================== */}
      <header className="lg:hidden sticky top-0 z-40 bg-white/95 md:bg-white backdrop-blur-md md:backdrop-blur-none border-b border-slate-200/80 md:border-slate-200 shadow-xs">
        {/* Mobile Compact Header (< md) — Preserved Unchanged */}
        <div className="md:hidden px-3.5 h-15 flex items-center justify-between gap-2">
          {apartments.length > 0 && selectedApartment ? (
            <button
              type="button"
              onClick={() => setIsSwitcherOpen(true)}
              className="flex items-center gap-2 bg-indigo-50/90 active:bg-indigo-100 border border-indigo-200/90 rounded-2xl px-3 py-2 max-w-[78%] transition-colors cursor-pointer"
              aria-label="เปลี่ยนหอพัก"
            >
              <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <Building2 className="w-3.5 h-3.5" />
              </div>
              <span className="text-sm font-bold text-indigo-950 truncate">
                {selectedApartment.name}
                {selectedApartment.nickname ? ` (${selectedApartment.nickname})` : ''}
              </span>
              <ChevronDown className="w-4 h-4 text-indigo-600 shrink-0" />
            </button>
          ) : (
            <Link to="/" className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <span className="text-base font-extrabold text-slate-900">
                ระบบบริหารหอพัก
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={logout}
            className="w-10 h-10 rounded-full bg-slate-100 active:bg-rose-100 text-slate-600 hover:text-rose-600 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            title={`ออกจากระบบ (${owner?.name || 'เจ้าของหอพัก'})`}
            aria-label="ออกจากระบบ"
          >
            <LogOut className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Tablet Compact Top Bar (md to < lg, paired with BottomNav) */}
        <div className="hidden md:flex lg:hidden items-center justify-between gap-3 px-6 h-16">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="text-left">
                <span className="block text-base font-bold text-slate-900 leading-tight whitespace-nowrap">
                  Apartment System
                </span>
                <span className="block text-xs font-medium text-indigo-600 whitespace-nowrap">
                  ระบบบริหารหอพัก
                </span>
              </div>
            </Link>

            {apartments.length > 0 && (
              <div className="flex items-center bg-indigo-50/80 border border-indigo-200 rounded-xl px-3 py-1.5 min-w-0 max-w-[240px]">
                <Building2 className="w-4 h-4 text-indigo-700 mr-1.5 shrink-0" />
                <select
                  className="bg-transparent text-sm font-bold text-indigo-950 focus:outline-none cursor-pointer w-full min-w-0 truncate"
                  value={selectedApartment?.id || ''}
                  onChange={(e) => {
                    const found = apartments.find((a) => a.id === e.target.value);
                    if (found) setSelectedApartment(found);
                  }}
                >
                  {apartments.map((apt) => (
                    <option key={apt.id} value={apt.id}>
                      {apt.name} {apt.nickname ? `(${apt.nickname})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenCreateApartmentModal}
              className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-600 hover:bg-indigo-100 bg-indigo-50 px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="เพิ่มหอพักใหม่"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มหอพัก</span>
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <span className="text-sm font-bold text-slate-800 block leading-tight whitespace-nowrap">
                {owner?.name || 'เจ้าของหอพัก'}
              </span>
              <span className="text-xs text-slate-500 block max-w-[150px] truncate">
                {owner?.email}
              </span>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-semibold text-sm transition-colors shrink-0 cursor-pointer"
              title="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
              <span>ออก</span>
            </button>
          </div>
        </div>
      </header>

      {/* ==================== DESKTOP FIXED LEFT SIDEBAR (>= lg) ==================== */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200/90 sticky top-0 h-screen z-30 select-none">
        {/* Brand Logo */}
        <div className="px-5 pt-5 pb-4">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200/70 group-hover:scale-105 transition-transform shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="block text-base font-extrabold text-slate-900 leading-tight truncate">
                Apartment System
              </span>
              <span className="block text-xs font-medium text-indigo-600 truncate mt-0.5">
                ระบบบริหารหอพัก
              </span>
            </div>
          </Link>
        </div>

        {/* Property Switcher Card */}
        <div className="px-4 pb-4 border-b border-slate-100 space-y-2">
          {apartments.length > 0 && (
            <div className="flex items-center bg-indigo-50/75 hover:bg-indigo-50 border border-indigo-200/90 rounded-xl px-3 py-2.5 transition-colors">
              <Building2 className="w-4 h-4 text-indigo-600 mr-2 shrink-0" />
              <select
                aria-label="เลือกหอพัก"
                className="bg-transparent text-sm font-bold text-indigo-950 focus:outline-none cursor-pointer w-full min-w-0 truncate"
                value={selectedApartment?.id || ''}
                onChange={(e) => {
                  const found = apartments.find((a) => a.id === e.target.value);
                  if (found) setSelectedApartment(found);
                }}
              >
                {apartments.map((apt) => (
                  <option key={apt.id} value={apt.id}>
                    {apt.name} {apt.nickname ? `(${apt.nickname})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenCreateApartmentModal}
            className="w-full flex items-center justify-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50/80 py-2 px-3 rounded-xl transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่มหอพักใหม่</span>
          </button>
        </div>

        {/* Vertical Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[15px] transition-all ${
                  isActive
                    ? 'bg-indigo-600 text-white font-bold shadow-sm shadow-indigo-200'
                    : 'text-slate-600 font-semibold hover:text-indigo-700 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Bottom Pinned User Profile & Logout */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/60 space-y-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 font-extrabold text-sm flex items-center justify-center shrink-0 border border-indigo-200/80">
              {ownerInitial || <User className="w-4 h-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-slate-900 truncate leading-tight">
                {owner?.name || 'เจ้าของหอพัก'}
              </div>
              <div className="text-xs text-slate-500 truncate mt-0.5">
                {owner?.email}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-sm border border-rose-200/70 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </aside>

      {/* Mobile Apartment Switcher Bottom Sheet */}
      <Modal
        isOpen={isSwitcherOpen}
        onClose={() => setIsSwitcherOpen(false)}
        title="เลือกหอพัก"
        subtitle={owner ? `${owner.name} (${owner.email})` : undefined}
        maxWidth="max-w-md"
      >
        <div className="space-y-2.5">
          {apartments.map((apt) => {
            const isCurrent = selectedApartment?.id === apt.id;
            return (
              <button
                key={apt.id}
                type="button"
                onClick={() => {
                  setSelectedApartment(apt);
                  setIsSwitcherOpen(false);
                }}
                className={`w-full text-left p-3.5 rounded-2xl border-2 flex items-center justify-between gap-3 transition-all cursor-pointer ${
                  isCurrent
                    ? 'bg-indigo-50/80 border-indigo-500 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-indigo-200'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      isCurrent
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-base truncate flex items-center gap-1.5">
                      <span className="truncate">{apt.name}</span>
                      {apt.nickname && (
                        <span className="text-xs font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full shrink-0">
                          {apt.nickname}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      ⚡ {apt.defaultElectricityRate} บ. • 💧{' '}
                      {apt.waterBillingType === 'FLAT_RATE'
                        ? `เหมา ${apt.flatWaterRate} บ.`
                        : `${apt.defaultWaterRate} บ.`}
                      {apt.totalRooms !== undefined ? ` • ${apt.totalRooms} ห้อง` : ''}
                    </div>
                  </div>
                </div>
                {isCurrent && (
                  <div className="w-7 h-7 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" />
                  </div>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setIsSwitcherOpen(false);
              onOpenCreateApartmentModal();
            }}
            className="w-full mt-2 flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-indigo-600 active:bg-indigo-700 text-white font-bold text-base shadow-sm cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>เพิ่มหอพักใหม่</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsSwitcherOpen(false);
              logout();
            }}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl border border-rose-200 bg-rose-50/70 text-rose-700 font-bold text-sm cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </Modal>
    </>
  );
};
