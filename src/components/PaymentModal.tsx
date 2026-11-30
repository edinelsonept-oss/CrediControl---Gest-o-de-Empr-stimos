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
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#1C1C1C] border border-neutral-800 w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-5 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#8BCF00]/20 text-[#8BCF00] flex items-center justify-center font-bold">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white font-['Outfit']">Registrar Pagamento</h3>
              <p className="text-xs text-neutral-400">Cliente: {loan.clientName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-neutral-400 hover:text-white rounded-xl hover:bg-neutral-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {completedPayment ? (
          <div className="p-6 space-y-5 text-center">
            <div className="w-14 h-14 rounded-full bg-[#8BCF00]/20 text-[#8BCF00] mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h4 className="text-lg font-bold text-white font-['Outfit']">Pagamento registrado com sucesso!</h4>
              <p className="text-xs text-neutral-300">
                Valor recebido: <strong className="text-[#8BCF00]">{formatCurrency(completedPayment.amount)}</strong>
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              {client && (
                <button
                  type="button"
                  onClick={() => {
                    generatePaymentReceiptPdf(completedPayment, loan, client, settings);
                    onClose();
                  }}
                  className="w-full sm:flex-1 bg-[#8BCF00] hover:bg-[#9DE000] text-black font-bold text-xs px-5 py-3 rounded-xl shadow-lg shadow-[#8BCF00]/20 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Gerar Comprovante PDF
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:flex-1 bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs px-5 py-3 rounded-xl border border-neutral-700 cursor-pointer"
              >
                Concluir e Fechar
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {formError && (
              <div className="p-3 bg-red-500/15 border border-red-500/30 rounded-xl text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Summary Box */}
            <div className="bg-neutral-900 p-4 rounded-2xl border border-neutral-800 space-y-1.5 text-xs text-neutral-300">
              <div className="flex justify-between">
                <span>Valor Total Original:</span>
                <span>{formatCurrency(loan.totalOriginalAmount)}</span>
              </div>
              {summary.fineAmount > 0 && (
                <div className="flex justify-between text-[#FF3B30]">
                  <span>Multa por Atraso ({summary.delayDays}d):</span>
                  <span>+ {formatCurrency(summary.fineAmount)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-white text-sm pt-1.5 border-t border-neutral-800">
                <span>Saldo Devedor Restante:</span>
                <span className="text-[#8BCF00]">{formatCurrency(summary.remainingBalance)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">Valor a Pagar (R$) *</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 font-bold">R$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="0,00"
                  value={amountInputStr}
                  onChange={handleAmountChange}
                  onBlur={handleAmountBlur}
                  className="w-full bg-neutral-900 border border-neutral-800 focus:border-[#8BCF00] rounded-xl pl-10 pr-4 py-2.5 text-lg font-extrabold text-white outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setAmount(summary.remainingBalance);
                  setAmountInputStr(formatCurrencyOnBlur(summary.remainingBalance));
                }}
                className="text-[11px] text-[#8BCF00] hover:underline font-semibold mt-1 cursor-pointer"
              >
                Quitar Total ({formatCurrency(summary.remainingBalance)})
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">Forma de Pagamento</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="w-full bg-neutral-900 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
              >
                <option value="pix">Pix (Transferência Instantânea)</option>
                <option value="dinheiro">Dinheiro Espécie</option>
                <option value="transferencia">TED / DOC / Transferência</option>
                <option value="cartao">Cartão de Crédito/Débito</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-300 mb-1">Observação / Comprovante</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex: Pix efetuado com chave celular..."
                className="w-full bg-neutral-900 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <div className="pt-4 border-t border-neutral-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-neutral-300 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="bg-[#8BCF00] hover:bg-[#9DE000] text-black font-bold text-sm px-6 py-2.5 rounded-xl shadow-lg shadow-[#8BCF00]/20 transition-all flex items-center gap-2 cursor-pointer"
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
