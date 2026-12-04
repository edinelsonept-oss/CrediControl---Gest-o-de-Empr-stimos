import React, { useState } from 'react';
import {
  Menu,
  Search,
  Bell,
  Plus,
  UserPlus,
  AlertTriangle,
  Clock,
  CheckCircle2,
  X,
  MessageSquare,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDate } from '../utils/calculations';
import { generateWhatsAppMessage, openWhatsAppChat } from '../utils/whatsapp';

interface HeaderProps {
  setIsMobileOpen: (open: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({ setIsMobileOpen }) => {
  const {
    searchQuery,
    setSearchQuery,
    notifications,
    setIsLoanModalOpen,
    setIsClientModalOpen,
    clients,
    loans,
    settings,
    setSelectedLoanDetail,
    setActiveTab,
  } = useApp();

  const [isNotifDropdownOpen, setIsNotifDropdownOpen] = useState(false);

  const handleOpenNotificationLoan = (loanId: string) => {
    const foundLoan = loans.find((l) => l.id === loanId);
    if (foundLoan) {
      setSelectedLoanDetail(foundLoan);
      setActiveTab('loans');
    }
    setIsNotifDropdownOpen(false);
  };

  const handleWhatsAppReminder = (n: typeof notifications[0]) => {
    const client = clients.find((c) => c.id === n.clientId);
    const loan = loans.find((l) => l.id === n.loanId);
    if (!client || !loan) return;

    let msgType: 'lembrete_3_dias' | 'lembrete_1_dia' | 'vencimento_hoje' | 'cobranca_atraso' = 'cobranca_atraso';
    if (n.type === 'due_today') msgType = 'vencimento_hoje';
    else if (n.type === 'due_tomorrow') msgType = 'lembrete_1_dia';

    const msg = generateWhatsAppMessage(client, loan, settings, msgType);
    openWhatsAppChat(n.clientWhatsapp || client.whatsapp, msg);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#0E1629]/95 backdrop-blur-md border-b border-[#1F2D4D] px-4 lg:px-8 py-3.5 flex items-center justify-between gap-4">
      {/* Left side: Mobile menu & Search */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          type="button"
          onClick={() => setIsMobileOpen(true)}
          className="lg:hidden p-2 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-lg hover:bg-[#17223B] cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-6 h-6" />
        </button>

        {/* Global Search input */}
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C8AA6]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por cliente, CPF, telefone..."
            className="w-full bg-[#151F36] border border-[#253659] focus:border-[#4B6496] text-[#F7F2E8] placeholder-[#7C8AA6] text-sm rounded-xl pl-10 pr-4 py-2 outline-none transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A7B3C9] hover:text-[#F7F2E8]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Right side: Quick neutral actions & Notification dropdown */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setIsClientModalOpen(true)}
          className="hidden sm:flex items-center gap-1.5 bg-[#17223B] hover:bg-[#1F2E4F] text-[#F7F2E8] font-medium text-xs px-3 py-2 rounded-xl transition-all border border-[#2A3D66] cursor-pointer whitespace-nowrap"
        >
          <UserPlus className="w-3.5 h-3.5 text-[#A7B3C9]" />
          <span>Cadastrar Cliente</span>
        </button>

        <button
          type="button"
          onClick={() => setIsLoanModalOpen(true)}
          className="flex items-center gap-1.5 bg-[#17223B] hover:bg-[#1F2E4F] text-[#F7F2E8] border border-[#2A3D66] font-semibold text-xs px-3.5 py-2 rounded-xl transition-all cursor-pointer active:scale-98 whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-[#A7B3C9]" />
          <span className="hidden sm:inline">Novo Empréstimo</span>
          <span className="sm:hidden">Novo</span>
        </button>

        {/* Notifications Dropdown Container */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsNotifDropdownOpen(!isNotifDropdownOpen)}
            className="relative p-2 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-xl hover:bg-[#17223B] transition-all border border-transparent hover:border-[#2A3D66] cursor-pointer"
            aria-label="Notificações"
          >
            <Bell className="w-5 h-5" />
            {notifications.length > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-[#C44545] text-[#F7F2E8] font-bold text-[10px] rounded-full flex items-center justify-center shadow-md tabular-nums">
                {notifications.length}
              </span>
            )}
          </button>

          {/* Notifications Dropdown Panel */}
          {isNotifDropdownOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#111A2E] border border-[#253659] rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="p-3.5 bg-[#151F36] border-b border-[#253659] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#A7B3C9]" />
                  <h3 className="text-sm font-bold text-[#F7F2E8]">Central de Cobranças</h3>
                </div>
                <span className="text-xs bg-[#2C1822] text-[#EB8F8F] px-2 py-0.5 rounded-full font-semibold tabular-nums">
                  {notifications.length} Alerta(s)
                </span>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[#1F2D4D]">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-[#A7B3C9] text-xs">
                    <CheckCircle2 className="w-8 h-8 text-[#7C8AA6] mx-auto mb-2 opacity-80" />
                    Nenhum empréstimo em atraso ou vencendo hoje!
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className="p-3.5 hover:bg-[#17223B]/70 transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="flex-1 cursor-pointer" onClick={() => handleOpenNotificationLoan(n.loanId)}>
                        <div className="flex items-center gap-1.5 mb-1">
                          {n.type === 'overdue' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#2C1822] text-[#EB8F8F]">
                              <AlertTriangle className="w-3 h-3" /> ATRASADO ({n.delayDays}d)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-[#262319] text-[#E5C67A]">
                              <Clock className="w-3 h-3" /> VENCIMENTO HOJE
                            </span>
                          )}
                          <span className="text-xs text-[#A7B3C9]">{formatDate(n.dueDate)}</span>
                        </div>
                        <p className="text-sm font-semibold text-[#F7F2E8] leading-tight">{n.clientName}</p>
                        <p className="text-xs text-[#A7B3C9] mt-0.5">
                          Saldo devedor:{' '}
                          <span className="font-bold text-[#F7F2E8] tabular-nums">{formatCurrency(n.amountDue)}</span>
                          {n.fineAmount > 0 && (
                            <span className="text-[#EB8F8F] text-[11px] block tabular-nums">
                              + Multa acum: {formatCurrency(n.fineAmount)}
                            </span>
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleWhatsAppReminder(n)}
                        title="Enviar cobrança via WhatsApp"
                        className="bg-[#17223B] hover:bg-[#1F2E4F] text-[#F7F2E8] border border-[#2C3E66] p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0"
                      >
                        <MessageSquare className="w-4 h-4 text-[#A7B3C9]" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="p-2.5 bg-[#151F36] border-t border-[#253659] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('loans');
                    setIsNotifDropdownOpen(false);
                  }}
                  className="text-xs text-[#A7B3C9] hover:text-[#F7F2E8] hover:underline font-semibold cursor-pointer"
                >
                  Ver todos os empréstimos &rarr;
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
