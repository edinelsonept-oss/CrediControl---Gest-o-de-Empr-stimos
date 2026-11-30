import { Client, Loan } from '../types';
import { SystemFinancialMetricsSnapshot } from '../types/ai';
import {
  getLoanFinancialSummary,
  getMonthlyFinancialData,
  getTodayIso,
  parseYearMonth,
} from './calculations';

/**
 * Computes deterministic portfolio financial indicators strictly using the existing
 * CrediControl formulas in calculations.ts. The AI layer only interprets these values.
 */
export function computeSystemFinancialMetrics(
  loans: Loan[],
  clients: Client[],
  defaultDailyFine: number = 20,
  todayIso: string = getTodayIso()
): SystemFinancialMetricsSnapshot {
  const currentYm = parseYearMonth(todayIso);
  const currentMonthKey = currentYm ? currentYm.key : todayIso.slice(0, 7);

  let totalEmprestado = 0;
  let totalRecebido = 0;
  let saldoPendente = 0;
  let totalInadimplencia = 0;
  let jurosRecebidos = 0;
  let emprestimosAtivos = 0;
  let emprestimosQuitados = 0;
  let emprestimosEmAtraso = 0;
  let emprestimosVencendoHoje = 0;

  loans.forEach((loan) => {
    const summary = getLoanFinancialSummary(loan, todayIso, defaultDailyFine);
    const principal = Number(loan.principalAmount) || 0;

    totalEmprestado += principal;
    totalRecebido += summary.totalPaid;
    saldoPendente += summary.remainingBalance;

    // Juros/lucro efetivamente recebidos acima do principal amortizado
    jurosRecebidos += Math.max(0, summary.profitObtained);

    if (summary.isPaid) {
      emprestimosQuitados += 1;
    } else {
      emprestimosAtivos += 1;
      if (summary.isOverdue) {
        emprestimosEmAtraso += 1;
        totalInadimplencia += summary.remainingBalance;
      }
      if (loan.dueDate === todayIso) {
        emprestimosVencendoHoje += 1;
      }
    }
  });

  const monthlyHistory = getMonthlyFinancialData(loans, 6, todayIso);
  const currentMonthRecord = monthlyHistory.find((m) => m.key === currentMonthKey);

  const receitaMensal = currentMonthRecord ? currentMonthRecord.recebido : 0;
  const lucroMensal = currentMonthRecord ? currentMonthRecord.lucro : 0;

  const totalExposicao = saldoPendente > 0 ? saldoPendente : 0;
  const taxaInadimplenciaPercent =
    totalExposicao > 0
      ? Math.round((totalInadimplencia / totalExposicao) * 10000) / 100
      : 0;

  return {
    referenceDate: todayIso,
    currentMonthKey,
    receitaMensal: Math.round(receitaMensal * 100) / 100,
    lucroMensal: Math.round(lucroMensal * 100) / 100,
    jurosRecebidos: Math.round(jurosRecebidos * 100) / 100,
    totalEmprestado: Math.round(totalEmprestado * 100) / 100,
    totalRecebido: Math.round(totalRecebido * 100) / 100,
    saldoPendente: Math.round(saldoPendente * 100) / 100,
    totalInadimplencia: Math.round(totalInadimplencia * 100) / 100,
    taxaInadimplenciaPercent,
    emprestimosAtivos,
    emprestimosQuitados,
    emprestimosEmAtraso,
    emprestimosVencendoHoje,
    totalClientes: clients.length,
    monthlyHistory,
  };
}

/**
 * Masks CPF before sending client summary context to external AI models (LGPD minimization).
 */
export function maskSensitiveCpf(cpf?: string): string {
  if (!cpf) return 'Não informado';
  const digits = cpf.replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}.***.***-${digits.slice(9)}`;
  }
  return '***';
}
