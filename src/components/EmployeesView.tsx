import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  UserPlus,
  Search,
  KeyRound,
  Shield,
  CheckCircle2,
  XCircle,
  Edit2,
  Trash2,
  Eye,
  UserX,
  Phone,
  Mail,
  Lock,
  AlertCircle,
  X,
  RefreshCw,
  Clock,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { EmployeeUser } from '../types';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { EmployeeDetailModal } from './EmployeeDetailModal';
import { ReasonModal } from './ReasonModal';
import {
  isAllowedFullNameChar,
  normalizeFullName,
  sanitizeFullNameInput,
  sanitizeFullNamePaste,
  validateEmployeeFullName,
} from '../utils/securityValidator';

type TabType = 'all' | 'pending' | 'approved' | 'denied' | 'suspended';

export const EmployeesView: React.FC = () => {
  const {
    employees,
    addEmployee,
    updateEmployee,
    deleteEmployee,
    approveEmployee,
    denyEmployee,
    suspendEmployee,
    currentUser,
  } = useApp();

  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeUser | null>(null);
  const [employeeToDelete, setEmployeeToDelete] = useState<EmployeeUser | null>(null);
  const [selectedEmployeeForDetail, setSelectedEmployeeForDetail] = useState<EmployeeUser | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isSavingForm, setIsSavingForm] = useState(false);

  // Browser history & back button integration for detail view
  const handleOpenDetail = (emp: EmployeeUser) => {
    setSelectedEmployeeForDetail(emp);
    try {
      window.history.pushState({ modal: 'employee_detail', employeeId: emp.id }, '', window.location.href);
    } catch (e) {
      console.warn('History pushState note:', e);
    }
  };

  const handleCloseDetail = () => {
    setSelectedEmployeeForDetail(null);
    try {
      if (window.history.state && window.history.state.modal === 'employee_detail') {
        window.history.back();
      }
    } catch (e) {
      console.warn('History back note:', e);
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      if (selectedEmployeeForDetail) {
        setSelectedEmployeeForDetail(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [selectedEmployeeForDetail]);

  // Reason modal state
  const [reasonModalState, setReasonModalState] = useState<{
    isOpen: boolean;
    employee: EmployeeUser | null;
    actionType: 'deny' | 'suspend';
  }>({
    isOpen: false,
    employee: null,
    actionType: 'deny',
  });

  // Create/Edit Form State
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    roleTitle: 'Cobrador(a) & Operador(a)',
    phone: '',
    cpf: '',
    address: '',
    city: 'Salinópolis',
    birthDate: '',
    status: 'approved' as 'approved' | 'pending',
  });
  const [formError, setFormError] = useState('');

  const isAdmin = currentUser.role === 'admin';

  const showFeedback = (msg: string) => {
    setFeedbackMessage(msg);
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  const handleOpenCreateModal = () => {
    setEditingEmployee(null);
    setFormData({
      name: '',
      email: '',
      password: '',
      roleTitle: 'Cobrador(a) & Operador(a)',
      phone: '',
      cpf: '',
      address: '',
      city: 'Salinópolis',
      birthDate: '',
      status: 'approved',
    });
    setFormError('');
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (emp: EmployeeUser) => {
    setEditingEmployee(emp);
    setFormData({
      name: emp.name,
      email: emp.email,
      password: '',
      roleTitle: emp.roleTitle || 'Cobrador(a)',
      phone: emp.phone || '',
      cpf: emp.cpf || '',
      address: emp.address || '',
      city: emp.city || 'Salinópolis',
      birthDate: emp.birthDate || '',
      status: (emp.status === 'pending' ? 'pending' : 'approved') as 'approved' | 'pending',
    });
    setFormError('');
    setIsCreateModalOpen(true);
  };

  const handleGenerateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$';
    let generated = '@';
    for (let i = 0; i < 7; i++) {
      generated += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData((prev) => ({ ...prev, password: generated }));
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const nameValidation = validateEmployeeFullName(formData.name);
    if (!nameValidation.isValid) {
      setFormError(nameValidation.error || 'Nome completo inválido.');
      return;
    }

    const cleanName = nameValidation.normalizedName;
    const cleanEmail = formData.email.trim().toLowerCase();
    const rawPassword = formData.password;

    if (!cleanEmail) {
      setFormError('Preencha o e-mail de acesso do funcionário.');
      return;
    }

    if (currentUser.email && cleanEmail === currentUser.email.trim().toLowerCase()) {
      setFormError('Este e-mail pertence ao Administrador conectado no momento.');
      return;
    }

    const duplicate = employees.find(
      (emp) => emp.email.toLowerCase() === cleanEmail && emp.id !== editingEmployee?.id
    );
    if (duplicate) {
      setFormError(`O e-mail "${cleanEmail}" já está cadastrado para o funcionário ${duplicate.name}.`);
      return;
    }

    if (!editingEmployee && rawPassword.length < 6) {
      setFormError('A senha de acesso inicial deve possuir pelo menos 6 caracteres.');
      return;
    }

    setIsSavingForm(true);
    try {
      if (editingEmployee) {
        updateEmployee(editingEmployee.id, {
          name: cleanName,
          email: cleanEmail,
          roleTitle: formData.roleTitle,
          phone: formData.phone.trim() || 'Não informado',
          cpf: formData.cpf.trim() || 'Não informado',
          address: formData.address.trim() || 'Não informado',
          city: formData.city.trim() || 'Salinópolis',
          birthDate: formData.birthDate.trim() || 'Não informado',
        });
        showFeedback(`Funcionário "${cleanName}" atualizado com sucesso!`);
      } else {
        await addEmployee(
          {
            name: cleanName,
            email: cleanEmail,
            role: 'employee',
            roleTitle: formData.roleTitle,
            phone: formData.phone.trim() || 'Não informado',
            cpf: formData.cpf.trim() || 'Não informado',
            address: formData.address.trim() || 'Não informado',
            city: formData.city.trim() || 'Salinópolis',
            birthDate: formData.birthDate.trim() || 'Não informado',
            status: 'approved',
            registrationMethod: 'email_password',
            avatarUrl:
              'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
          },
          rawPassword
        );
        showFeedback(`Login do funcionário "${cleanName}" provisionado no Firebase Auth com status APROVADO!`);
      }
      setIsCreateModalOpen(false);
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao salvar cadastro do funcionário.');
    } finally {
      setIsSavingForm(false);
    }
  };

  const handleSendEmployeeResetEmail = async () => {
    if (!editingEmployee?.email) return;
    setFormError('');
    try {
      await sendPasswordResetEmail(auth, editingEmployee.email);
      showFeedback(`Link de redefinição de senha enviado para ${editingEmployee.email}.`);
    } catch (err: any) {
      setFormError(err?.message || 'Não foi possível enviar o e-mail de redefinição de senha.');
    }
  };

  const handleOpenDeleteModal = (emp: EmployeeUser) => {
    setEmployeeToDelete(emp);
  };

  const handleConfirmDeleteEmployee = () => {
    if (!employeeToDelete) return;
    const targetId = employeeToDelete.id;
    const targetName = employeeToDelete.name;

    deleteEmployee(targetId);
    setEmployeeToDelete(null);
    showFeedback(`Acesso do funcionário "${targetName}" excluído com sucesso.`);
  };

  // Administrative Actions
  const handleApprove = async (id: string) => {
    const emp = employees.find((e) => e.id === id);
    await approveEmployee(id);
    showFeedback(`Acesso de "${emp?.name || 'Funcionário'}" APROVADO com sucesso! Notificação enviada.`);
  };

  const handleOpenDenyModal = (emp: EmployeeUser) => {
    setReasonModalState({
      isOpen: true,
      employee: emp,
      actionType: 'deny',
    });
  };

  const handleOpenSuspendModal = (emp: EmployeeUser) => {
    setReasonModalState({
      isOpen: true,
      employee: emp,
      actionType: 'suspend',
    });
  };

  const handleConfirmReason = async (reason: string) => {
    const emp = reasonModalState.employee;
    if (!emp) return;

    if (reasonModalState.actionType === 'deny') {
      await denyEmployee(emp.id, reason);
      showFeedback(`Solicitação de "${emp.name}" NEGADA. Notificação automática enviada.`);
    } else {
      await suspendEmployee(emp.id, reason);
      showFeedback(`Acesso de "${emp.name}" SUSPENSO imediatamente. Sessões ativas revogadas.`);
    }

    setReasonModalState({ isOpen: false, employee: null, actionType: 'deny' });
  };

  // Counts for each tab
  const pendingCount = employees.filter((e) => e.status === 'pending').length;
  const approvedCount = employees.filter((e) => e.status === 'approved' || e.status === 'active').length;
  const deniedCount = employees.filter((e) => e.status === 'denied').length;
  const suspendedCount = employees.filter((e) => e.status === 'suspended' || e.status === 'inactive').length;

  // Filtered employees
  const filteredEmployees = employees.filter((emp) => {
    const cleanSearch = searchTerm.trim().toLowerCase();
    const matchesSearch =
      cleanSearch === '' ||
      emp.name.toLowerCase().includes(cleanSearch) ||
      emp.email.toLowerCase().includes(cleanSearch) ||
      (emp.cpf && emp.cpf.toLowerCase().includes(cleanSearch)) ||
      (emp.roleTitle && emp.roleTitle.toLowerCase().includes(cleanSearch));

    let matchesTab = true;
    if (activeTab === 'pending') {
      matchesTab = emp.status === 'pending';
    } else if (activeTab === 'approved') {
      matchesTab = emp.status === 'approved' || emp.status === 'active';
    } else if (activeTab === 'denied') {
      matchesTab = emp.status === 'denied';
    } else if (activeTab === 'suspended') {
      matchesTab = emp.status === 'suspended' || emp.status === 'inactive';
    }

    return matchesSearch && matchesTab;
  });

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto p-8 bg-[#111A2E] border border-[#253659] rounded-3xl text-center space-y-4 my-12">
        <div className="w-14 h-14 rounded-2xl bg-[#2C1822] border border-[#5A2B39] text-[#EB8F8F] flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-[#F7F2E8] font-['Outfit']">
          Acesso Restrito ao Administrador
        </h2>
        <p className="text-[#A7B3C9] text-sm max-w-md mx-auto">
          Apenas o usuário Administrador tem permissão para aprovar cadastros, alterar status ou gerenciar os acessos de funcionários.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2.5">
            <UserCheck className="w-7 h-7 text-[#A7B3C9]" /> GERENCIAMENTO DE FUNCIONÁRIOS
          </h2>
          <p className="text-[#A7B3C9] text-sm mt-0.5">
            Gerencie solicitações de cadastro, autorize novos colaboradores e controle os acessos da equipe.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateModal}
          className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-extrabold px-4 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#060A14]/40 transition-all cursor-pointer shrink-0 active:scale-98"
        >
          <UserPlus className="w-4 h-4" />
          <span>Cadastrar Novo Funcionário</span>
        </button>
      </div>

      {/* Feedback Toast Banner */}
      {feedbackMessage && (
        <div className="bg-[#152824] border border-[#2B5347] text-[#BCE6CE] px-4 py-3 rounded-2xl flex items-center gap-3 text-sm font-semibold animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#253659]">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0 border ${
            activeTab === 'all'
              ? 'bg-[#253659] text-[#F7F2E8] border-[#3B5180]'
              : 'bg-transparent border-transparent text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B]'
          }`}
        >
          <span>Todos os funcionários</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full font-extrabold bg-[#0D1527] text-[#C5CEDF] tabular-nums">
            {employees.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0 border ${
            activeTab === 'pending'
              ? 'bg-[#262319] text-[#E5C67A] border-[#4E4527]'
              : 'bg-transparent border-transparent text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Solicitações pendentes</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full font-extrabold bg-[#0D1527] text-[#E5C67A] tabular-nums">
            {pendingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('approved')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0 border ${
            activeTab === 'approved'
              ? 'bg-[#152824] text-[#BCE6CE] border-[#2B5347]'
              : 'bg-transparent border-transparent text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B]'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Funcionários aprovados</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full font-extrabold bg-[#0D1527] text-[#BCE6CE] tabular-nums">
            {approvedCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('denied')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0 border ${
            activeTab === 'denied'
              ? 'bg-[#2C1822] text-[#EB8F8F] border-[#5A2B39]'
              : 'bg-transparent border-transparent text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B]'
          }`}
        >
          <XCircle className="w-3.5 h-3.5" />
          <span>Funcionários negados</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full font-extrabold bg-[#0D1527] text-[#EB8F8F] tabular-nums">
            {deniedCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('suspended')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shrink-0 border ${
            activeTab === 'suspended'
              ? 'bg-[#253659] text-[#F7F2E8] border-[#3B5180]'
              : 'bg-transparent border-transparent text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B]'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-[#E5C67A]" />
          <span>Funcionários suspensos</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full font-extrabold bg-[#0D1527] text-[#C5CEDF] tabular-nums">
            {suspendedCount}
          </span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#111A2E] border border-[#253659] p-3 rounded-2xl flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7C8AA6]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Pesquisar por nome, e-mail ou CPF..."
            className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl pl-10 pr-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
          />
        </div>

        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="text-xs text-[#A7B3C9] hover:text-[#F7F2E8] px-2 cursor-pointer"
          >
            Limpar busca
          </button>
        )}
      </div>

      {/* Employees Grid */}
      {filteredEmployees.length === 0 ? (
        <div className="bg-[#111A2E] border border-[#253659] rounded-3xl p-12 text-center space-y-3">
          <UserX className="w-10 h-10 text-[#7C8AA6] mx-auto" />
          <h3 className="text-base font-bold text-[#F7F2E8] font-['Outfit']">
            Nenhum funcionário encontrado
          </h3>
          <p className="text-xs text-[#A7B3C9] max-w-sm mx-auto">
            {searchTerm
              ? 'Nenhum resultado corresponde aos termos da pesquisa.'
              : 'Não há registros nesta aba no momento.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredEmployees.map((emp) => {
            const isPending = emp.status === 'pending';
            const isApproved = emp.status === 'approved' || emp.status === 'active';
            const isDenied = emp.status === 'denied';
            const isSuspended = emp.status === 'suspended' || emp.status === 'inactive';

            return (
              <div
                key={emp.id}
                className={`bg-[#111A2E] border rounded-3xl p-5 space-y-4 shadow-lg transition-all ${
                  isPending
                    ? 'border-[#4E4527]'
                    : isApproved
                    ? 'border-[#253659] hover:border-[#3B5180]'
                    : isDenied
                    ? 'border-[#5A2B39]/70 opacity-85'
                    : 'border-[#253659] opacity-85'
                }`}
              >
                {/* Employee Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <img
                      src={
                        emp.avatarUrl ||
                        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'
                      }
                      alt={emp.name}
                      className="w-12 h-12 rounded-2xl object-cover border border-[#2C3E66] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-bold text-[#F7F2E8] text-base font-['Outfit'] break-words">
                          {emp.name}
                        </h4>
                        <span
                          className={`shrink-0 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border uppercase tracking-wider ${
                            isPending
                              ? 'bg-[#262319] text-[#E5C67A] border-[#4E4527]'
                              : isApproved
                              ? 'bg-[#152824] text-[#BCE6CE] border-[#2B5347]'
                              : isDenied
                              ? 'bg-[#2C1822] text-[#EB8F8F] border-[#5A2B39]'
                              : 'bg-[#17223B] text-[#C5CEDF] border-[#2C3E66]'
                          }`}
                        >
                          {isPending && 'Pendente'}
                          {isApproved && 'Aprovado'}
                          {isDenied && 'Negado'}
                          {isSuspended && 'Suspenso'}
                        </span>
                      </div>
                      <p className="text-xs text-[#C5CEDF] font-semibold flex items-center gap-1.5 mt-0.5">
                        <Shield className="w-3.5 h-3.5 shrink-0 text-[#A7B3C9]" />
                        <span className="truncate">{emp.roleTitle || 'Colaborador'}</span>
                      </p>
                    </div>
                  </div>

                  {/* Actions Header: Edit & Delete */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(emp)}
                      title="Editar funcionário"
                      className="p-2 text-[#C5CEDF] hover:text-[#F7F2E8] bg-[#17223B] hover:bg-[#1E2C4D] border border-[#253659] rounded-xl transition-all cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenDeleteModal(emp)}
                      title="Excluir cadastro"
                      className="p-2 text-[#EB8F8F] hover:text-[#F7F2E8] bg-[#2C1822] hover:bg-[#9E3535] border border-[#5A2B39] rounded-xl transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Cadastral Information Snippet */}
                <div className="bg-[#0D1527] rounded-2xl p-3.5 border border-[#253659] space-y-2 text-xs">
                  <div className="flex items-center justify-between text-[#C5CEDF]">
                    <span className="text-[#A7B3C9] flex items-center gap-1.5 font-medium">
                      <Mail className="w-3.5 h-3.5 text-[#7C8AA6]" /> E-mail:
                    </span>
                    <strong className="text-[#F7F2E8] font-mono truncate max-w-[200px]">{emp.email}</strong>
                  </div>

                  {emp.phone && emp.phone !== 'Não informado' && (
                    <div className="flex items-center justify-between text-[#C5CEDF] pt-1 border-t border-[#1E2C4D]">
                      <span className="text-[#A7B3C9] flex items-center gap-1.5 font-medium">
                        <Phone className="w-3.5 h-3.5 text-[#7C8AA6]" /> Telefone / WhatsApp:
                      </span>
                      <span className="text-[#F7F2E8]">{emp.phone}</span>
                    </div>
                  )}

                  {emp.cpf && emp.cpf !== 'Não informado' && (
                    <div className="flex items-center justify-between text-[#C5CEDF] pt-1 border-t border-[#1E2C4D]">
                      <span className="text-[#A7B3C9] flex items-center gap-1.5 font-medium">
                        <FileText className="w-3.5 h-3.5 text-[#7C8AA6]" /> CPF:
                      </span>
                      <span className="text-[#F7F2E8] font-mono">{emp.cpf}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[#C5CEDF] pt-1 border-t border-[#1E2C4D]">
                    <span className="text-[#A7B3C9] flex items-center gap-1.5 font-medium">
                      <KeyRound className="w-3.5 h-3.5 text-[#7C8AA6]" /> Autenticação:
                    </span>
                    <span className="text-[11px] font-semibold text-[#BCE6CE]">
                      Firebase Auth ({emp.registrationMethod === 'google' ? 'Google' : 'E-mail/Senha'})
                    </span>
                  </div>

                  {emp.decisionReason && (
                    <div className="pt-1 border-t border-[#1E2C4D] text-[11px]">
                      <span className="text-[#E5C67A] block font-semibold">Motivo da Decisão:</span>
                      <p className="text-[#C5CEDF] italic">{emp.decisionReason}</p>
                    </div>
                  )}
                </div>

                {/* View Full Profile Button */}
                <button
                  type="button"
                  onClick={() => handleOpenDetail(emp)}
                  className="w-full bg-[#17223B] hover:bg-[#1E2C4D] border border-[#253659] hover:border-[#3B5180] text-[#F7F2E8] font-bold py-2 rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#A7B3C9]" />
                  <span>VER CADASTRO COMPLETO</span>
                </button>

                {/* Administrative Decision Buttons */}
                <div className="flex items-center gap-2 pt-1 border-t border-[#1E2C4D]">
                  {(isPending || isDenied || isSuspended) && (
                    <button
                      type="button"
                      onClick={() => handleApprove(emp.id)}
                      className="flex-1 bg-[#152824] hover:bg-[#1E3B34] text-[#BCE6CE] border border-[#2B5347] font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isSuspended || isDenied ? 'Reativar Acesso' : 'Permitir Acesso'}</span>
                    </button>
                  )}

                  {isPending && (
                    <button
                      type="button"
                      onClick={() => handleOpenDenyModal(emp)}
                      className="flex-1 bg-[#2C1822] hover:bg-[#9E3535] text-[#EB8F8F] hover:text-[#F7F2E8] border border-[#5A2B39] font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Negar Acesso</span>
                    </button>
                  )}

                  {isApproved && (
                    <button
                      type="button"
                      onClick={() => handleOpenSuspendModal(emp)}
                      className="flex-1 bg-[#262319] hover:bg-[#3A3422] text-[#E5C67A] border border-[#4E4527] font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Suspender Acesso</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: View Full Cadastral Profile */}
      <EmployeeDetailModal
        isOpen={!!selectedEmployeeForDetail}
        onClose={handleCloseDetail}
        employee={selectedEmployeeForDetail}
        onApprove={(id) => handleApprove(id)}
        onDeny={(id) => {
          const emp = employees.find((e) => e.id === id);
          if (emp) handleOpenDenyModal(emp);
        }}
        onSuspend={(id) => {
          const emp = employees.find((e) => e.id === id);
          if (emp) handleOpenSuspendModal(emp);
        }}
      />

      {/* Modal: Reason for Denial or Suspension */}
      <ReasonModal
        isOpen={reasonModalState.isOpen}
        onClose={() => setReasonModalState({ isOpen: false, employee: null, actionType: 'deny' })}
        onConfirm={handleConfirmReason}
        title={reasonModalState.actionType === 'deny' ? 'Negar Acesso ao Funcionário' : 'Suspender Acesso do Funcionário'}
        subtitle={
          reasonModalState.actionType === 'deny'
            ? 'Informe o motivo pelo qual o cadastro não foi aprovado. A mensagem será enviada na notificação ao funcionário.'
            : 'Informe o motivo da suspensão. As sessões ativas serão invalidadas imediatamente.'
        }
        actionType={reasonModalState.actionType}
        employeeName={reasonModalState.employee?.name || ''}
      />

      {/* Modal: Create or Edit Employee */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#060A14]/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111A2E] border border-[#253659] rounded-3xl p-6 sm:p-7 w-full max-w-lg shadow-2xl space-y-5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-[#253659] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#F7F2E8] font-['Outfit'] flex items-center gap-2">
                  <UserPlus className="w-5 h-5 text-[#A7B3C9]" />
                  {editingEmployee ? 'Editar Funcionário' : 'Novo Cadastro de Funcionário'}
                </h3>
                <p className="text-xs text-[#A7B3C9] mt-0.5">
                  Cadastre as credenciais e dados pessoais do colaborador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-[#A7B3C9] hover:text-[#F7F2E8] rounded-lg hover:bg-[#17223B] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-[#2C1822] border border-[#5A2B39] rounded-xl text-[#EB8F8F] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleFormSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#C5CEDF]">
                  Nome Completo do Funcionário *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onKeyDown={(e) => {
                    if (e.ctrlKey || e.metaKey || e.altKey) return;
                    if (e.key === 'Dead' || e.key === 'Process' || e.key === 'Unidentified') return;
                    if (e.key.length === 1 && !isAllowedFullNameChar(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onChange={(e) => {
                    const isComposing = (e.nativeEvent as InputEvent)?.isComposing ?? false;
                    setFormData({
                      ...formData,
                      name: sanitizeFullNameInput(e.target.value, isComposing),
                    });
                  }}
                  onCompositionEnd={(e) => {
                    const cleanVal = sanitizeFullNameInput(e.currentTarget.value, false);
                    setFormData((prev) => ({ ...prev, name: cleanVal }));
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasted = e.clipboardData?.getData('text') || '';
                    const next = sanitizeFullNamePaste(
                      formData.name,
                      pasted,
                      e.currentTarget.selectionStart,
                      e.currentTarget.selectionEnd
                    );
                    setFormData((prev) => ({ ...prev, name: next }));
                  }}
                  onBlur={() =>
                    setFormData((prev) => ({ ...prev, name: normalizeFullName(prev.name) }))
                  }
                  placeholder="Ex: Mariana Silva"
                  className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#C5CEDF]">
                    E-mail de Acesso *
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="mariana@credicontrol.com"
                    className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
                  />
                </div>

                {editingEmployee ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#C5CEDF]">Redefinição de Senha</label>
                    <button
                      type="button"
                      onClick={handleSendEmployeeResetEmail}
                      className="w-full bg-[#17223B] hover:bg-[#1E2C4D] border border-[#253659] text-[#F7F2E8] font-semibold rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#A7B3C9]" /> Enviar link de redefinição
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#C5CEDF]">Senha Inicial *</label>
                      <button
                        type="button"
                        onClick={handleGenerateRandomPassword}
                        className="text-[11px] text-[#C5CEDF] hover:text-[#F7F2E8] hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <RefreshCw className="w-3 h-3" /> Gerar
                      </button>
                    </div>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs font-mono text-[#F7F2E8] placeholder-[#7C8AA6] outline-none transition-all"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#C5CEDF]">Telefone / WhatsApp</label>
                  <input
                    type="text"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="(91) 98877-0000"
                    className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#C5CEDF]">CPF</label>
                  <input
                    type="text"
                    value={formData.cpf}
                    onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
                    placeholder="000.000.000-00"
                    className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#C5CEDF]">Endereço Completo</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Rua, número, bairro..."
                  className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#C5CEDF]">Cidade</label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="Salinópolis"
                    className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] placeholder-[#7C8AA6] outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#C5CEDF]">Cargo / Função</label>
                  <select
                    value={formData.roleTitle}
                    onChange={(e) => setFormData({ ...formData, roleTitle: e.target.value })}
                    className="w-full bg-[#0D1527] border border-[#253659] focus:border-[#4B669B] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F2E8] outline-none"
                  >
                    <option value="Cobrador(a) & Operador(a)">Cobrador(a) & Operador(a)</option>
                    <option value="Atendente de Cobrança">Atendente de Cobrança</option>
                    <option value="Operador(a) Financeiro">Operador(a) Financeiro</option>
                    <option value="Gerente Operacional">Gerente Operacional</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#253659]">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#A7B3C9] hover:text-[#F7F2E8] hover:bg-[#17223B] transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingForm}
                  className="bg-[#8BCF00] hover:bg-[#9BE00A] text-[#0B1120] font-extrabold px-6 py-2.5 rounded-xl text-xs shadow-lg shadow-[#060A14]/40 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSavingForm
                    ? 'Salvando...'
                    : editingEmployee
                    ? 'Salvar Alterações'
                    : 'Criar Cadastro Aprovado'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Deletion */}
      <ConfirmDeleteModal
        isOpen={!!employeeToDelete}
        onClose={() => setEmployeeToDelete(null)}
        onConfirm={handleConfirmDeleteEmployee}
        title="Excluir Funcionário"
        message={`VOCÊ DESEJA EXCLUIR O ACESSO DO FUNCIONÁRIO ${employeeToDelete?.name?.toUpperCase()} (${employeeToDelete?.roleTitle || 'FUNCIONÁRIO'} - ${employeeToDelete?.email})? SE SIM CLIQUE EM (DELETAR) SE NÃO CLIQUE EM (NÃO )`}
        confirmLabel="DELETAR"
        cancelLabel="NÃO"
      />
    </div>
  );
};
