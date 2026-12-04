import React from 'react';
import {
  Bell,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  CheckCheck,
  Calendar,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export const MyNotificationsView: React.FC = () => {
  const {
    employeeNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    currentUser,
    setActiveTab,
  } = useApp();

  const userNotifs = employeeNotifications.filter(
    (n) => n.employeeEmail.toLowerCase() === currentUser.email.toLowerCase()
  );

  const unreadCount = userNotifs.filter((n) => !n.read).length;

  return (
    <div className="space-y-6 pb-12 font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2.5">
            <Bell className="w-7 h-7 text-[#A7B3C9]" /> MINHAS NOTIFICAÇÕES
          </h2>
          <p className="text-[#A7B3C9] text-sm mt-0.5">
            Histórico completo de decisões administrativas, avisos e comunicações sobre seu acesso.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllNotificationsAsRead}
            className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-extrabold px-4 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-[#060A14]/40 transition-all cursor-pointer shrink-0 active:scale-98"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Marcar Todas como Lidas</span>
          </button>
        )}
      </div>

      {/* Summary Stats — Rule 5: large value first, small label underneath */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#111A2E] border border-[#253659] p-4 rounded-2xl flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#17223B] border border-[#253659] text-[#A7B3C9] flex items-center justify-center font-bold shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <p className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] tabular-nums leading-tight">
              {userNotifs.length}
            </p>
            <p className="text-xs text-[#A7B3C9] font-medium mt-0.5">Total de Notificações</p>
          </div>
        </div>

        <div className="bg-[#111A2E] border border-[#253659] p-4 rounded-2xl flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#262319] text-[#E5C67A] border border-[#4E4527] flex items-center justify-center font-bold shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <p className="text-2xl font-extrabold text-[#E5C67A] font-['Outfit'] tabular-nums leading-tight">
              {unreadCount}
            </p>
            <p className="text-xs text-[#A7B3C9] font-medium mt-0.5">Não Lidas</p>
          </div>
        </div>

        <div className="bg-[#111A2E] border border-[#253659] p-4 rounded-2xl flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#152824] text-[#BCE6CE] border border-[#2B5347] flex items-center justify-center font-bold shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-2xl font-extrabold text-[#BCE6CE] font-['Outfit'] leading-tight">
              Autorizado
            </p>
            <p className="text-xs text-[#A7B3C9] font-medium mt-0.5">Acesso Atual</p>
          </div>
        </div>
      </div>

      {/* Notifications List */}
      <div className="space-y-3">
        {userNotifs.length === 0 ? (
          <div className="bg-[#111A2E] border border-[#253659] rounded-3xl p-12 text-center space-y-3">
            <Sparkles className="w-10 h-10 text-[#7C8AA6] mx-auto" />
            <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit']">
              Nenhuma notificação registrada
            </h3>
            <p className="text-xs text-[#A7B3C9] max-w-sm mx-auto">
              Todas as decisões administrativas e comunicações do sistema serão exibidas nesta central.
            </p>
          </div>
        ) : (
          userNotifs.map((n) => {
            const isApproval = n.type === 'approval';
            const isRejection = n.type === 'rejection';
            const isSuspension = n.type === 'suspension';

            return (
              <div
                key={n.id}
                onClick={() => !n.read && markNotificationAsRead(n.id)}
                className={`p-5 rounded-3xl border transition-all cursor-pointer relative shadow-lg ${
                  !n.read ? 'border-l-4 border-l-[#F7F2E8]' : 'opacity-90'
                } ${
                  isApproval
                    ? 'bg-[#111A2E] border-[#2B5347]'
                    : isRejection
                    ? 'bg-[#111A2E] border-[#5A2B39]'
                    : isSuspension
                    ? 'bg-[#111A2E] border-[#4E4527]'
                    : 'bg-[#111A2E] border-[#253659]'
                }`}
              >
                <div className="flex items-start justify-between gap-4 mb-2">
                  <div className="flex items-center gap-2.5">
                    {isApproval && (
                      <div className="w-8 h-8 rounded-xl bg-[#152824] border border-[#2B5347] flex items-center justify-center text-[#BCE6CE] shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                    )}
                    {isRejection && (
                      <div className="w-8 h-8 rounded-xl bg-[#2C1822] border border-[#5A2B39] flex items-center justify-center text-[#EB8F8F] shrink-0">
                        <XCircle className="w-4 h-4" />
                      </div>
                    )}
                    {isSuspension && (
                      <div className="w-8 h-8 rounded-xl bg-[#262319] border border-[#4E4527] flex items-center justify-center text-[#E5C67A] shrink-0">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                    )}
                    {!isApproval && !isRejection && !isSuspension && (
                      <div className="w-8 h-8 rounded-xl bg-[#17223B] border border-[#253659] flex items-center justify-center text-[#C5CEDF] shrink-0">
                        <Info className="w-4 h-4" />
                      </div>
                    )}

                    <div>
                      <h4 className="font-bold text-[#F7F2E8] text-sm font-['Outfit'] uppercase tracking-wide">
                        {n.title}
                      </h4>
                      <span className="text-[11px] text-[#A7B3C9] flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3" />
                        {new Date(n.createdAt).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  {!n.read && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#17223B] text-[#F7F2E8] border border-[#3B5180] uppercase tracking-wider shrink-0">
                      Não lida
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#C5CEDF] leading-relaxed pl-10.5">
                  {n.message}
                </p>

                {n.reason && (
                  <div className="mt-3 ml-10.5 p-3 bg-[#0D1527] border border-[#253659] rounded-xl text-xs space-y-0.5">
                    <span className="text-[#A7B3C9] font-bold block text-[11px]">
                      Motivo registrado:
                    </span>
                    <p className="text-[#F7F2E8] italic">{n.reason}</p>
                  </div>
                )}

                {n.actionLabel && (
                  <div className="mt-3 ml-10.5">
                    <button
                      type="button"
                      onClick={() => setActiveTab('dashboard')}
                      className="bg-[#17223B] hover:bg-[#1E2C4D] text-[#F7F2E8] border border-[#2C3E66] font-extrabold px-4 py-1.5 rounded-xl text-xs cursor-pointer transition-colors"
                    >
                      {n.actionLabel}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
