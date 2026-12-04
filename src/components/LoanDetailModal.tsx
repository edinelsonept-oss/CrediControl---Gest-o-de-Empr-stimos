import React, { useState } from 'react';
import {
  X,
  Banknote,
  Calendar,
  DollarSign,
  Receipt,
  MessageSquare,
  Trash2,
  FileText,
  Download,
  Shield,
  History,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Loan, Installment } from '../types';
import { formatCurrency, formatDate, getLoanFinancialSummary, getTodayIso } from '../utils/calculations';
import { generatePaymentReceiptPdf, generatePromissoryNotePdf } from '../utils/pdfExport';
import { generateWhatsAppMessage, openWhatsAppChat } from '../utils/whatsapp';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface LoanDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  loan: Loan | null;
}

export const LoanDetailModal: React.FC<LoanDetailModalProps> = ({ isOpen, onClose, loan }) => {
  const { clients, settings, deleteLoan, auditLogs, setIsPaymentModalOpen, setActiveLoanForPayment } = useApp();
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  if (!isOpen || !loan) return null;

  const summary = getLoanFinancialSummary(loan, undefined, settings.defaultDailyFine);
  const client = clients.find((c) => c.id === loan.clientId);

  // Filter audit logs specific to this loan
  const contractAuditLogs = (auditLogs || []).filter(
    (log) => log.entityId === loan.id || log.details?.loanId === loan.id
  );

  const progressPercent = Math.min(
    100,
    Math.round((summary.totalPaid / (summary.updatedTotalAmount || 1)) * 100)
  );

  const handleOpenPayment = () => {
    setActiveLoanForPayment(loan);
    setIsPaymentModalOpen(true);
  };

  const handleWhatsApp = () => {
    if (!client) return;
    const msgType = summary.isOverdue
      ? 'cobranca_atraso'
      : loan.dueDate === getTodayIso()
      ? 'vencimento_hoje'
      : 'lembrete_1_dia';
    const msg = generateWhatsAppMessage(client, loan, settings, msgType);
    openWhatsAppChat(client.whatsapp, msg);
  };

  const handleDownloadPromissoryNote = () => {
    if (!client) return;
    generatePromissoryNotePdf(loan, client, settings);
  };

  const handleConfirmDelete = () => {
    deleteLoan(loan.id);
    setIsDeleteConfirmOpen(false);
    onClose();
  };

  // Determine installments list (fallback to 1 installment if array empty)
  const installmentsList: Installment[] = (loan.installments && loan.installments.length > 0)
    ? loan.installments
    : [
        {
          id: `${loan.id}_inst_1`,
          number: 1,
          dueDate: loan.dueDate,
          amount: loan.totalOriginalAmount,
          paidAmount: summary.totalPaid,
          status: summary.isPaid ? 'paga' : summary.isOverdue ? 'atrasada' : 'em_dia',
          delayDays: summary.delayDays,
          fineAmount: summary.fineAmount,
        },
      ];

  const paidInstallmentsCount = installmentsList.filter((i) => i.status === 'paga').length;

  return (
    <div className="fixed inset-0 z-50 bg-[#060A14]/85 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-[#111A2E] border border-[#253659] w-full max-w-3xl rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 bg-[#0D1527] border-b border-[#253659] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#17223B] border border-[#2C3E66] text-[#F7F2E8] flex items-center justify-center font-bold">
              <Banknote className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#F7F2E8] font-['Outfit']">Detalhes do Contrato</h3>
              <p className="text-xs text-[#A7B3C9]">ID: {loan.id}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-xl hover:bg-[#17223B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* Client & Status Hero */}
          <div className="bg-[#0D1527] p-5 rounded-2xl border border-[#253659] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] uppercase font-bold text-[#A7B3C9]">Cliente Tomador</span>
              <h4 className="text-xl font-bold text-[#F7F2E8] font-['Outfit']">{loan.clientName}</h4>
              <p className="text-xs text-[#A7B3C9]">{loan.clientPhone}</p>
            </div>

            <div className="flex items-center gap-2">
              {summary.isPaid ? (
                <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#17223B] text-[#9BB0D9] border border-[#2C3E66]">
                  QUITADO
                </span>
              ) : summary.isOverdue ? (
                <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#2C1822] text-[#EB8F8F] border border-[#5A2B39]">
                  EM ATRASO ({summary.delayDays} Dias)
                </span>
              ) : (
                <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#152824] text-[#BCE6CE] border border-[#2B5347]">
                  EM DIA
                </span>
              )}
            </div>
          </div>

          {/* Payment Progress Bar — Rule 5: Large progress number FIRST, small label UNDERNEATH */}
          <div className="bg-[#0D1527] p-4 rounded-2xl border border-[#253659] space-y-3">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-3xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-none">
                  {progressPercent}%
                </p>
                <p className="text-xs text-[#A7B3C9] mt-1 font-medium">Progresso do pagamento</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-extrabold text-[#C5CEDF] font-['Outfit'] tabular-nums leading-none">
                  {paidInstallmentsCount}/{installmentsList.length}
                </p>
                <p className="text-xs text-[#A7B3C9] mt-1 font-medium">Parcelas pagas</p>
              </div>
            </div>
            <div className="w-full h-3 bg-[#17223B] rounded-full overflow-hidden p-0.5 border border-[#253659]">
              <div
                className="h-full bg-[#D8CEBC] rounded-full transition-all duration-500"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Financial Breakdown Cards — Rule 5: Large number FIRST, small text UNDERNEATH */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#0D1527] p-3.5 rounded-2xl border border-[#253659]">
              <p className="text-base font-extrabold text-[#F7F2E8] tabular-nums leading-tight">
                {formatCurrency(loan.principalAmount)}
              </p>
              <span className="text-[11px] text-[#A7B3C9] font-medium block mt-1">Valor emprestado</span>
            </div>

            <div className="bg-[#0D1527] p-3.5 rounded-2xl border border-[#253659]">
              <p className="text-base font-extrabold text-[#BCE6CE] tabular-nums leading-tight">
                +{formatCurrency(loan.interestAmount)}
              </p>
              <span className="text-[11px] text-[#A7B3C9] font-medium block mt-1">
                Juros ({loan.interestRatePercent}%)
              </span>
            </div>

            <div className="bg-[#0D1527] p-3.5 rounded-2xl border border-[#253659]">
              <p className="text-base font-extrabold text-[#EB8F8F] tabular-nums leading-tight">
                {summary.fineAmount > 0 ? `+${formatCurrency(summary.fineAmount)}` : 'R$ 0,00'}
              </p>
              <span className="text-[11px] text-[#EB8F8F] font-medium block mt-1">Multa diária (R$20/d)</span>
            </div>

            <div className="bg-[#0D1527] p-3.5 rounded-2xl border border-[#253659]">
              <p className="text-base font-extrabold text-[#F7F2E8] tabular-nums leading-tight">
                {formatCurrency(summary.remainingBalance)}
              </p>
              <span className="text-[11px] text-[#A7B3C9] font-medium block mt-1">Saldo devedor restante</span>
            </div>
          </div>

          {/* Dates & Frequencies */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs text-[#C5CEDF] bg-[#0D1527] p-4 rounded-2xl border border-[#253659]">
            <div>
              <span className="text-[#A7B3C9] block">Data do Contrato:</span>
              <strong className="text-[#F7F2E8] text-sm">{formatDate(loan.loanDate)}</strong>
            </div>
            <div>
              <span className="text-[#A7B3C9] block">Data de Vencimento:</span>
              <strong className="text-[#F7F2E8] text-sm">{formatDate(loan.dueDate)}</strong>
            </div>
            <div>
              <span className="text-[#A7B3C9] block">Forma / Cronograma:</span>
              <strong className="text-[#F7F2E8] text-sm">
                {loan.paymentFrequency === 'diaria'
                  ? `Diário (${loan.installmentsCount || loan.installments?.length || 30} dias)`
                  : loan.paymentFrequency === 'pagamento_unico_30'
                  ? 'Pagamento Único (30 dias)'
                  : `Parcelado (${loan.installmentsCount || loan.installments?.length || 1}x)`}
              </strong>
            </div>
            <div>
              <span className="text-[#A7B3C9] block">Rota / Recolhimento:</span>
              <strong className="text-[#C5CEDF] text-sm">
                {loan.collectionRoute || (loan.paymentFrequency === 'diaria' ? 'Rota Diária Geral' : 'Balcão / PIX')}
              </strong>
            </div>
          </div>

          {/* Document / Contract Download & Promissory Note */}
          <div className="bg-[#0D1527] border border-[#253659] p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#17223B] border border-[#253659] text-[#C5CEDF] flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-[#F7F2E8] font-['Outfit']">Documento do Contrato & Nota Promissória</h4>
                <p className="text-xs text-[#A7B3C9]">Título executivo extrajudicial com cláusulas de juros e mora</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPromissoryNote}
                className={
                  summary.isPaid
                    ? 'bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-extrabold text-xs px-4 py-2.5 rounded-xl transition-all shadow-md flex items-center gap-2 cursor-pointer'
                    : 'bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] font-bold text-xs px-4 py-2.5 rounded-xl transition-all flex items-center gap-2 cursor-pointer'
                }
                title="Visualizar e Baixar Documento PDF do Contrato"
                aria-label="Visualizar Documento PDF"
              >
                <Download className="w-4 h-4" />
                <span>Visualizar / Baixar Documento PDF</span>
              </button>
            </div>
          </div>

          {/* Repayment Installment Schedule Table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#A7B3C9]" />
                Cronograma de Parcelas do Empréstimo ({installmentsList.length} parcelas)
              </h4>
            </div>

            <div className="border border-[#253659] rounded-2xl overflow-hidden bg-[#0D1527]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-[#C5CEDF]">
                  <thead className="text-[11px] uppercase bg-[#111A2E] text-[#A7B3C9] border-b border-[#253659]">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Nº Parcela</th>
                      <th className="py-2.5 px-3 font-semibold">Data Vencimento</th>
                      <th className="py-2.5 px-3 font-semibold">Valor da Parcela</th>
                      <th className="py-2.5 px-3 font-semibold">Valor Pago</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Situação / Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E2C4D]">
                    {installmentsList.map((inst) => {
                      const isPaid = inst.status === 'paga';
                      const isOverdue = inst.status === 'atrasada' || (!isPaid && inst.dueDate < (new Date().toISOString().split('T')[0]));

                      return (
                        <tr key={inst.id} className="hover:bg-[#17223B]/60 transition-colors">
                          <td className="py-3 px-3 font-bold text-[#F7F2E8]">
                            Parcela {inst.number} de {installmentsList.length}
                          </td>
                          <td className="py-3 px-3 font-medium text-[#C5CEDF]">
                            {formatDate(inst.dueDate)}
                          </td>
                          <td className="py-3 px-3 font-extrabold text-[#F7F2E8] tabular-nums">
                            {formatCurrency(inst.amount)}
                          </td>
                          <td className="py-3 px-3 text-[#C5CEDF] tabular-nums">
                            {isPaid ? formatCurrency(inst.paidAmount || inst.amount) : formatCurrency(inst.paidAmount || 0)}
                            {inst.paidDate && (
                              <span className="block text-[10px] text-[#7C8AA6]">em {formatDate(inst.paidDate)}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#17223B] text-[#9BB0D9] border border-[#2C3E66]">
                                Paga
                              </span>
                            ) : isOverdue ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#2C1822] text-[#EB8F8F] border border-[#5A2B39]">
                                Em Atraso
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#152824] text-[#BCE6CE] border border-[#2B5347]">
                                A Vencer
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Contract Audit Trail & History Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2">
                <History className="w-4 h-4 text-[#A7B3C9]" />
                Histórico de Auditoria do Contrato (Audit History)
              </h4>
              <span className="text-[11px] text-[#A7B3C9] flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-[#A7B3C9]" /> Trilha imutável
              </span>
            </div>

            {contractAuditLogs.length === 0 ? (
              <div className="bg-[#0D1527] p-3.5 rounded-2xl border border-[#253659] text-xs text-[#A7B3C9] space-y-1">
                <div className="flex items-center justify-between font-semibold text-[#F7F2E8]">
                  <span>Ação: Criação do Contrato (CREATE_LOAN)</span>
                  <span className="text-[#A7B3C9] font-normal">{formatDate(loan.loanDate || loan.createdAt)}</span>
                </div>
                <p>Usuário: Administrador do Sistema</p>
                <p className="text-[11px] text-[#7C8AA6] font-mono">
                  Registro original registrado na emissão do contrato.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {contractAuditLogs.map((log) => (
                  <div key={log.id} className="bg-[#0D1527] p-3 rounded-xl border border-[#253659] text-xs text-[#C5CEDF]">
                    <div className="flex items-center justify-between font-bold text-[#F7F2E8] mb-1">
                      <span className="text-[#9BB0D9] font-mono">{log.action}</span>
                      <span className="text-[11px] text-[#A7B3C9] font-normal">
                        {new Date(log.timestamp).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#A7B3C9]">
                      Executor: <strong className="text-[#F7F2E8]">{log.userName}</strong> ({log.userRole === 'admin' ? 'Administrador' : 'Colaborador'})
                    </div>
                    {log.details && (
                      <div className="text-[10px] text-[#7C8AA6] font-mono mt-1 truncate">
                        {JSON.stringify(log.details)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historical Payments Section */}
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-[#F7F2E8] font-['Outfit']">Histórico de Pagamentos Recebidos</h4>

            {loan.payments?.length === 0 ? (
              <p className="text-xs text-[#A7B3C9] italic">Nenhum pagamento registrado ainda.</p>
            ) : (
              <div className="divide-y divide-[#1E2C4D] border border-[#253659] rounded-2xl overflow-hidden">
                {loan.payments.map((p) => (
                  <div key={p.id} className="p-3 bg-[#0D1527] flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-[#F7F2E8] tabular-nums">{formatCurrency(p.amount)}</p>
                      <p className="text-[#A7B3C9]">
                        {p.date} via <span className="uppercase font-semibold">{p.paymentMethod}</span> ({p.registeredBy})
                      </p>
                      {p.note && <p className="text-[11px] text-[#A7B3C9] italic mt-0.5">Obs: {p.note}</p>}
                    </div>

                    {client && (
                      <button
                        onClick={() => generatePaymentReceiptPdf(p, loan, client, settings)}
                        className="flex items-center gap-1 text-[11px] text-[#C5CEDF] hover:text-[#F7F2E8] hover:underline font-semibold cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" /> Recibo PDF
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Action Bar */}
          <div className="pt-4 border-t border-[#253659] flex flex-wrap items-center justify-between gap-3">
            <button
              onClick={() => setIsDeleteConfirmOpen(true)}
              className="text-xs text-[#EB8F8F] bg-[#2C1822] hover:bg-[#9E3535] hover:text-[#F7F2E8] px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer border border-[#5A2B39]"
            >
              <Trash2 className="w-3.5 h-3.5" /> Excluir Contrato
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={handleWhatsApp}
                className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] font-bold text-xs px-4 py-2 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-[#C5CEDF]" /> Enviar no WhatsApp
              </button>

              {!summary.isPaid && (
                <button
                  onClick={handleOpenPayment}
                  className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-extrabold text-xs px-5 py-2 rounded-xl transition-all shadow-lg shadow-[#060A14]/40 flex items-center gap-1.5 cursor-pointer"
                >
                  <DollarSign className="w-4 h-4" /> Registrar Pagamento
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
