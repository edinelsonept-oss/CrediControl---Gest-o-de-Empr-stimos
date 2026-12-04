import React from 'react';
import {
  LayoutDashboard,
  Users,
  Banknote,
  FileBarChart,
  MapPin,
  Settings,
  Shield,
  Sun,
  Moon,
  PlusCircle,
  X,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { verifyLoansDueToday } from '../utils/dueDateVerifier';
import { getTodayIso } from '../utils/calculations';
import { BrandMascot } from './BrandMascot';

interface SidebarProps {
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isMobileOpen, setIsMobileOpen }) => {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    settings,
    toggleTheme,
    setIsLoanModalOpen,
    notifications,
    loans,
    clients,
    logout,
  } = useApp();

  const today = getTodayIso();
  const dueTodayResult = React.useMemo(() => {
    return verifyLoansDueToday(loans, clients, today, settings.defaultDailyFine);
  }, [loans, clients, today, settings.defaultDailyFine]);

  const overdueCount = notifications.filter((n) => n.type === 'overdue').length;
  const dueTodayCount = dueTodayResult.loansDueTodayCount;

  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      badge: currentUser.role === 'admin' && dueTodayCount > 0 ? `${dueTodayCount} hoje` : undefined,
      badgeColor: 'bg-[#25241D] text-[#E5C67A] border border-[#4E4527]',
    },
    { id: 'clients', label: 'Clientes', icon: Users },
    {
      id: 'loans',
      label: 'Empréstimos',
      icon: Banknote,
      badge: overdueCount > 0 ? `${overdueCount} em atraso` : undefined,
      badgeColor: 'bg-[#2C1822] text-[#EB8F8F] border border-[#5A2B39]',
    },
    { id: 'reports', label: 'Relatórios PDF/Excel', icon: FileBarChart },
    { id: 'map', label: 'Mapa de Clientes', icon: MapPin },
    ...(currentUser.role === 'admin'
      ? [{ id: 'employees', label: 'Funcionários & Acessos', icon: UserCheck }]
      : []),
    { id: 'settings', label: 'Configurações', icon: Settings },
  ];

  const handleNavClick = (tabId: string) => {
    setActiveTab(tabId);
    setIsMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-[#060A14]/75 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 bg-[#0E1629] border-r border-[#1F2D4D] text-[#F7F2E8] flex flex-col justify-between transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Header / Branding */}
        <div className="p-5 border-b border-[#1F2D4D] flex items-center justify-between">
          <button
            type="button"
            className="flex items-center gap-3 cursor-pointer text-left"
            onClick={() => handleNavClick('dashboard')}
          >
            <div className="w-11 h-11 rounded-xl bg-[#17223B] border border-[#2A3D66] flex items-center justify-center shrink-0">
              <BrandMascot size={34} />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight text-[#F7F2E8] flex items-center gap-1.5 font-['Outfit']">
                CrediControl
              </h1>
              <p className="text-xs text-[#A7B3C9] font-medium">Gestão de Empréstimos</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-2 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-lg hover:bg-[#17223B]"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Actions (neutral secondary so active screen owns the single accent CTA) */}
        <div className="p-4 space-y-2">
          <button
            type="button"
            onClick={() => {
              setIsLoanModalOpen(true);
              setIsMobileOpen(false);
            }}
            className="w-full bg-[#17223B] hover:bg-[#1F2E4F] text-[#F7F2E8] border border-[#2C3E66] font-semibold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-all text-sm cursor-pointer active:scale-98"
          >
            <PlusCircle className="w-4 h-4 text-[#A7B3C9]" />
            <span>Novo Empréstimo</span>
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#182542] text-[#F7F2E8] border-l-3 border-[#F7F2E8]'
                    : 'text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#141F36]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-5 h-5 ${isActive ? 'text-[#F7F2E8]' : 'text-[#7C8AA6]'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                      item.badgeColor || 'bg-[#2C1822] text-[#EB8F8F]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Profile & Footer Controls */}
        <div className="p-4 border-t border-[#1F2D4D] bg-[#0B1120]/60 space-y-3">
          {/* User Role Info */}
          <div className="bg-[#141F36] border border-[#253659] rounded-xl p-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <img
                src={currentUser.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-[#324773] shrink-0"
              />
              <div className="overflow-hidden">
                <p className="text-xs font-semibold text-[#F7F2E8] truncate">{currentUser.name}</p>
                <p className="text-[11px] text-[#A7B3C9] capitalize flex items-center gap-1">
                  <Shield className="w-3 h-3 text-[#A7B3C9]" /> {currentUser.role === 'admin' ? 'Administrador' : 'Funcionário'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              title="Sair do sistema"
              className="p-2 text-[#A7B3C9] hover:text-[#EB8F8F] hover:bg-[#2C1822] rounded-lg transition-all cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* Theme & Version summary */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex items-center gap-2 text-xs text-[#A7B3C9] hover:text-[#F7F2E8] p-1.5 rounded-lg hover:bg-[#17223B] cursor-pointer"
            >
              {settings.theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-[#A7B3C9]" /> Modo Claro
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-[#A7B3C9]" /> Modo Escuro
                </>
              )}
            </button>
            <span className="text-[10px] text-[#7C8AA6]">v2.4.0</span>
          </div>
        </div>
      </aside>
    </>
  );
};
