import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar.js';
import { BottomNav } from './BottomNav.js';
import { CreateApartmentModal } from './CreateApartmentModal.js';
import { useApartment } from '../contexts/ApartmentContext.js';
import { Building2, PlusCircle } from 'lucide-react';
import { DashboardSkeleton } from './Skeleton.js';

export const Layout: React.FC = () => {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const { apartments, isLoading, isInitialized } = useApartment();

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F6FA] text-slate-800">
      {/* Mobile/Tablet Top Header (< lg) & Desktop Fixed Left Sidebar (>= lg) */}
      <Navbar onOpenCreateApartmentModal={() => setIsCreateModalOpen(true)} />

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-3.5 pt-3.5 pb-28 md:p-6 lg:px-8 lg:py-7 lg:pb-10">
          {(isLoading || !isInitialized) && apartments.length === 0 ? (
            /* Skeleton Loading during initial load to prevent empty flash */
            <DashboardSkeleton />
          ) : isInitialized && !isLoading && apartments.length === 0 ? (
            /* Actual Empty State: only when confirmed empty */
            <div className="bg-white rounded-3xl p-8 sm:p-12 text-center max-w-xl mx-auto my-12 border border-slate-200 shadow-sm">
              <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-inner">
                <Building2 className="w-10 h-10" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-3">
                ยินดีต้อนรับสู่ระบบบริหารหอพัก
              </h2>
              <p className="text-base sm:text-lg text-slate-600 mb-8 leading-relaxed">
                คุณยังไม่มีโครงการหอพักในระบบ เริ่มต้นสร้างหอพักแรกของคุณ
                เพื่อกำหนดราคาค่าน้ำ ค่าไฟ และเพิ่มห้องพักได้เลย
              </p>
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-indigo-600 text-white font-bold text-lg hover:bg-indigo-700 shadow-md shadow-indigo-100 transition-all hover:scale-102 cursor-pointer"
              >
                <PlusCircle className="w-6 h-6" />
                <span>สร้างหอพักแรกของคุณ</span>
              </button>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      {/* Mobile & Tablet Sticky Bottom Navigation (< lg) */}
      <BottomNav />

      {/* Modal to create new apartment */}
      <CreateApartmentModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />
    </div>
  );
};
