import React from 'react';
import {
  DollarSign,
  TrendingUp,
  Users,
  AlertTriangle,
  Clock,
  Calendar,
  CheckCircle2,
  ArrowUpRight,
  Send,
  Plus,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { useApp } from '../context/AppContext';
import {
  formatCurrency,
  formatDate,
  getTodayIso,
  getDateOffsetIso,
  getLoanFinancialSummary,
  getMonthlyFinancialData,
} from '../utils/calculations';
import { generateWhatsAppMessage, openWhatsAppChat } from '../utils/whatsapp';
import { DueDateAlertBanner } from './DueDateAlertBanner';
import { verifyLoansDueToday } from '../utils/dueDateVerifier';

export const Dashboard: React.FC = () => {
  const {
    clients,
    loans,
    settings,
    currentUser,
    setIsLoanModalOpen,
    setIsClientModalOpen,
    setSelectedLoanDetail,
    setActiveTab,
  } = useApp();

  const [reverifyCounter, setReverifyCounter] = React.useState(0);
  const isAdmin = currentUser.role === 'admin';

  const today = getTodayIso();
  const tomorrow = getDateOffsetIso(1);

  const dueDateVerification = React.useMemo(() => {
    return verifyLoansDueToday(loans, clients, today, settings.defaultDailyFine);
  }, [loans, clients, today, settings.defaultDailyFine, reverifyCounter]);

  let totalLoaned = 0;
  let totalToReceive = 0;
  let totalProfitForecast = 0;
  let activeClientsCount = 0;
  let overdueClientsCount = 0;
  let paymentsToday = 0;
  let loansDueToday = 0;
  let loansDueTomorrow = 0;
  let totalOverdueAmount = 0;

  const activeClientIdsSet = new Set<string>();
  const overdueClientIdsSet = new Set<string>();

  loans.forEach((loan) => {
    const summary = getLoanFinancialSummary(loan, today, settings.defaultDailyFine);
    totalLoaned += loan.principalAmount;
    totalToReceive += summary.remainingBalance;
    totalProfitForecast += loan.interestAmount + summary.fineAmount;

    if (!summary.isPaid) {
      activeClientIdsSet.add(loan.clientId);
    }

    if (summary.isOverdue) {
      overdueClientIdsSet.add(loan.clientId);
      totalOverdueAmount += summary.remainingBalance;
    }

    if (loan.dueDate === today && !summary.isPaid) {
      loansDueToday += 1;
    }

    if (loan.dueDate === tomorrow && !summary.isPaid) {
      loansDueTomorrow += 1;
    }

    (loan.payments || []).forEach((p) => {
      if (p.date === today) {
        paymentsToday += p.amount;
      }
    });
  });

  activeClientsCount = activeClientIdsSet.size;
  overdueClientsCount = overdueClientIdsSet.size;

  const monthlyRevenueData = getMonthlyFinancialData(loans, 7, today);

  const statusPieData = [
    {
      name: 'Em dia',
      value: loans.filter(
        (l) =>
          getLoanFinancialSummary(l, today, settings.defaultDailyFine).status === 'em_dia' ||
          (!getLoanFinancialSummary(l, today, settings.defaultDailyFine).isOverdue &&
            !getLoanFinancialSummary(l, today, settings.defaultDailyFine).isPaid)
      ).length,
      color: '#7D95C4',
    },
    {
      name: 'Em atraso',
      value: loans.filter((l) => getLoanFinancialSummary(l, today, settings.defaultDailyFine).isOverdue).length,
      color: '#C95B5B',
    },
    { name: 'Vencendo hoje', value: loansDueToday, color: '#D4B46A' },
    {
      name: 'Quitados',
      value: loans.filter((l) => getLoanFinancialSummary(l, today, settings.defaultDailyFine).isPaid).length,
      color: '#5A709E',
    },
  ].filter((d) => d.value > 0);

  const urgentLoans = loans
    .map((l) => {
      const summary = getLoanFinancialSummary(l, today, settings.defaultDailyFine);
      return { loan: l, summary };
    })
    .filter((item) => item.summary.isOverdue || item.loan.dueDate === today || item.loan.dueDate === tomorrow)
    .sort((a, b) => b.summary.delayDays - a.summary.delayDays);

  const handleWhatsAppUrgent = (loan: typeof loans[0]) => {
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

  return (
    <div className="space-y-6 pb-12">
      {/* Sistema de Verificação de Vencimentos */}
      {isAdmin && (
        <DueDateAlertBanner
          verification={dueDateVerification}
          settings={settings}
          onSelectLoan={(loan) => {
            setSelectedLoanDetail(loan);
            setActiveTab('loans');
          }}
          onReverify={() => setReverifyCounter((c) => c + 1)}
        />
      )}

      {/* Top Banner & Single Primary Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#111A2E] p-6 rounded-3xl border border-[#253659] shadow-xl">
        <div>
          <span className="text-xs font-bold text-[#A7B3C9] uppercase tracking-wider bg-[#17223B] px-3 py-1 rounded-full border border-[#2A3D66]">
            Painel Geral do Credor
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#F7F2E8] mt-2.5 font-['Outfit']">
            Visão Geral dos Empréstimos
          </h2>
          <p className="text-[#A7B3C9] text-sm mt-1">
            Acompanhe pagamentos, juros de 30% e cobrança de multas diárias em tempo real.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsClientModalOpen(true)}
            className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-2xl border border-[#2C3E66] transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap"
          >
            <Users className="w-4 h-4 text-[#A7B3C9]" />
            <span>Novo Cliente</span>
          </button>
          <button
            type="button"
            onClick={() => setIsLoanModalOpen(true)}
            className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] text-xs sm:text-sm font-bold px-4 py-2.5 rounded-2xl transition-all shadow-lg cursor-pointer flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Novo Empréstimo</span>
          </button>
        </div>
      </div>

      {/* Grid of Key Financial Metric Cards (Rule 5: Large Number First, Small Text Underneath) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {/* Total Emprestado */}
        <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#253659] hover:border-[#324773] transition-all shadow-md flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
              {formatCurrency(totalLoaned)}
            </p>
            <p className="text-xs font-semibold text-[#C5CEDF] mt-1.5">Total Emprestado</p>
            <p className="text-[11px] text-[#7C8AA6] mt-0.5">Capital total alocado</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#17223B] border border-[#253659] text-[#A7B3C9] flex items-center justify-center shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        {/* Total a Receber */}
        <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#253659] hover:border-[#324773] transition-all shadow-md flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
              {formatCurrency(totalToReceive)}
            </p>
            <p className="text-xs font-semibold text-[#C5CEDF] mt-1.5">Total a Receber</p>
            <p className="text-[11px] text-[#7C8AA6] mt-0.5">Com juros + multas acumuladas</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#17223B] border border-[#253659] text-[#A7B3C9] flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        {/* Lucro Previsto */}
        <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#253659] hover:border-[#324773] transition-all shadow-md flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
              {formatCurrency(totalProfitForecast)}
            </p>
            <p className="text-xs font-semibold text-[#C5CEDF] mt-1.5">Lucro Previsto</p>
            <p className="text-[11px] text-[#7C8AA6] mt-0.5">Juros (30% padrão) + Multas</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#17223B] border border-[#253659] text-[#A7B3C9] flex items-center justify-center shrink-0">
            <ArrowUpRight className="w-5 h-5" />
          </div>
        </div>

        {/* Clientes Inadimplentes */}
        <div className="bg-[#161826] p-5 rounded-2xl border border-[#5A2B39] hover:border-[#783A4C] transition-all shadow-md flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-extrabold text-[#EB8F8F] font-['Outfit'] tabular-nums leading-tight">
              {overdueClientsCount}
            </p>
            <p className="text-xs font-semibold text-[#EB8F8F] mt-1.5">Clientes Inadimplentes</p>
            <p className="text-[11px] text-[#C98B8B] mt-0.5 tabular-nums">
              Valor em atraso: {formatCurrency(totalOverdueAmount)}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#2C1822] border border-[#5A2B39] text-[#EB8F8F] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        {/* Pagamentos Recebidos Hoje */}
        <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#253659] hover:border-[#324773] transition-all shadow-md flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
              {formatCurrency(paymentsToday)}
            </p>
            <p className="text-xs font-semibold text-[#C5CEDF] mt-1.5">Recebido Hoje</p>
            <p className="text-[11px] text-[#7C8AA6] mt-0.5">Entradas de caixa do dia</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#17223B] border border-[#253659] text-[#A7B3C9] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        {/* Vencendo Hoje */}
        <div
          onClick={() => {
            if (loansDueToday > 0) {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className={`p-5 rounded-2xl border transition-all shadow-md flex items-start justify-between gap-3 ${
            loansDueToday > 0
              ? 'bg-[#161B29] border-[#4E4527] hover:border-[#6E6136] cursor-pointer'
              : 'bg-[#111A2E] border-[#253659] hover:border-[#324773]'
          }`}
        >
          <div>
            <p
              className={`text-2xl font-extrabold font-['Outfit'] tabular-nums leading-tight ${
                loansDueToday > 0 ? 'text-[#E5C67A]' : 'text-[#F7F2E8]'
              }`}
            >
              {loansDueToday}
            </p>
            <p className="text-xs font-semibold text-[#C5CEDF] mt-1.5">Vencendo Hoje</p>
            <p className="text-[11px] text-[#7C8AA6] mt-0.5">
              {loansDueToday > 0 ? 'Clique para ver alerta prioritário' : 'Cobranças para hoje'}
            </p>
          </div>
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
              loansDueToday > 0
                ? 'bg-[#262319] border-[#4E4527] text-[#E5C67A]'
                : 'bg-[#17223B] border-[#253659] text-[#A7B3C9]'
            }`}
          >
            <Clock className="w-5 h-5" />
          </div>
        </div>

        {/* Vencendo Amanhã */}
        <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#253659] hover:border-[#324773] transition-all shadow-md flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
              {loansDueTomorrow}
            </p>
            <p className="text-xs font-semibold text-[#C5CEDF] mt-1.5">Vencendo Amanhã</p>
            <p className="text-[11px] text-[#7C8AA6] mt-0.5">Lembrete de envio 1 dia antes</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#17223B] border border-[#253659] text-[#A7B3C9] flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        {/* Clientes Ativos */}
        <div className="bg-[#111A2E] p-5 rounded-2xl border border-[#253659] hover:border-[#324773] transition-all shadow-md flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
              {activeClientsCount} / {clients.length}
            </p>
            <p className="text-xs font-semibold text-[#C5CEDF] mt-1.5">Clientes Ativos</p>
            <p className="text-[11px] text-[#7C8AA6] mt-0.5">Com contratos em aberto</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#17223B] border border-[#253659] text-[#A7B3C9] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Interactive Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Receita Mensal Chart */}
        <div className="lg:col-span-2 bg-[#111A2E] p-6 rounded-3xl border border-[#253659] shadow-xl">
          <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
            <div>
              <h3 className="text-lg font-bold text-[#F7F2E8] font-['Outfit']">Receita & Lucro Mensal</h3>
              <p className="text-xs text-[#A7B3C9]">Evolução dos valores emprestados vs recebidos</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5 text-[#A7B3C9] font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#4A6396]"></span> Emprestado
              </span>
              <span className="flex items-center gap-1.5 text-[#F7F2E8] font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D8CEBC]"></span> Recebido
              </span>
            </div>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRevenueData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1F2D4D" />
                <XAxis dataKey="name" stroke="#7C8AA6" fontSize={12} />
                <YAxis
                  stroke="#7C8AA6"
                  fontSize={12}
                  tickFormatter={(val) =>
                    val === 0
                      ? 'R$ 0'
                      : val >= 1000
                      ? `R$${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`
                      : `R$${val}`
                  }
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-[#0E1629] border border-[#2C3E66] p-3 rounded-xl shadow-2xl text-xs space-y-1.5 min-w-[175px]">
                          <p className="font-bold text-[#F7F2E8] border-b border-[#1F2D4D] pb-1 text-sm font-['Outfit']">
                            {data.fullName || `Mês: ${label}`}
                          </p>
                          <div className="flex items-center justify-between gap-4 text-[#A7B3C9] font-semibold">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#4A6396] shrink-0"></span> Emprestado:
                            </span>
                            <span className="font-mono text-[#F7F2E8] tabular-nums">{formatCurrency(data.emprestado)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-[#D8CEBC] font-semibold">
                            <span className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#D8CEBC] shrink-0"></span> Recebido:
                            </span>
                            <span className="font-mono text-[#F7F2E8] tabular-nums">{formatCurrency(data.recebido)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-[#A7B3C9] font-semibold pt-1 border-t border-[#1F2D4D]">
                            <span>Lucro:</span>
                            <span className="font-mono text-[#F7F2E8] tabular-nums">{formatCurrency(data.lucro)}</span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Bar dataKey="emprestado" name="Emprestado" fill="#4A6396" radius={[6, 6, 0, 0]} />
                <Bar dataKey="recebido" name="Recebido" fill="#D8CEBC" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Breakdown Pie Chart */}
        <div className="bg-[#111A2E] p-6 rounded-3xl border border-[#253659] shadow-xl flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#F7F2E8] font-['Outfit']">Status da Carteira</h3>
            <p className="text-xs text-[#A7B3C9]">Proporção dos empréstimos cadastrados</p>
          </div>
          <div className="h-56 w-full relative flex items-center justify-center my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusPieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {statusPieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E1629',
                    borderColor: '#2C3E66',
                    borderRadius: '12px',
                    color: '#F7F2E8',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <span className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-none">
                {loans.length}
              </span>
              <span className="text-[11px] text-[#A7B3C9] mt-1">Contratos</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1F2D4D]">
            {statusPieData.map((item) => (
              <div key={item.name} className="flex items-center gap-2 text-xs text-[#C5CEDF]">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                <span className="truncate">
                  {item.name}: <strong className="tabular-nums text-[#F7F2E8]">{item.value}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Immediate Overdue Collection Action Table */}
      <div className="bg-[#111A2E] p-6 rounded-3xl border border-[#253659] shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#EB8F8F]" />
              <h3 className="text-lg font-bold text-[#F7F2E8] font-['Outfit']">Cobranças Urgentes e Vencimentos</h3>
            </div>
            <p className="text-xs text-[#A7B3C9]">
              Clientes com pagamentos atrasados ou vencendo hoje. Envie cobrança por WhatsApp em 1 clique.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('loans')}
            className="text-xs text-[#A7B3C9] hover:text-[#F7F2E8] hover:underline font-semibold cursor-pointer self-start sm:self-auto"
          >
            Ver todos ({loans.length}) &rarr;
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[#C5CEDF]">
            <thead className="text-xs uppercase bg-[#0E1629] text-[#A7B3C9] border-b border-[#253659]">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Cliente</th>
                <th className="py-3.5 px-4 font-semibold">Vencimento</th>
                <th className="py-3.5 px-4 font-semibold">Valor Original</th>
                <th className="py-3.5 px-4 font-semibold text-center">Atraso</th>
                <th className="py-3.5 px-4 font-semibold text-right">Multa (R$20/dia)</th>
                <th className="py-3.5 px-4 font-semibold text-right">Total Atualizado</th>
                <th className="py-3.5 px-4 font-semibold text-center">Ação WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2D4D]">
              {urgentLoans.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#A7B3C9] text-xs">
                    <CheckCircle2 className="w-8 h-8 text-[#7C8AA6] mx-auto mb-2 opacity-80" />
                    Nenhuma cobrança em atraso no momento! Todos os clientes em dia.
                  </td>
                </tr>
              ) : (
                urgentLoans.map(({ loan, summary }) => (
                  <tr key={loan.id} className="hover:bg-[#17223B]/60 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-[#F7F2E8]">
                      <div
                        className="cursor-pointer hover:underline transition-colors"
                        onClick={() => {
                          setSelectedLoanDetail(loan);
                          setActiveTab('loans');
                        }}
                      >
                        {loan.clientName}
                        <span className="block text-xs font-normal text-[#A7B3C9]">{loan.clientPhone}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium tabular-nums">{formatDate(loan.dueDate)}</td>
                    <td className="py-3.5 px-4 tabular-nums">{formatCurrency(loan.totalOriginalAmount)}</td>
                    <td className="py-3.5 px-4 text-center">
                      {summary.isOverdue ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-[#2C1822] text-[#EB8F8F] tabular-nums">
                          {summary.delayDays} dia(s)
                        </span>
                      ) : loan.dueDate === today ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-[#262319] text-[#E5C67A]">
                          Vence Hoje
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-[#17223B] text-[#A7B3C9]">
                          Vence Amanhã
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-medium text-[#EB8F8F] tabular-nums">
                      {summary.fineAmount > 0 ? formatCurrency(summary.fineAmount) : '-'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-[#F7F2E8] tabular-nums">
                      {formatCurrency(summary.remainingBalance)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleWhatsAppUrgent(loan)}
                        className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] font-bold text-xs px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 mx-auto cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5 text-[#A7B3C9]" /> Cobrar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
