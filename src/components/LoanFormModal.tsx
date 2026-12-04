import React, { useState, useEffect } from 'react';
import { X, Banknote, Calculator, MapPin, Route as RouteIcon, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PaymentFrequency } from '../types';
import {
  calculateLoanTotals,
  formatCurrency,
  getTodayIso,
  getDateOffsetIso,
  generateInstallmentSchedule,
  LOAN_PRESETS,
  parseAndFormatCurrencyInput,
  formatCurrencyOnBlur,
  parseAndFormatPercentageInput,
} from '../utils/calculations';
import { SuccessModal } from './SuccessModal';

const AVAILABLE_ROUTES = [
  'Rota 1 - Centro / Comercial',
  'Rota 2 - Praia do Atalaia & Orla',
  'Rota 3 - Porto Grande & Bairros',
  'Rota 4 - Maçarico & Beira Mar',
  'Rota 5 - Zona Norte / Periferia',
];

interface LoanFormModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoanFormModal: React.FC<LoanFormModalProps> = ({ isOpen, onClose }) => {
  const { clients, settings, addLoan, setIsClientModalOpen } = useApp();

  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [principalAmount, setPrincipalAmount] = useState<number>(1000);
  const [principalInputStr, setPrincipalInputStr] = useState<string>('1.000,00');
  const [interestRatePercent, setInterestRatePercent] = useState<number>(settings.defaultInterestRate || 30);
  const [interestRateInputStr, setInterestRateInputStr] = useState<string>(String(settings.defaultInterestRate || 30));
  const [loanDate, setLoanDate] = useState<string>(getTodayIso());
  const [dueDate, setDueDate] = useState<string>(getDateOffsetIso(30));
  const [paymentFrequency, setPaymentFrequency] = useState<PaymentFrequency>('diaria');
  const [installmentsCount, setInstallmentsCount] = useState<number>(30);
  const [collectionRoute, setCollectionRoute] = useState<string>(AVAILABLE_ROUTES[0]);
  const [collectionMode, setCollectionMode] = useState<'cobranca_externa_rota' | 'cobranca_balcao_pix'>('cobranca_externa_rota');
  const [dailyFineAmount, setDailyFineAmount] = useState<number>(settings.defaultDailyFine || 20);
  const [dailyFineInputStr, setDailyFineInputStr] = useState<string>('20,00');
  const [notes, setNotes] = useState<string>('');
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (clients.length > 0 && !selectedClientId) {
      setSelectedClientId(clients[0].id);
    }
  }, [clients, selectedClientId]);

  useEffect(() => {
    if (isOpen) {
      const defaultFine = settings.defaultDailyFine || 20;
      const defaultRate = settings.defaultInterestRate || 30;
      setInterestRatePercent(defaultRate);
      setInterestRateInputStr(String(defaultRate));
      setDailyFineAmount(defaultFine);
      setDailyFineInputStr(formatCurrencyOnBlur(defaultFine));
      setPrincipalAmount(1000);
      setPrincipalInputStr(formatCurrencyOnBlur(1000));
      setPaymentFrequency('diaria');
      setInstallmentsCount(30);
      setDueDate(getDateOffsetIso(30));
      setCollectionRoute(AVAILABLE_ROUTES[0]);
      setCollectionMode('cobranca_externa_rota');
    }
  }, [settings, isOpen]);

  const handlePrincipalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const { display, numeric } = parseAndFormatCurrencyInput(rawVal);
    setPrincipalInputStr(display);
    setPrincipalAmount(numeric);
  };

  const handlePrincipalBlur = () => {
    if (principalAmount > 0) {
      setPrincipalInputStr(formatCurrencyOnBlur(principalAmount));
    } else {
      setPrincipalInputStr('');
    }
  };

  const handleInterestRateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const { display, numeric } = parseAndFormatPercentageInput(rawVal);
    setInterestRateInputStr(display);
    setInterestRatePercent(numeric);
  };

  const handleDailyFineChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const { display, numeric } = parseAndFormatCurrencyInput(rawVal);
    setDailyFineInputStr(display);
    setDailyFineAmount(numeric);
  };

  const handleDailyFineBlur = () => {
    if (dailyFineAmount > 0) {
      setDailyFineInputStr(formatCurrencyOnBlur(dailyFineAmount));
    } else {
      setDailyFineInputStr('0,00');
    }
  };

  const handleFrequencyChange = (freq: PaymentFrequency) => {
    setPaymentFrequency(freq);
    if (freq === 'diaria') {
      const count = installmentsCount > 1 ? installmentsCount : 30;
      setInstallmentsCount(count);
      setDueDate(getDateOffsetIso(count));
    } else if (freq === 'pagamento_unico_30') {
      setInstallmentsCount(1);
      setDueDate(getDateOffsetIso(30));
    } else {
      setInstallmentsCount(3);
      setDueDate(getDateOffsetIso(90));
    }
  };

  const handleInstallmentsCountChange = (count: number) => {
    const safeCount = Math.max(1, Math.min(count, 365));
    setInstallmentsCount(safeCount);
    if (paymentFrequency === 'diaria') {
      setDueDate(getDateOffsetIso(safeCount));
    } else if (paymentFrequency === 'parcelado') {
      setDueDate(getDateOffsetIso(safeCount * 30));
    }
  };

  const totals = calculateLoanTotals(principalAmount, interestRatePercent);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const selectedClient = clients.find((c) => c.id === selectedClientId);

    if (!selectedClient) {
      setFormError('Por favor, selecione um cliente válido.');
      return;
    }

    if (principalAmount <= 0) {
      setFormError('O valor emprestado deve ser maior que zero.');
      return;
    }

    const generatedInstallments = generateInstallmentSchedule(
      `temp_${Date.now()}`,
      totals.totalOriginalAmount,
      installmentsCount,
      dueDate,
      paymentFrequency
    );

    try {
      addLoan({
        clientId: selectedClient.id,
        clientName: selectedClient.fullName,
        clientPhone: selectedClient.phone,
        clientWhatsapp: selectedClient.whatsapp,
        principalAmount: totals.principal,
        interestRatePercent: totals.interestRatePercent,
        interestAmount: totals.interestAmount,
        totalOriginalAmount: totals.totalOriginalAmount,
        loanDate,
        dueDate,
        paymentFrequency,
        installmentsCount,
        dailyFineAmount,
        collectionRoute: paymentFrequency === 'diaria' || collectionMode === 'cobranca_externa_rota' ? collectionRoute : undefined,
        collectionMode,
        installments: generatedInstallments,
        status: 'em_dia',
        notes,
      });

      setIsSuccessModalOpen(true);
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao cadastrar empréstimo. Verifique os valores.');
    }
  };

  const handleSuccessClose = () => {
    setIsSuccessModalOpen(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 bg-[#060A14]/85 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
        <div className="bg-[#111A2E] border border-[#253659] w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
          {/* Modal Header */}
          <div className="p-5 bg-[#0D1527] border-b border-[#253659] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#17223B] border border-[#253659] text-[#F7F2E8] flex items-center justify-center font-bold">
                <Banknote className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#F7F2E8] font-['Outfit']">Cadastrar Novo Empréstimo</h3>
                <p className="text-xs text-[#A7B3C9]">Cálculo automático de juros (30%) e multa diária</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-xl hover:bg-[#17223B] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
            {formError && (
              <div className="p-3 bg-[#2C1822] border border-[#5A2B39] rounded-xl text-[#EB8F8F] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Client Selection */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#C5CEDF]">Selecione o Cliente *</label>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setIsClientModalOpen(true);
                  }}
                  className="text-xs text-[#C5CEDF] hover:text-[#F7F2E8] hover:underline font-semibold cursor-pointer"
                >
                  + Cadastrar Novo Cliente
                </button>
              </div>
              {clients.length === 0 ? (
                <p className="text-xs text-[#EB8F8F]">Nenhum cliente cadastrado ainda. Cadastre um cliente primeiro.</p>
              ) : (
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-sm text-[#F7F2E8] outline-none"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} - CPF: {c.cpf} ({c.phone})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Quick Preset Value Buttons */}
            <div>
              <label className="block text-xs font-semibold text-[#A7B3C9] mb-2">
                Valores Rápidos Pré-configurados (Exemplos de Juros 30%):
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                {LOAN_PRESETS.map((preset) => (
                  <button
                    key={preset.principal}
                    type="button"
                    onClick={() => {
                      setPrincipalAmount(preset.principal);
                      setPrincipalInputStr(formatCurrencyOnBlur(preset.principal));
                    }}
                    className={`p-2 rounded-xl text-xs font-bold transition-all border cursor-pointer tabular-nums ${
                      principalAmount === preset.principal
                        ? 'bg-[#253659] text-[#F7F2E8] border-[#5B76AD] shadow-sm'
                        : 'bg-[#0D1527] text-[#A7B3C9] border-[#253659] hover:border-[#3B5180] hover:text-[#F7F2E8]'
                    }`}
                  >
                    R${preset.principal}
                  </button>
                ))}
              </div>
            </div>

            {/* Principal & Interest inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#C5CEDF] mb-1">Valor Emprestado (R$) *</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A7B3C9] text-sm font-bold">R$</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="0,00"
                    value={principalInputStr}
                    onChange={handlePrincipalChange}
                    onBlur={handlePrincipalBlur}
                    className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl pl-10 pr-4 py-2.5 text-base font-extrabold text-[#F7F2E8] outline-none tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#C5CEDF] mb-1">Taxa de Juros (%) *</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="0"
                    value={interestRateInputStr}
                    onChange={handleInterestRateChange}
                    className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-base font-extrabold text-[#F7F2E8] outline-none tabular-nums"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#A7B3C9] text-sm font-bold">%</span>
                </div>
              </div>
            </div>

            {/* Automatic Calculation Highlight Card — Rule 5: Big total first, small label underneath */}
            <div className="bg-[#17223B] p-4 rounded-2xl border border-[#2C3E66] shadow-inner flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <span className="text-[11px] font-bold text-[#9BB0D9] uppercase tracking-wider flex items-center gap-1">
                  <Calculator className="w-3.5 h-3.5" /> Resultado do Cálculo Automático:
                </span>
                <p className="text-sm text-[#C5CEDF]">
                  Valor Inicial: <strong className="text-[#F7F2E8] tabular-nums">{formatCurrency(totals.principal)}</strong> + Juros ({totals.interestRatePercent}%):{' '}
                  <strong className="text-[#BCE6CE] tabular-nums">{formatCurrency(totals.interestAmount)}</strong>
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums block leading-tight">
                  {formatCurrency(totals.totalOriginalAmount)}
                </span>
                <span className="text-[11px] text-[#A7B3C9] block mt-0.5">Valor final a pagar</span>
              </div>
            </div>

            {/* Payment Frequency / Schedule & Route Controls */}
            <div className="space-y-4 bg-[#0D1527] p-4 rounded-2xl border border-[#253659]">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-[#F7F2E8]">
                    Modalidade / Cronograma de Pagamento *
                  </label>
                  <span className="text-[11px] font-semibold text-[#9BB0D9]">
                    {paymentFrequency === 'diaria'
                      ? 'Cobrança diária (Seg-Sáb/Rotas)'
                      : paymentFrequency === 'pagamento_unico_30'
                      ? 'Vencimento integral'
                      : 'Parcelamento mensal'}
                  </span>
                </div>

                {/* Schedule / Type Button Selector */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleFrequencyChange('diaria')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      paymentFrequency === 'diaria'
                        ? 'bg-[#253659] border-[#5B76AD] text-[#F7F2E8]'
                        : 'bg-[#111A2E] border-[#253659] text-[#A7B3C9] hover:border-[#3B5180] hover:text-[#F7F2E8]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="text-xs font-extrabold uppercase tracking-wide">Diário</span>
                      <span className={`w-2 h-2 rounded-full ${paymentFrequency === 'diaria' ? 'bg-[#F7F2E8]' : 'bg-[#4B5E82]'}`} />
                    </div>
                    <span className="text-[11px] font-medium text-[#C5CEDF]">Cobrança Diária & Rota</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleFrequencyChange('pagamento_unico_30')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      paymentFrequency === 'pagamento_unico_30'
                        ? 'bg-[#253659] border-[#5B76AD] text-[#F7F2E8]'
                        : 'bg-[#111A2E] border-[#253659] text-[#A7B3C9] hover:border-[#3B5180] hover:text-[#F7F2E8]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="text-xs font-extrabold uppercase tracking-wide">Pagamento Único</span>
                      <span className={`w-2 h-2 rounded-full ${paymentFrequency === 'pagamento_unico_30' ? 'bg-[#F7F2E8]' : 'bg-[#4B5E82]'}`} />
                    </div>
                    <span className="text-[11px] font-medium text-[#C5CEDF]">Até 30 dias corrida</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleFrequencyChange('parcelado')}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      paymentFrequency === 'parcelado'
                        ? 'bg-[#253659] border-[#5B76AD] text-[#F7F2E8]'
                        : 'bg-[#111A2E] border-[#253659] text-[#A7B3C9] hover:border-[#3B5180] hover:text-[#F7F2E8]'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <span className="text-xs font-extrabold uppercase tracking-wide">Parcelado</span>
                      <span className={`w-2 h-2 rounded-full ${paymentFrequency === 'parcelado' ? 'bg-[#F7F2E8]' : 'bg-[#4B5E82]'}`} />
                    </div>
                    <span className="text-[11px] font-medium text-[#C5CEDF]">Mensal Personalizado</span>
                  </button>
                </div>

                <div className="mt-2.5">
                  <label className="block text-[11px] text-[#A7B3C9] mb-1">
                    Seletor de Frequência de Pagamento / Tipo:
                  </label>
                  <select
                    value={paymentFrequency}
                    onChange={(e) => handleFrequencyChange(e.target.value as PaymentFrequency)}
                    aria-label="Tipo e cronograma de pagamento"
                    className="w-full bg-[#111A2E] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2 text-xs text-[#F7F2E8] outline-none"
                  >
                    <option value="diaria">Diário (Cobrança Diária em Rota)</option>
                    <option value="pagamento_unico_30">Pagamento Único (até 30 dias)</option>
                    <option value="parcelado">Parcelado (Mensal Personalizado)</option>
                  </select>
                </div>
              </div>

              {/* Route Selection and Mode */}
              <div className="pt-2 border-t border-[#1E2C4D]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-[#C5CEDF] mb-1 flex items-center gap-1.5">
                      <RouteIcon className="w-3.5 h-3.5 text-[#A7B3C9]" /> Rota de Cobrança / Setor
                    </label>
                    <select
                      value={collectionRoute}
                      onChange={(e) => setCollectionRoute(e.target.value)}
                      aria-label="Rota de cobrança"
                      className="w-full bg-[#111A2E] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-sm text-[#F7F2E8] outline-none"
                    >
                      {AVAILABLE_ROUTES.map((route) => (
                        <option key={route} value={route}>
                          {route}
                        </option>
                      ))}
                    </select>
                    <span className="text-[10px] text-[#A7B3C9] mt-0.5 block">
                      {paymentFrequency === 'diaria'
                        ? 'Rota atribuída aos cobradores para visita presencial diária'
                        : 'Setor geográfico de atendimento'}
                    </span>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-[#C5CEDF] mb-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#A7B3C9]" /> Modalidade de Recolhimento
                    </label>
                    <select
                      value={collectionMode}
                      onChange={(e) => setCollectionMode(e.target.value as any)}
                      aria-label="Modalidade de recolhimento"
                      className="w-full bg-[#111A2E] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-sm text-[#F7F2E8] outline-none"
                    >
                      <option value="cobranca_externa_rota">Cobrança Externa em Rota (Presencial)</option>
                      <option value="cobranca_balcao_pix">Balcão / PIX Remoto Direto</option>
                    </select>
                    <span className="text-[10px] text-[#A7B3C9] mt-0.5 block">
                      Define o fluxo operacional da cobrança
                    </span>
                  </div>
                </div>
              </div>

              {/* Installments & Dates */}
              <div className="pt-2 border-t border-[#1E2C4D] grid grid-cols-1 sm:grid-cols-2 gap-4">
                {paymentFrequency === 'diaria' ? (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[#C5CEDF]">
                        Número de Dias / Parcelas Diárias *
                      </label>
                      <span className="text-[11px] font-bold text-[#9BB0D9] font-mono tabular-nums">
                        {formatCurrency(totals.totalOriginalAmount / (installmentsCount || 1))}/dia
                      </span>
                    </div>
                    <input
                      type="number"
                      min="1"
                      max="180"
                      value={installmentsCount}
                      onChange={(e) => handleInstallmentsCountChange(parseInt(e.target.value) || 1)}
                      aria-label="Quantidade de parcelas diárias"
                      className="w-full bg-[#111A2E] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#F7F2E8] outline-none tabular-nums"
                    />
                    <span className="text-[10px] text-[#A7B3C9] mt-0.5 block">
                      Ex: 20 dias, 26 dias úteis ou 30 dias corridos
                    </span>
                  </div>
                ) : paymentFrequency === 'parcelado' ? (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[#C5CEDF]">
                        Quantidade de Parcelas Mensais *
                      </label>
                      <span className="text-[11px] font-bold text-[#9BB0D9] font-mono tabular-nums">
                        {formatCurrency(totals.totalOriginalAmount / (installmentsCount || 1))}/mês
                      </span>
                    </div>
                    <input
                      type="number"
                      min="2"
                      max="24"
                      value={installmentsCount}
                      onChange={(e) => handleInstallmentsCountChange(parseInt(e.target.value) || 2)}
                      aria-label="Quantidade de parcelas mensais"
                      className="w-full bg-[#111A2E] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#F7F2E8] outline-none tabular-nums"
                    />
                    <span className="text-[10px] text-[#A7B3C9] mt-0.5 block">
                      Divisão em parcelas com vencimento a cada 30 dias
                    </span>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-[#C5CEDF] mb-1">
                      Parcelas da Modalidade
                    </label>
                    <input
                      type="text"
                      disabled
                      value="1 Parcela Única (Pagamento Integral)"
                      className="w-full bg-[#17223B]/60 border border-[#253659] rounded-xl px-3.5 py-2.5 text-sm text-[#A7B3C9] outline-none cursor-not-allowed"
                    />
                    <span className="text-[10px] text-[#A7B3C9] mt-0.5 block">
                      Amortização em um único pagamento no vencimento
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#C5CEDF] mb-1">Data do Empréstimo</label>
                  <input
                    type="date"
                    value={loanDate}
                    onChange={(e) => setLoanDate(e.target.value)}
                    className="w-full bg-[#111A2E] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-sm text-[#F7F2E8] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#C5CEDF] mb-1">Data de Vencimento Final *</label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full bg-[#111A2E] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-sm text-[#F7F2E8] outline-none"
                  />
                  <span className="text-[10px] text-[#A7B3C9] mt-0.5 block">
                    {paymentFrequency === 'diaria'
                      ? `Vencimento da última parcela (${installmentsCount}º dia)`
                      : 'Data limite para liquidação'}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#C5CEDF] mb-1">Multa Diária por Atraso (R$/dia)</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A7B3C9] text-sm font-bold">R$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={dailyFineInputStr}
                      onChange={handleDailyFineChange}
                      onBlur={handleDailyFineBlur}
                      className="w-full bg-[#111A2E] border border-[#253659] focus:border-[#4B669B] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#EB8F8F] font-bold outline-none tabular-nums"
                    />
                  </div>
                  <span className="text-[10px] text-[#A7B3C9] mt-1 block">Padrão: R$ 20,00 por dia após o vencimento</span>
                </div>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-semibold text-[#C5CEDF] mb-1">Observações do Contrato</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Termos específicos ou combinados com o cliente..."
                className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl p-3 text-sm text-[#F7F2E8] placeholder-[#7C8AA6] outline-none"
              />
            </div>

            {/* Modal Footer */}
            <div className="pt-4 border-t border-[#253659] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B] transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] text-sm font-extrabold px-6 py-2.5 rounded-xl shadow-lg shadow-[#060A14]/40 transition-all cursor-pointer tabular-nums"
              >
                Criar Empréstimo ({formatCurrency(totals.totalOriginalAmount)})
              </button>
            </div>
          </form>
        </div>
      </div>

      <SuccessModal
        isOpen={isSuccessModalOpen}
        onClose={handleSuccessClose}
        title="Empréstimo Registrado"
        message="EMPRÉSTIMO CONCLUÍDO COM SUCESSO"
        buttonLabel="OK / CONCLUIR"
      />
    </>
  );
};
