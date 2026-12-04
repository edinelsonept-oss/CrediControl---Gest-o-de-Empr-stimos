import React, { useState } from 'react';
import { X, CheckCircle2, Receipt, AlertCircle, Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Loan, PaymentRecord } from '../types';
import {
  formatCurrency,
  getLoanFinancialSummary,
  parseAndFormatCurrencyInput,
  formatCurrencyOnBlur,
} from '../utils/calculations';
import { generatePaymentReceiptPdf } from '../utils/pdfExport';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  loan: Loan | null;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({ isOpen, onClose, loan }) => {
  const { clients, settings, registerPayment } = useApp();

  const [amount, setAmount] = useState<number>(0);
  const [amountInputStr, setAmountInputStr] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'dinheiro' | 'transferencia' | 'cartao'>('pix');
  const [note, setNote] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [completedPayment, setCompletedPayment] = useState<PaymentRecord | null>(null);

  React.useEffect(() => {
    if (loan) {
      const summary = getLoanFinancialSummary(loan, undefined, settings.defaultDailyFine);
      setAmount(summary.remainingBalance);
      setAmountInputStr(formatCurrencyOnBlur(summary.remainingBalance));
      setNote('');
      setPaymentMethod('pix');
      setFormError(null);
      setCompletedPayment(null);
    }
  }, [loan, isOpen, settings.defaultDailyFine]);

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const { display, numeric } = parseAndFormatCurrencyInput(rawVal);
    setAmountInputStr(display);
    setAmount(numeric);
  };

  const handleAmountBlur = () => {
    if (amount > 0) {
      setAmountInputStr(formatCurrencyOnBlur(amount));
    } else {
      setAmountInputStr('');
    }
  };

  if (!isOpen || !loan) return null;

  const summary = getLoanFinancialSummary(loan, undefined, settings.defaultDailyFine);
  const client = clients.find((c) => c.id === loan.clientId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (amount <= 0) {
      setFormError('Informe um valor de pagamento válido.');
      return;
    }

    try {
      const paymentRecord = registerPayment(loan.id, amount, paymentMethod, note);
      if (paymentRecord) {
        setCompletedPayment(paymentRecord);
      } else {
        onClose();
      }
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao registrar pagamento.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#060A14]/80 backdrop-blur-xs flex items-center justify-center p-4">
      {/* Rule 2: Distinct Warm Parchment Light Checkout Theme (contrasting with the Navy Dark app shell) */}
      <div className="bg-[#F6F0E4] border border-[#D4CBB8] text-[#0F172A] w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-5 bg-[#EDE4D3] border-b border-[#D4CBB8] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#DFD5C0] border border-[#C7BDA8] text-[#0F172A] flex items-center justify-center font-bold">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#0F172A] font-['Outfit']">Registrar Pagamento</h3>
              <p className="text-xs text-[#4C5973] font-medium">Cliente: {loan.clientName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#4C5973] hover:text-[#0F172A] rounded-xl hover:bg-[#DFD5C0] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {completedPayment ? (
          <div className="p-6 space-y-5 text-center">
            <div className="w-14 h-14 rounded-full bg-[#E1ECD8] border border-[#B5CCA2] text-[#284D14] mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <p className="text-3xl font-extrabold text-[#0F172A] font-['Outfit'] tabular-nums leading-tight">
                {formatCurrency(completedPayment.amount)}
              </p>
              <p className="text-xs font-semibold text-[#4C5973]">Valor recebido com sucesso</p>
              <h4 className="text-base font-bold text-[#0F172A] font-['Outfit'] pt-1">
                Pagamento registrado no contrato
              </h4>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              {client && (
                <button
                  type="button"
                  onClick={() => {
                    generatePaymentReceiptPdf(completedPayment, loan, client, settings);
                    onClose();
                  }}
                  className="w-full sm:flex-1 bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-extrabold text-xs px-5 py-3 rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Gerar Comprovante PDF
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:flex-1 bg-[#EAE2D1] hover:bg-[#DFD5C0] text-[#0F172A] font-bold text-xs px-5 py-3 rounded-xl border border-[#C7BDA8] cursor-pointer"
              >
                Concluir e Fechar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {formError && (
              <div className="p-3 bg-[#F7E3E3] border border-[#DDB1B1] rounded-xl text-[#8A2424] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Receipt-style Summary Box */}
            <div className="bg-[#FAF6EE] p-4 rounded-2xl border border-[#D4CBB8] space-y-2.5 text-xs text-[#334155]">
              {/* Rule 5: Big balance figure first, small label underneath */}
              <div className="pb-2.5 border-b border-dashed border-[#D4CBB8]">
                <p className="text-2xl font-extrabold text-[#0F172A] font-['Outfit'] tabular-nums leading-tight">
                  {formatCurrency(summary.remainingBalance)}
                </p>
                <p className="text-[11px] font-semibold text-[#4C5973] mt-0.5">
                  Saldo devedor restante
                </p>
              </div>

              <div className="flex justify-between">
                <span>Valor Total Original:</span>
                <span className="font-semibold text-[#0F172A] tabular-nums">{formatCurrency(loan.totalOriginalAmount)}</span>
              </div>
              {summary.fineAmount > 0 && (
                <div className="flex justify-between text-[#9E3535] font-semibold">
                  <span>Multa por Atraso ({summary.delayDays}d):</span>
                  <span className="tabular-nums">+ {formatCurrency(summary.fineAmount)}</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1E293B] mb-1">Valor a Pagar (R$) *</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4C5973] font-bold">R$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="0,00"
                  value={amountInputStr}
                  onChange={handleAmountChange}
                  onBlur={handleAmountBlur}
                  className="w-full bg-[#FAF6EE] border border-[#C7BDA8] focus:border-[#0F172A] rounded-xl pl-10 pr-4 py-2.5 text-lg font-extrabold text-[#0F172A] outline-none tabular-nums"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setAmount(summary.remainingBalance);
                  setAmountInputStr(formatCurrencyOnBlur(summary.remainingBalance));
                }}
                className="text-[11px] text-[#24365C] hover:underline font-bold mt-1.5 cursor-pointer"
              >
                Quitar Total ({formatCurrency(summary.remainingBalance)})
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1E293B] mb-1">Forma de Pagamento</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full bg-[#FAF6EE] border border-[#C7BDA8] focus:border-[#0F172A] rounded-xl px-3.5 py-2.5 text-sm text-[#0F172A] font-medium outline-none"
              >
                <option value="pix">Pix (Transferência Instantânea)</option>
                <option value="dinheiro">Dinheiro Espécie</option>
                <option value="transferencia">TED / DOC / Transferência</option>
                <option value="cartao">Cartão de Crédito/Débito</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1E293B] mb-1">Observação / Comprovante</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex: Pix efetuado com chave celular..."
                className="w-full bg-[#FAF6EE] border border-[#C7BDA8] focus:border-[#0F172A] rounded-xl px-3.5 py-2.5 text-sm text-[#0F172A] placeholder-[#64748B] outline-none"
              />
            </div>

            <div className="pt-4 border-t border-[#D4CBB8] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-[#4C5973] hover:text-[#0F172A] hover:bg-[#EAE2D1] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-extrabold text-sm px-6 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                Confirmar Pagamento
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
