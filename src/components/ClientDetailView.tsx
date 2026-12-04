import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Phone,
  MessageSquare,
  MapPin,
  FileText,
  DollarSign,
  Plus,
  Edit,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Download,
  Camera,
} from 'lucide-react';
import L from 'leaflet';
import { useApp } from '../context/AppContext';
import { Client, ClientDocument, Loan } from '../types';
import { formatCurrency, formatDate, getLoanFinancialSummary } from '../utils/calculations';
import { openWhatsAppChat } from '../utils/whatsapp';
import { escapeHtml } from '../utils/securityValidator';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { DocumentScannerModal } from './DocumentScannerModal';

interface ClientDetailViewProps {
  client: Client;
  onBack: () => void;
  onEdit: () => void;
}

export const ClientDetailView: React.FC<ClientDetailViewProps> = ({ client, onBack, onEdit }) => {
  const {
    clients,
    loans,
    settings,
    updateClient,
    deleteClient,
    deleteLoan,
    setIsLoanModalOpen,
    setSelectedLoanDetail,
    setActiveTab,
  } = useApp();

  // Always bind to the latest client from context to receive live updates
  const currentClient = clients.find((c) => c.id === client.id) || client;

  const [previewDocUrl, setPreviewDocUrl] = useState<string | null>(null);
  const [loanToDelete, setLoanToDelete] = useState<Loan | null>(null);
  const [isClientDeleteConfirmOpen, setIsClientDeleteConfirmOpen] = useState<boolean>(false);
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [docToDelete, setDocToDelete] = useState<ClientDocument | null>(null);
  const [toastNotification, setToastNotification] = useState<string | null>(null);

  const clientLoans = loans.filter((l) => l.clientId === currentClient.id);

  // Client financial summary
  let clientTotalLoaned = 0;
  let clientTotalPaid = 0;
  let clientRemainingBalance = 0;
  let clientOverdueCount = 0;

  clientLoans.forEach((loan) => {
    const summary = getLoanFinancialSummary(loan, undefined, settings.defaultDailyFine);
    clientTotalLoaned += loan.principalAmount;
    clientTotalPaid += summary.totalPaid;
    clientRemainingBalance += summary.remainingBalance;
    if (summary.isOverdue) clientOverdueCount += 1;
  });

  const mapContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mapContainerRef.current || !currentClient.location) return;

    const lat = Number(currentClient.location.lat);
    const lng = Number(currentClient.location.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const map = L.map(mapContainerRef.current).setView([lat, lng], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const customIcon = L.divIcon({
      className: 'custom-map-pin',
      html: `<div style="background-color: #7D95C4; width: 24px; height: 24px; border-radius: 50%; border: 3px solid #0B1120; box-shadow: 0 4px 12px rgba(11,17,32,0.55);"></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });

    L.marker([lat, lng], { icon: customIcon })
      .addTo(map)
      .bindPopup(
        `<b>${escapeHtml(currentClient.fullName)}</b><br/>${escapeHtml(currentClient.address.street)}, ${escapeHtml(currentClient.address.number)}`
      )
      .openPopup();

    return () => {
      map.remove();
    };
  }, [currentClient]);

  const handleConfirmDeleteClient = () => {
    deleteClient(currentClient.id);
    setIsClientDeleteConfirmOpen(false);
    onBack();
  };

  const handleSaveScannedDocument = (newDoc: ClientDocument) => {
    const existingDocs = currentClient.documents || [];
    const updatedDocs = [newDoc, ...existingDocs];
    updateClient(currentClient.id, { documents: updatedDocs });
    setToastNotification('Documento escaneado e salvo com sucesso no perfil e no Firestore!');
    setTimeout(() => {
      setToastNotification(null);
    }, 4000);
  };

  const handleConfirmDeleteDoc = () => {
    if (!docToDelete) return;
    const existingDocs = currentClient.documents || [];
    const updatedDocs = existingDocs.filter((d) => d.id !== docToDelete.id);
    updateClient(currentClient.id, { documents: updatedDocs });
    setDocToDelete(null);
    setToastNotification('Documento removido do perfil.');
    setTimeout(() => {
      setToastNotification(null);
    }, 3000);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-xs font-semibold text-[#C5CEDF] hover:text-[#F7F2E8] bg-[#17223B] hover:bg-[#1E2C4D] px-3.5 py-2 rounded-xl transition-all border border-[#253659] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Voltar para Lista
        </button>

        <div className="flex items-center gap-2">
          {/* Primary CTA of this screen */}
          <button
            onClick={() => setIsScannerOpen(true)}
            className="flex items-center gap-1.5 bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] text-xs font-extrabold px-4 py-2 rounded-xl shadow-lg shadow-[#060A14]/40 transition-all cursor-pointer"
            title="Escanear contratos ou documentos de identificação com a câmera"
          >
            <Camera className="w-4 h-4 stroke-[2.5]" /> Escanear Documento
          </button>

          <button
            onClick={onEdit}
            className="flex items-center gap-1.5 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs font-semibold px-3.5 py-2 rounded-xl border border-[#253659] transition-all cursor-pointer"
          >
            <Edit className="w-3.5 h-3.5 text-[#A7B3C9]" /> Editar
          </button>

          <button
            onClick={() => setIsClientDeleteConfirmOpen(true)}
            className="flex items-center gap-1.5 bg-[#2C1822] hover:bg-[#9E3535] text-[#EB8F8F] hover:text-[#F7F2E8] border border-[#5A2B39] text-xs font-semibold px-3.5 py-2 rounded-xl transition-all cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Excluir Cliente
          </button>
        </div>
      </div>

      {/* Main Client Profile Hero Card */}
      <div className="bg-[#111A2E] rounded-3xl p-6 border border-[#253659] shadow-xl flex flex-col md:flex-row gap-6 items-start">
        <img
          src={currentClient.photoUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}
          alt={currentClient.fullName}
          className="w-24 h-24 rounded-2xl object-cover border-2 border-[#3B5180] shadow-md shrink-0"
        />

        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit']">{currentClient.fullName}</h2>
              <p className="text-xs text-[#A7B3C9] mt-0.5">
                CPF: <span className="text-[#F7F2E8] font-mono">{currentClient.cpf}</span> | RG: <span className="text-[#F7F2E8]">{currentClient.rg || 'Não informado'}</span>
              </p>
            </div>

            {/* Status indicator badge */}
            <div>
              {clientOverdueCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#2C1822] text-[#EB8F8F] border border-[#5A2B39]">
                  <AlertTriangle className="w-3.5 h-3.5" /> Cliente em Atraso ({clientOverdueCount})
                </span>
              ) : clientRemainingBalance > 0 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#152824] text-[#BCE6CE] border border-[#2B5347]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Cliente em Dia
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#17223B] text-[#9BB0D9] border border-[#2C3E66]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Contratos Quitados
                </span>
              )}
            </div>
          </div>

          {/* Quick Contact & WhatsApp Launcher */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => openWhatsAppChat(currentClient.whatsapp, `Olá ${currentClient.fullName.split(' ')[0]}, como vai? Falo da ${settings.companyName}.`)}
              className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] font-bold text-xs px-4 py-2 rounded-xl transition-all flex items-center gap-2 cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 text-[#C5CEDF]" /> Falar no WhatsApp
            </button>
            <a
              href={`tel:${currentClient.phone}`}
              className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] text-xs font-semibold px-4 py-2 rounded-xl transition-all border border-[#253659] flex items-center gap-2"
            >
              <Phone className="w-4 h-4 text-[#A7B3C9]" /> Ligar ({currentClient.phone})
            </a>
          </div>
        </div>
      </div>

      {/* Grid: Details & Map */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Address & GPS Location Card */}
        <div className="lg:col-span-2 bg-[#111A2E] p-6 rounded-3xl border border-[#253659] shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#A7B3C9]" /> Endereço & Localização do Imóvel
            </h3>
            {currentClient.location &&
              Number.isFinite(Number(currentClient.location.lat)) &&
              Number.isFinite(Number(currentClient.location.lng)) && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  `${Number(currentClient.location.lat)},${Number(currentClient.location.lng)}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-[#C5CEDF] hover:text-[#F7F2E8] hover:underline flex items-center gap-1 font-semibold"
              >
                Abrir no Google Maps <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <p className="text-sm text-[#C5CEDF]">
            {currentClient.address.street}, {currentClient.address.number} - {currentClient.address.neighborhood},{' '}
            {currentClient.address.city} - {currentClient.address.state} (CEP: {currentClient.address.cep})
            {currentClient.address.complement && <span className="block text-xs text-[#A7B3C9]">Comp: {currentClient.address.complement}</span>}
          </p>

          <div ref={mapContainerRef} className="w-full h-64 rounded-2xl border border-[#253659] overflow-hidden shadow-inner z-10" />
        </div>

        {/* Client Financial Metrics — Rule 5: Large number first, small text underneath */}
        <div className="bg-[#111A2E] p-6 rounded-3xl border border-[#253659] shadow-xl flex flex-col justify-between space-y-4">
          <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-[#A7B3C9]" /> Resumo Financeiro do Cliente
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#17223B] border border-[#253659] rounded-2xl p-3.5">
              <p className="text-lg font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
                {formatCurrency(clientTotalLoaned)}
              </p>
              <p className="text-[11px] font-medium text-[#A7B3C9] mt-1">Total emprestado</p>
            </div>

            <div className="bg-[#17223B] border border-[#253659] rounded-2xl p-3.5">
              <p className="text-lg font-extrabold text-[#BCE6CE] font-['Outfit'] tabular-nums leading-tight">
                {formatCurrency(clientTotalPaid)}
              </p>
              <p className="text-[11px] font-medium text-[#A7B3C9] mt-1">Total pago acumulado</p>
            </div>

            <div className="bg-[#17223B] border border-[#253659] rounded-2xl p-3.5">
              <p className="text-lg font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
                {formatCurrency(clientRemainingBalance)}
              </p>
              <p className="text-[11px] font-medium text-[#A7B3C9] mt-1">Saldo devedor atual</p>
            </div>

            <div className="bg-[#17223B] border border-[#253659] rounded-2xl p-3.5">
              <p className="text-lg font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
                {clientLoans.length}
              </p>
              <p className="text-[11px] font-medium text-[#A7B3C9] mt-1">Contratos registrados</p>
            </div>
          </div>

          <button
            onClick={() => setIsLoanModalOpen(true)}
            className="w-full bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Novo Empréstimo para {currentClient.fullName.split(' ')[0]}
          </button>
        </div>
      </div>

      {/* Attached Mandatory Documents */}
      <div className="bg-[#111A2E] p-6 rounded-3xl border border-[#253659] shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#A7B3C9]" /> Documentos Anexados do Cliente
            </h3>
            <span className="text-xs bg-[#17223B] text-[#C5CEDF] px-2.5 py-0.5 rounded-full font-semibold border border-[#253659] tabular-nums">
              {currentClient.documents?.length || 0}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsScannerOpen(true)}
            className="flex items-center gap-1.5 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] text-xs font-bold px-3.5 py-1.5 rounded-xl transition-all cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" /> Escanear Novo Documento
          </button>
        </div>

        {(!currentClient.documents || currentClient.documents.length === 0) ? (
          <div className="text-center py-8 border border-dashed border-[#253659] rounded-2xl p-6 bg-[#0D1527] space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#17223B] border border-[#253659] text-[#A7B3C9] flex items-center justify-center mx-auto">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#F7F2E8]">Nenhum documento anexado ainda</p>
              <p className="text-xs text-[#A7B3C9] mt-1 max-w-md mx-auto">
                Use a câmera do seu dispositivo para escanear contratos assinados, RG, CNH ou comprovantes e salvar instantaneamente no perfil e no Firestore.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              className="inline-flex items-center gap-2 bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] font-bold text-xs px-5 py-2.5 rounded-xl transition-all cursor-pointer"
            >
              <Camera className="w-4 h-4" /> Abrir Scanner com Câmera
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {currentClient.documents.map((doc) => (
              <div
                key={doc.id}
                className="bg-[#0D1527] border border-[#253659] rounded-2xl p-3.5 flex flex-col justify-between hover:border-[#3B5180] transition-all group"
              >
                <div className="flex items-start gap-3 overflow-hidden">
                  <div
                    onClick={() => setPreviewDocUrl(doc.url)}
                    className="w-11 h-11 rounded-xl bg-[#17223B] text-[#C5CEDF] flex items-center justify-center shrink-0 mt-0.5 cursor-pointer overflow-hidden border border-[#253659] hover:border-[#3B5180] transition-colors"
                    title="Clique para visualizar"
                  >
                    {doc.fileType === 'pdf' || doc.url?.startsWith('data:application/pdf') ? (
                      <div className="flex flex-col items-center justify-center text-[#EB8F8F] font-bold text-[9px]">
                        <FileText className="w-5 h-5 text-[#EB8F8F]" />
                        <span>PDF</span>
                      </div>
                    ) : doc.url ? (
                      <img
                        src={doc.url}
                        alt={doc.name}
                        className="w-full h-full object-cover rounded-xl"
                      />
                    ) : (
                      <FileText className="w-5 h-5" />
                    )}
                  </div>
                  <div className="overflow-hidden flex-1">
                    <p className="text-xs font-bold text-[#F7F2E8] truncate" title={doc.name}>
                      {doc.name}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[10px] text-[#9BB0D9] font-bold uppercase tracking-wider">
                        {doc.type === 'contrato_assinado'
                          ? 'Contrato'
                          : doc.type === 'rg_cnh'
                          ? 'RG / CNH'
                          : doc.type === 'comprovante_residencia'
                          ? 'Comprovante'
                          : doc.type === 'foto_residencia'
                          ? 'Foto Imóvel'
                          : doc.type.replace('_', ' ')}
                      </span>
                      {doc.uploadedAt && (
                        <span className="text-[10px] text-[#A7B3C9]">
                          • {formatDate(doc.uploadedAt)}
                        </span>
                      )}
                    </div>
                    {doc.notes && (
                      <p className="text-[11px] text-[#A7B3C9] mt-1 line-clamp-1 italic">
                        "{doc.notes}"
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-3 mt-2 border-t border-[#1E2C4D]">
                  <button
                    onClick={() => setPreviewDocUrl(doc.url)}
                    className="p-1.5 text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B] rounded-lg cursor-pointer transition-colors"
                    title="Visualizar documento em tela cheia"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <a
                    href={doc.url}
                    download={doc.name}
                    className="p-1.5 text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B] rounded-lg transition-colors"
                    title="Baixar documento"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                  <button
                    onClick={() => setDocToDelete(doc)}
                    className="p-1.5 text-[#A7B3C9] hover:text-[#EB8F8F] hover:bg-[#2C1822] rounded-lg cursor-pointer transition-colors"
                    title="Excluir este documento"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Loans History Table */}
      <div className="bg-[#111A2E] p-6 rounded-3xl border border-[#253659] shadow-xl space-y-4">
        <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit']">Histórico de Empréstimos</h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-[#C5CEDF]">
            <thead className="text-xs uppercase bg-[#0D1527] text-[#A7B3C9] border-b border-[#253659]">
              <tr>
                <th className="py-3 px-4 font-semibold">Data Empréstimo</th>
                <th className="py-3 px-4 font-semibold">Valor Emprestado</th>
                <th className="py-3 px-4 font-semibold">Juros (30%)</th>
                <th className="py-3 px-4 font-semibold">Vencimento</th>
                <th className="py-3 px-4 font-semibold text-right">Total Atualizado</th>
                <th className="py-3 px-4 font-semibold text-right">Saldo Devedor</th>
                <th className="py-3 px-4 font-semibold text-center">Status</th>
                <th className="py-3 px-4 font-semibold text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2C4D]">
              {clientLoans.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-xs text-[#A7B3C9]">
                    Nenhum empréstimo cadastrado para este cliente ainda.
                  </td>
                </tr>
              ) : (
                clientLoans.map((loan) => {
                  const summary = getLoanFinancialSummary(loan, undefined, settings.defaultDailyFine);
                  return (
                    <tr
                      key={loan.id}
                      onClick={() => {
                        setSelectedLoanDetail(loan);
                        setActiveTab('loans');
                      }}
                      className="hover:bg-[#17223B]/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 text-xs font-medium">{formatDate(loan.loanDate)}</td>
                      <td className="py-3 px-4 font-semibold text-[#F7F2E8] tabular-nums">{formatCurrency(loan.principalAmount)}</td>
                      <td className="py-3 px-4 text-xs text-[#A7B3C9] tabular-nums">
                        {loan.interestRatePercent}% ({formatCurrency(loan.interestAmount)})
                      </td>
                      <td className="py-3 px-4 text-xs">{formatDate(loan.dueDate)}</td>
                      <td className="py-3 px-4 text-right font-medium tabular-nums">{formatCurrency(summary.updatedTotalAmount)}</td>
                      <td className="py-3 px-4 text-right font-bold text-[#F7F2E8] tabular-nums">
                        {formatCurrency(summary.remainingBalance)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {summary.isPaid ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#17223B] text-[#9BB0D9] border border-[#2C3E66]">
                            Quitado
                          </span>
                        ) : summary.isOverdue ? (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#2C1822] text-[#EB8F8F] border border-[#5A2B39]">
                            Em Atraso ({summary.delayDays}d)
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#152824] text-[#BCE6CE] border border-[#2B5347]">
                            Em dia
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setLoanToDelete(loan);
                          }}
                          className="bg-[#2C1822] hover:bg-[#9E3535] text-[#EB8F8F] hover:text-[#F7F2E8] p-1.5 rounded-lg transition-all cursor-pointer"
                          title="Excluir Empréstimo"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Document Image / PDF Preview Modal */}
      {previewDocUrl && (
        <div
          className="fixed inset-0 z-50 bg-[#060A14]/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          onClick={() => setPreviewDocUrl(null)}
        >
          <div
            className="relative w-full max-w-4xl max-h-[92vh] bg-[#111A2E] border border-[#253659] rounded-3xl overflow-hidden p-3 sm:p-5 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-[#253659]">
              <span className="text-xs font-bold text-[#C5CEDF] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#A7B3C9]" /> Visualização do Documento
              </span>

              <div className="flex items-center gap-2">
                <a
                  href={previewDocUrl}
                  download="documento"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 text-xs font-semibold text-[#C5CEDF] hover:text-[#F7F2E8] bg-[#17223B] hover:bg-[#1E2C4D] rounded-xl flex items-center gap-1.5 transition-colors border border-[#253659]"
                  title="Baixar arquivo"
                >
                  <Download className="w-3.5 h-3.5 text-[#A7B3C9]" />
                  <span>Baixar</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDocUrl(null)}
                  className="p-1.5 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-xl hover:bg-[#17223B] transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto flex items-center justify-center min-h-[300px]">
              {previewDocUrl.startsWith('data:application/pdf') || previewDocUrl.endsWith('.pdf') ? (
                <iframe
                  src={previewDocUrl}
                  title="Documento PDF"
                  className="w-full h-[75vh] rounded-2xl border border-[#253659] bg-[#F6F0E4]"
                />
              ) : (
                <img
                  src={previewDocUrl}
                  alt="Documento"
                  className="max-w-full max-h-[75vh] object-contain rounded-2xl mx-auto shadow-md"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Loan Modal */}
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

      {/* Confirm Delete Client Modal */}
      <ConfirmDeleteModal
        isOpen={isClientDeleteConfirmOpen}
        onClose={() => setIsClientDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDeleteClient}
        title="Excluir Cliente"
        message={`VOCÊ DESEJA EXCLUIR O CLIENTE ${currentClient.fullName.toUpperCase()} E SEUS EMPRÉSTIMOS? SE SIM CLIQUE EM (DELETAR) SE NÃO CLIQUE EM (NÃO )`}
      />

      {/* Confirm Delete Document Modal */}
      <ConfirmDeleteModal
        isOpen={!!docToDelete}
        onClose={() => setDocToDelete(null)}
        onConfirm={handleConfirmDeleteDoc}
        title="Excluir Documento"
        message={`Deseja realmente remover o documento "${docToDelete?.name}" do perfil de ${currentClient.fullName}?`}
      />

      {/* Document Scanner Camera Modal */}
      <DocumentScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        client={currentClient}
        onSaveDocument={handleSaveScannedDocument}
      />

      {/* Success Toast Notification */}
      {toastNotification && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#152824] text-[#F7F2E8] font-bold text-xs px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-2.5 border border-[#2B5347]">
          <CheckCircle2 className="w-4 h-4 text-[#BCE6CE] shrink-0" />
          <span>{toastNotification}</span>
        </div>
      )}
    </div>
  );
};
