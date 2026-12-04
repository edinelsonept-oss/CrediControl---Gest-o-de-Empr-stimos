import React, { useState } from 'react';
import {
  Users,
  Search,
  UserPlus,
  Phone,
  MessageSquare,
  MapPin,
  FileText,
  ChevronRight,
  Filter,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Client } from '../types';
import { formatCurrency, getLoanFinancialSummary } from '../utils/calculations';
import { openWhatsAppChat } from '../utils/whatsapp';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface ClientListProps {
  onSelectClient: (client: Client) => void;
  onEditClient: (client: Client) => void;
}

export const ClientList: React.FC<ClientListProps> = ({ onSelectClient }) => {
  const { clients, loans, settings, searchQuery, setSearchQuery, setIsClientModalOpen, deleteClient, currentUser } = useApp();
  const [statusFilter, setStatusFilter] = useState<'todos' | 'em_dia' | 'em_atraso' | 'quitado'>('todos');
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);

  const filteredClients = clients.filter((client) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      client.fullName.toLowerCase().includes(q) ||
      client.cpf.includes(q) ||
      client.phone.includes(q) ||
      client.whatsapp.includes(q);

    if (!matchesSearch) return false;

    if (statusFilter === 'todos') return true;

    const clientLoans = loans.filter((l) => l.clientId === client.id);
    const hasOverdue = clientLoans.some(
      (l) => getLoanFinancialSummary(l, undefined, settings.defaultDailyFine).isOverdue
    );
    const allPaid =
      clientLoans.length > 0 &&
      clientLoans.every((l) => getLoanFinancialSummary(l, undefined, settings.defaultDailyFine).isPaid);

    if (statusFilter === 'em_atraso') return hasOverdue;
    if (statusFilter === 'quitado') return allPaid;
    if (statusFilter === 'em_dia') return !hasOverdue && !allPaid;

    return true;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2.5">
            <Users className="w-7 h-7 text-[#A7B3C9]" /> Cadastro de Clientes
          </h2>
          <p className="text-[#A7B3C9] text-sm mt-0.5">
            Gerencie os dados pessoais, garantias, documentos e localização dos tomadores de empréstimo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsClientModalOpen(true)}
          className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-bold text-sm px-4 py-2.5 rounded-2xl shadow-lg transition-all flex items-center gap-2 cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4 stroke-[3]" /> Cadastrar Novo Cliente
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#111A2E] p-4 rounded-2xl border border-[#253659] flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C8AA6]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar por Nome, CPF, Telefone..."
            className="w-full bg-[#17223B] border border-[#253659] focus:border-[#4B6496] text-[#F7F2E8] placeholder-[#7C8AA6] text-sm rounded-xl pl-10 pr-4 py-2 outline-none transition-all"
          />
        </div>

        {/* Status Filter Chips (neutral active state so primary CTA owns the accent) */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          <span className="text-xs text-[#A7B3C9] font-semibold flex items-center gap-1 mr-1">
            <Filter className="w-3.5 h-3.5 text-[#7C8AA6]" /> Filtrar:
          </span>
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'em_dia', label: 'Em dia' },
            { id: 'em_atraso', label: 'Em atraso' },
            { id: 'quitado', label: 'Quitados' },
          ].map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setStatusFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#253659] text-[#F7F2E8] border border-[#3B5180] font-bold shadow-sm'
                  : 'bg-[#17223B] text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#1E2C4D] border border-[#253659]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Clients Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredClients.length === 0 ? (
          <div className="col-span-full py-12 text-center text-[#A7B3C9] bg-[#111A2E] rounded-3xl border border-[#253659]">
            <Users className="w-10 h-10 text-[#7C8AA6] mx-auto mb-2" />
            <p className="text-sm font-semibold">Nenhum cliente encontrado com os filtros atuais.</p>
          </div>
        ) : (
          filteredClients.map((client) => {
            const clientLoans = loans.filter((l) => l.clientId === client.id);
            const hasOverdue = clientLoans.some(
              (l) => getLoanFinancialSummary(l, undefined, settings.defaultDailyFine).isOverdue
            );
            const totalRemaining = clientLoans.reduce(
              (sum, l) => sum + getLoanFinancialSummary(l, undefined, settings.defaultDailyFine).remainingBalance,
              0
            );

            return (
              <div
                key={client.id}
                className="bg-[#111A2E] border border-[#253659] hover:border-[#324773] rounded-3xl p-5 shadow-lg flex flex-col justify-between transition-all hover:scale-[1.01] group"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={
                          client.photoUrl ||
                          'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'
                        }
                        alt={client.fullName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-2xl object-cover border border-[#324773] shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#F7F2E8] truncate font-['Outfit']">
                          {client.fullName}
                        </h3>
                        <p className="text-xs text-[#A7B3C9] font-mono">{client.cpf}</p>
                      </div>
                    </div>

                    {hasOverdue ? (
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#2C1822] text-[#EB8F8F] border border-[#5A2B39] shrink-0 whitespace-nowrap">
                        Em Atraso
                      </span>
                    ) : totalRemaining > 0 ? (
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#17223B] text-[#C5CEDF] border border-[#2C3E66] shrink-0 whitespace-nowrap">
                        Em dia
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#17223B] text-[#9BB0D9] border border-[#2C3E66] shrink-0 whitespace-nowrap">
                        Quitado
                      </span>
                    )}
                  </div>

                  {/* Details */}
                  <div className="space-y-1.5 text-xs text-[#A7B3C9] mb-4 bg-[#0E1629] p-3 rounded-2xl border border-[#1F2D4D]">
                    <p className="flex items-center gap-2 text-[#C5CEDF]">
                      <Phone className="w-3.5 h-3.5 text-[#7C8AA6]" /> {client.phone}
                    </p>
                    <p className="flex items-center gap-2 text-[#C5CEDF] truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#7C8AA6]" /> {client.address.neighborhood}, {client.address.city}
                    </p>
                    <p className="flex items-center gap-2 text-[#A7B3C9]">
                      <FileText className="w-3.5 h-3.5 text-[#7C8AA6]" /> Documentos: {client.documents?.length || 0} anexado(s)
                    </p>
                  </div>
                </div>

                {/* Footer metrics & actions (Rule 5: Large Number First, Small Text Underneath) */}
                <div className="pt-3 border-t border-[#1F2D4D] flex items-center justify-between gap-2">
                  <div>
                    <span className="text-base font-extrabold text-[#F7F2E8] tabular-nums block leading-tight">
                      {formatCurrency(totalRemaining)}
                    </span>
                    <span className="text-[11px] text-[#A7B3C9] block">Saldo devedor</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openWhatsAppChat(client.whatsapp, `Olá ${client.fullName.split(' ')[0]}!`)}
                      className="p-2 bg-[#17223B] hover:bg-[#1E2C4D] text-[#C5CEDF] hover:text-[#F7F2E8] border border-[#2C3E66] rounded-xl transition-all cursor-pointer"
                      title="WhatsApp"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                    {currentUser.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => setClientToDelete(client)}
                        className="p-2 text-[#EB8F8F] hover:text-[#F7F2E8] bg-[#2C1822] hover:bg-[#9E3535] border border-[#5A2B39] rounded-xl transition-all cursor-pointer flex items-center justify-center"
                        title="Excluir cliente"
                        aria-label="Excluir cliente"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectClient(client)}
                      className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] font-semibold text-xs px-3 py-2 rounded-xl transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      Ver Perfil <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal de Confirmação Exclusiva para Cliente */}
      <ConfirmDeleteModal
        isOpen={!!clientToDelete}
        onClose={() => setClientToDelete(null)}
        onConfirm={() => {
          if (clientToDelete) {
            deleteClient(clientToDelete.id);
            setClientToDelete(null);
          }
        }}
        title="Excluir Cliente"
        message={`VOCÊ DESEJA EXCLUIR O CLIENTE ${clientToDelete?.fullName.toUpperCase()} E SEUS EMPRÉSTIMOS? SE SIM CLIQUE EM (DELETAR) SE NÃO CLIQUE EM (NÃO )`}
        confirmLabel="DELETAR"
        cancelLabel="NÃO"
      />
    </div>
  );
};
