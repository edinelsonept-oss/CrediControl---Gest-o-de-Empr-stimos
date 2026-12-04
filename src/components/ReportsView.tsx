import React from 'react';
import {
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Download,
  Users,
  Banknote,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getLoanFinancialSummary } from '../utils/calculations';
import { exportClientsPdf, exportLoansPdf } from '../utils/pdfExport';
import { exportClientsExcel, exportLoansExcel, exportFinancialSummaryExcel } from '../utils/excelExport';

export const ReportsView: React.FC = () => {
  const { clients, loans, settings } = useApp();

  const overdueLoans = loans.filter(
    (l) => getLoanFinancialSummary(l, undefined, settings.defaultDailyFine).isOverdue
  );

  const paidLoans = loans.filter(
    (l) => getLoanFinancialSummary(l, undefined, settings.defaultDailyFine).isPaid
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2.5">
            <FileBarChart className="w-7 h-7 text-[#A7B3C9]" /> Relatórios Financeiros & Exportação
          </h2>
          <p className="text-[#A7B3C9] text-sm mt-0.5">
            Gere relatórios impressos em PDF ou planilhas do Excel (XLSX) em 1 clique.
          </p>
        </div>
      </div>

      {/* Grid of Report Generators */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* 1. Relatório de Clientes */}
        <div className="bg-[#111A2E] border border-[#253659] p-6 rounded-3xl shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-[#F7F2E8] text-base font-['Outfit']">Relatório de Clientes</h3>
              <div className="w-10 h-10 rounded-xl bg-[#17223B] border border-[#253659] text-[#9BB0D9] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div>
              <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
                {clients.length}
              </p>
              <p className="text-xs text-[#A7B3C9] mt-0.5">clientes cadastrados</p>
            </div>
          </div>

          <p className="text-xs text-[#C5CEDF]">
            Lista completa com CPF, RG, telefones, endereços e total de documentos anexados.
          </p>

          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => exportClientsPdf(clients, settings)}
              className="flex-1 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs font-semibold py-2.5 rounded-xl border border-[#253659] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#EB8F8F]" /> PDF
            </button>
            <button
              onClick={() => exportClientsExcel(clients)}
              className="flex-1 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs font-semibold py-2.5 rounded-xl border border-[#253659] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#BCE6CE]" /> Excel
            </button>
          </div>
        </div>

        {/* 2. Relatório de Empréstimos Geral */}
        <div className="bg-[#111A2E] border border-[#253659] p-6 rounded-3xl shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-[#F7F2E8] text-base font-['Outfit']">Relatório de Empréstimos</h3>
              <div className="w-10 h-10 rounded-xl bg-[#17223B] border border-[#253659] text-[#C5CEDF] flex items-center justify-center shrink-0">
                <Banknote className="w-5 h-5" />
              </div>
            </div>

            <div>
              <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
                {loans.length}
              </p>
              <p className="text-xs text-[#A7B3C9] mt-0.5">contratos ativos/históricos</p>
            </div>
          </div>

          <p className="text-xs text-[#C5CEDF]">
            Resumo detalhado com principal, juros de 30%, vencimento e saldo devedor.
          </p>

          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => exportLoansPdf(loans, settings, 'Relatorio_Geral_Emprestimos')}
              className="flex-1 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs font-semibold py-2.5 rounded-xl border border-[#253659] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#EB8F8F]" /> PDF
            </button>
            <button
              onClick={() => exportLoansExcel(loans, settings, 'Geral')}
              className="flex-1 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs font-semibold py-2.5 rounded-xl border border-[#253659] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#BCE6CE]" /> Excel
            </button>
          </div>
        </div>

        {/* 3. Relatório de Clientes Inadimplentes */}
        <div className="bg-[#111A2E] border border-[#5A2B39] p-6 rounded-3xl shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-[#EB8F8F] text-base font-['Outfit']">Relatório de Inadimplência</h3>
              <div className="w-10 h-10 rounded-xl bg-[#2C1822] border border-[#5A2B39] text-[#EB8F8F] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
            </div>

            <div>
              <p className="text-2xl font-extrabold text-[#EB8F8F] font-['Outfit'] tabular-nums leading-tight">
                {overdueLoans.length}
              </p>
              <p className="text-xs text-[#A7B3C9] mt-0.5">contratos em atraso</p>
            </div>
          </div>

          <p className="text-xs text-[#C5CEDF]">
            Lista focada em cobrança: dias de atraso, multas acumuladas de R$20/dia e total a cobrar.
          </p>

          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => exportLoansPdf(overdueLoans, settings, 'Relatorio_Inadimplencia_Atraso')}
              className="flex-1 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs font-semibold py-2.5 rounded-xl border border-[#253659] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#EB8F8F]" /> PDF
            </button>
            <button
              onClick={() => exportLoansExcel(overdueLoans, settings, 'Inadimplentes')}
              className="flex-1 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs font-semibold py-2.5 rounded-xl border border-[#253659] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#BCE6CE]" /> Excel
            </button>
          </div>
        </div>

        {/* 4. Resumo Financeiro e Lucro Mensal — Single primary CTA on this screen */}
        <div className="bg-[#111A2E] border border-[#253659] p-6 rounded-3xl shadow-xl flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-bold text-[#F7F2E8] text-base font-['Outfit']">Lucro Mensal & DRE</h3>
              <div className="w-10 h-10 rounded-xl bg-[#17223B] border border-[#253659] text-[#BCE6CE] flex items-center justify-center shrink-0">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>

            <div>
              <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
                {paidLoans.length}
              </p>
              <p className="text-xs text-[#A7B3C9] mt-0.5">contratos quitados na DRE</p>
            </div>
          </div>

          <p className="text-xs text-[#C5CEDF]">
            Resumo consolidado de capital investido, juros obtidos, multas arrecadadas e balanço.
          </p>

          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => exportFinancialSummaryExcel(loans, settings)}
              className="w-full bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] text-xs font-extrabold py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[#060A14]/40"
            >
              <Download className="w-4 h-4" /> Baixar Planilha Consolidada (Excel)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
