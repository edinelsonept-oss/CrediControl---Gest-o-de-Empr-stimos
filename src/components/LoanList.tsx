import React, { useState } from 'react';
import {
  Banknote,
  Search,
  Plus,
  Filter,
  Send,
  DollarSign,
  Calendar,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FilterStatus, Loan } from '../types';
import { formatCurrency, formatDate, getLoanFinancialSummary, getTodayIso, getDateOffsetIso } from '../utils/calculations';
import { generateWhatsAppMessage, openWhatsAppChat } from '../utils/whatsapp';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

export const LoanList: React.FC = () => {
  const {
    loans,
    clients,
    settings,
    deleteLoan,
    filterStatus,
    setFilterStatus,
    searchQuery,
    setSearchQuery,
    setIsLoanModalOpen,
    setSelectedLoanDetail,
    setActiveLoanForPayment,
    setIsPaymentModalOpen,
  } = useApp();

  const [loanToDelete, setLoanToDelete] = useState<Loan | null>(null);

  const today = getTodayIso();
  const tomorrow = getDateOffsetIso(1);

  const filteredLoans = loans.filter((loan) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      loan.clientName.toLowerCase().includes(q) ||
      loan.clientPhone.includes(q) ||
      loan.clientWhatsapp.includes(q);

    if (!matchesSearch) return false;

    const summary = getLoanFinancialSummary(loan, today, settings.defaultDailyFine);

    if (filterStatus === 'todos') return true;
    if (filterStatus === 'em_dia') return summary.status === 'em_dia' && !summary.isPaid && !summary.isOverdue;
    if (filterStatus === 'em_atraso') return summary.isOverdue;
    if (filterStatus === 'quitado') return summary.isPaid;
    if (filterStatus === 'vencendo_hoje') return loan.dueDate === today && !summary.isPaid;
    if (filterStatus === 'vencendo_amanha') return loan.dueDate === tomorrow && !summary.isPaid;

    return true;
  });

  const handleWhatsApp = (loan: Loan, e: React.MouseEvent) => {
    e.stopPropagation();
    const client = clients.find((c) => c.id === loan.clientId);
    if (!client) return;
    const summary = getLoanFinancialSummary(loan, today, settings.defaultDailyFine);
    const msgType = summary.isOverdue
      ? 'cobranca_atraso'
      : loan.dueDate === today
      ? 'vencimento_hoje'
      : 'lembrete_1_dia';
    const msg = generateWhatsAppMessage(client, loan, settings, msgType);
    openWhatsAppChat(client.whatsapp, msg);
  };

  const handleRegisterPaymentClick = (loan: Loan, e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveLoanForPayment(loan);
    setIsPaymentModalOpen(true);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header (Single primary accent button) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2.5">
            <Banknote className="w-7 h-7 text-[#A7B3C9]" /> Gestão de Empréstimos & Contratos
          </h2>
          <p className="text-[#A7B3C9] text-sm mt-0.5">
            Controle de vencimentos, parcelas, juros automáticos de 30% e multas por atraso (R$ 20/dia).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsLoanModalOpen(true)}
          className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-bold text-sm px-4 py-2.5 rounded-2xl shadow-lg transition-all flex items-center gap-2 cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[3]" /> Novo Empréstimo
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#111A2E] p-4 rounded-2xl border border-[#253659] flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C8AA6]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por cliente ou telefone..."
            className="w-full bg-[#17223B] border border-[#253659] focus:border-[#4B6496] text-[#F7F2E8] placeholder-[#7C8AA6] text-sm rounded-xl pl-10 pr-4 py-2 outline-none transition-all"
          />
        </div>

        {/* Status Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          <span className="text-xs text-[#A7B3C9] font-semibold flex items-center gap-1 mr-1">
            <Filter className="w-3.5 h-3.5 text-[#7C8AA6]" /> Status:
          </span>
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'em_dia', label: 'Em Dia' },
            { id: 'em_atraso', label: 'Em Atraso' },
            { id: 'vencendo_hoje', label: 'Vence Hoje' },
            { id: 'vencendo_amanha', label: 'Vence Amanhã' },
            { id: 'quitado', label: 'Quitados' },
          ].map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setFilterStatus(tab.id as FilterStatus)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                filterStatus === tab.id
                  ? 'bg-[#253659] text-[#F7F2E8] border border-[#3B5180] font-bold shadow-sm'
                  : 'bg-[#17223B] text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#1E2C4D] border border-[#253659]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Loans Table View */}
      <div className="bg-[#111A2E] rounded-3xl border border-[#253659] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[#C5CEDF]">
            <thead className="text-xs uppercase bg-[#0E1629] text-[#A7B3C9] border-b border-[#253659]">
              <tr>
                <th className="py-4 px-4 font-semibold">Cliente Tomador</th>
                <th className="py-4 px-4 font-semibold">Valor Emprestado</th>
                <th className="py-4 px-4 font-semibold">Juros (30%)</th>
                <th className="py-4 px-4 font-semibold">Vencimento</th>
                <th className="py-4 px-4 font-semibold text-center">Atraso</th>
                <th className="py-4 px-4 font-semibold text-right">Multa Acumulada</th>
                <th className="py-4 px-4 font-semibold text-right">Saldo Devedor</th>
                <th className="py-4 px-4 font-semibold text-center">Status</th>
                <th className="py-4 px-4 font-semibold text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2D4D]">
              {filteredLoans.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-[#A7B3C9]">
                    <Banknote className="w-10 h-10 text-[#7C8AA6] mx-auto mb-2 opacity-60" />
                    <p className="text-sm font-medium">
                      {loans.length === 0
                        ? 'Nenhum empréstimo cadastrado.'
                        : 'Nenhum contrato encontrado com os critérios de busca.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredLoans.map((loan) => {
                  const summary = getLoanFinancialSummary(loan, today, settings.defaultDailyFine);

                  return (
                    <tr
                      key={loan.id}
                      onClick={() => setSelectedLoanDetail(loan)}
                      className="hover:bg-[#17223B]/60 cursor-pointer transition-colors group"
                    >
                      <td className="py-4 px-4 font-bold text-[#F7F2E8]">
                        {loan.clientName}
                        <span className="block text-xs font-normal text-[#A7B3C9]">{loan.clientPhone}</span>
                      </td>

                      <td className="py-4 px-4 font-semibold text-[#F7F2E8] tabular-nums">
                        {formatCurrency(loan.principalAmount)}
                      </td>

                      <td className="py-4 px-4 text-xs text-[#A7B3C9] tabular-nums">
                        {loan.interestRatePercent}% ({formatCurrency(loan.interestAmount)})
                      </td>

                      <td className="py-4 px-4 text-xs font-medium tabular-nums">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#7C8AA6]" />
                          {formatDate(loan.dueDate)}
                        </span>
                      </td>

                      <td className="py-4 px-4 text-center">
                        {summary.isOverdue ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-[#2C1822] text-[#EB8F8F] tabular-nums">
                            {summary.delayDays} dia(s)
                          </span>
                        ) : (
                          <span className="text-xs text-[#7C8AA6]">-</span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-right font-medium text-[#EB8F8F] tabular-nums">
                        {summary.fineAmount > 0 ? formatCurrency(summary.fineAmount) : '-'}
                      </td>

                      <td className="py-4 px-4 text-right font-extrabold text-[#F7F2E8] text-base tabular-nums">
                        {formatCurrency(summary.remainingBalance)}
                      </td>

                      <td className="py-4 px-4 text-center">
                        {summary.isPaid ? (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#17223B] text-[#9BB0D9] border border-[#2C3E66] whitespace-nowrap">
                            Quitado
                          </span>
                        ) : summary.isOverdue ? (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#2C1822] text-[#EB8F8F] border border-[#5A2B39] whitespace-nowrap">
                            Em Atraso
                          </span>
                        ) : loan.dueDate === today ? (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#262319] text-[#E5C67A] border border-[#4E4527] whitespace-nowrap">
                            Vence Hoje
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#17223B] text-[#C5CEDF] border border-[#2C3E66] whitespace-nowrap">
                            Em Dia
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => handleWhatsApp(loan, e)}
                            className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#C5CEDF] hover:text-[#F7F2E8] border border-[#2C3E66] p-2 rounded-xl transition-all cursor-pointer"
                            title="Cobrar por WhatsApp"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>

                          {!summary.isPaid && (
                            <button
                              type="button"
                              onClick={(e) => handleRegisterPaymentClick(loan, e)}
                              className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#324773] font-bold text-xs px-2.5 py-1.5 rounded-xl transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap"
                              title="Registrar Pagamento"
                            >
                              <DollarSign className="w-3.5 h-3.5 text-[#A7B3C9]" /> Pagar
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLoanToDelete(loan);
                            }}
                            className="bg-[#2C1822] hover:bg-[#9E3535] text-[#EB8F8F] hover:text-[#F7F2E8] border border-[#5A2B39] p-2 rounded-xl transition-all cursor-pointer"
                            title="Excluir Empréstimo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm Delete Modal */}
      <ConfirmDeleteModal
        isOpen={!!loanToDelete}
        onClose={() => setLoanToDelete(null)}
        onConfirm={() => {
          if (loanToDelete) {
            deleteLoan(loanToDelete.id);
            setLoanToDelete(null);
          }
        }}
      />
    </div>
  );
};
