import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Gauge, Zap, DoorClosed, Building2 } from 'lucide-react';

export const BottomNav: React.FC = () => {
  const location = useLocation();

  const links = [
    { to: '/', label: 'ภาพรวม', icon: Gauge },
    { to: '/meters', label: 'จดมิเตอร์', icon: Zap },
    { to: '/rooms', label: 'ห้องพัก', icon: DoorClosed },
    { to: '/apartments', label: 'หอพัก', icon: Building2 },
  ];

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] px-2 pt-1.5 pb-1 safe-area-pb">
      <div className="flex items-center justify-around h-16 max-w-lg mx-auto">
        {links.map((link) => {
          const Icon = link.icon;
          const isActive = location.pathname === link.to;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-2xl transition-colors ${
                isActive
                  ? 'text-indigo-700 font-bold'
                  : 'text-slate-500 font-medium hover:text-slate-800'
              }`}
            >
              <div
                className={`px-3.5 py-1.5 rounded-2xl transition-all ${
                  isActive ? 'bg-indigo-100/90 text-indigo-700' : 'bg-transparent'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-[13px] mt-0.5 tracking-tight leading-none">{link.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
