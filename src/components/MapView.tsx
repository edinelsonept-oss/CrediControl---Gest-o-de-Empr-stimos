import React, { useEffect, useRef } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import L from 'leaflet';
import { useApp } from '../context/AppContext';
import { formatCurrency, getLoanFinancialSummary } from '../utils/calculations';
import { escapeHtml } from '../utils/securityValidator';

export const MapView: React.FC = () => {
  const { clients, loans, settings, setSelectedClientDetail, setActiveTab } = useApp();
  const mapContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Centered at Salinópolis / PA default coordinates or average of clients
    const map = L.map(mapContainerRef.current).setView([-0.6136, -47.3562], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    clients.forEach((client) => {
      if (!client.location) return;
      const lat = Number(client.location.lat);
      const lng = Number(client.location.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const clientLoans = loans.filter((l) => l.clientId === client.id);
      const hasOverdue = clientLoans.some(
        (l) => getLoanFinancialSummary(l, undefined, settings.defaultDailyFine).isOverdue
      );
      const totalRemaining = clientLoans.reduce(
        (sum, l) => sum + getLoanFinancialSummary(l, undefined, settings.defaultDailyFine).remainingBalance,
        0
      );

      const color = hasOverdue ? '#C95B5B' : totalRemaining > 0 ? '#7D95C4' : '#D8CEBC';

      const customIcon = L.divIcon({
        className: 'custom-map-marker',
        html: `<div style="background-color: ${color}; width: 26px; height: 26px; border-radius: 50%; border: 3px solid #0B1120; box-shadow: 0 4px 12px rgba(11,17,32,0.6); display: flex; align-items: center; justify-content: center; color: #0B1120; font-weight: 800; font-size: 11px;">$</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });

      const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);

      const popupContent = `
        <div style="font-family: sans-serif; padding: 4px; min-width: 180px;">
          <b style="font-size: 14px; color: #0F172A;">${escapeHtml(client.fullName)}</b><br/>
          <span style="font-size: 11px; color: #475569;">${escapeHtml(client.address.street)}, ${escapeHtml(client.address.number)}</span><br/>
          <span style="font-size: 11px; color: #475569;">${escapeHtml(client.address.neighborhood)} - ${escapeHtml(client.address.city)}</span><br/>
          <div style="margin-top: 6px; color: #0F172A; font-weight: bold; font-size: 12px;">
            Saldo Devedor: R$ ${totalRemaining.toFixed(2)}
          </div>
        </div>
      `;

      marker.bindPopup(popupContent);
    });

    return () => {
      map.remove();
    };
  }, [clients, loans, settings]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2.5">
            <MapPin className="w-7 h-7 text-[#A7B3C9]" /> Mapa Geográfico de Clientes & Cobranças
          </h2>
          <p className="text-[#A7B3C9] text-sm mt-0.5">
            Visualize a localização das residências no mapa para planejamento de rotas presenciais e cobranças.
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 bg-[#111A2E] p-3 rounded-2xl border border-[#253659] text-xs">
          <span className="flex items-center gap-1.5 text-[#C5CEDF] font-semibold">
            <span className="w-3 h-3 rounded-full bg-[#7D95C4]"></span> Em dia
          </span>
          <span className="flex items-center gap-1.5 text-[#EB8F8F] font-semibold">
            <span className="w-3 h-3 rounded-full bg-[#C95B5B]"></span> Em Atraso
          </span>
          <span className="flex items-center gap-1.5 text-[#D8CEBC] font-semibold">
            <span className="w-3 h-3 rounded-full bg-[#D8CEBC]"></span> Quitados
          </span>
        </div>
      </div>

      {/* Map container */}
      <div className="bg-[#111A2E] rounded-3xl border border-[#253659] p-2 shadow-2xl overflow-hidden">
        <div ref={mapContainerRef} className="w-full h-[600px] rounded-2xl overflow-hidden z-10" />
      </div>

      {/* Quick Location Cards List */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {clients.map((client) => {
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
              className="bg-[#111A2E] border border-[#253659] p-4 rounded-2xl hover:border-[#3B5180] transition-all flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      hasOverdue ? 'bg-[#C95B5B]' : totalRemaining > 0 ? 'bg-[#7D95C4]' : 'bg-[#D8CEBC]'
                    }`}
                  />
                  <h4 className="font-bold text-[#F7F2E8] text-sm truncate">{client.fullName}</h4>
                </div>
                <p className="text-xs text-[#A7B3C9] truncate max-w-[200px] mt-0.5">
                  {client.address.street}, {client.address.number} - {client.address.neighborhood}
                </p>
                <div className="mt-2">
                  <span className="text-sm font-extrabold text-[#F7F2E8] tabular-nums block leading-tight">
                    {formatCurrency(totalRemaining)}
                  </span>
                  <span className="text-[10px] text-[#A7B3C9]">Saldo devedor</span>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedClientDetail(client);
                  setActiveTab('clients');
                }}
                className="p-2.5 bg-[#17223B] hover:bg-[#1E2C4D] text-[#C5CEDF] hover:text-[#F7F2E8] border border-[#253659] rounded-xl transition-all cursor-pointer shrink-0"
                title="Ver perfil completo"
              >
                <Navigation className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
