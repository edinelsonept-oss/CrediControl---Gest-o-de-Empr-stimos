import React, { useEffect, useState, useRef } from 'react';
import {
  Send,
  Bot,
  User,
  Plus,
  Trash2,
  MessageSquare,
  Sparkles,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import { AIConversation, AIConversationMessage, SystemFinancialMetricsSnapshot } from '../../types/ai';

interface AssistantChatProps {
  metrics: SystemFinancialMetricsSnapshot;
  onUsageUpdated: () => void;
}

const QUICK_PROMPTS_ADMIN = [
  'Resuma a saúde atual da minha carteira de empréstimos.',
  'Quais pontos de atenção tenho com inadimplência hoje?',
  'Como melhorar o índice de recuperação dos contratos em atraso?',
  'Explique a diferença entre receita recebida e lucro líquido no mês.',
];

const QUICK_PROMPTS_EMPLOYEE = [
  'Quais boas práticas devo seguir ao abordar clientes com vencimento hoje?',
  'Como organizar o roteiro diário de cobrança externa?',
  'Quais documentos são essenciais ao cadastrar um novo cliente?',
];

export const AssistantChat: React.FC<AssistantChatProps> = ({ metrics, onUsageUpdated }) => {
  const { currentUser } = useApp();
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<AIConversationMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async () => {
    setIsLoadingHistory(true);
    try {
      const list = await aiService.listConversations();
      setConversations(list);
    } catch (err: any) {
      // Quiet if unauthenticated; handled by parent banner
      if (err?.status !== 401) {
        setErrorMsg(err?.message || 'Erro ao carregar histórico de conversas.');
      }
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (aiService.hasFirebaseUser()) {
      loadConversations();
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const handleSelectConversation = (conv: AIConversation) => {
    setActiveConversationId(conv.id);
    setMessages(conv.messages || []);
    setErrorMsg(null);
  };

  const handleNewConversation = () => {
    setActiveConversationId(undefined);
    setMessages([]);
    setErrorMsg(null);
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await aiService.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        handleNewConversation();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Não foi possível excluir a conversa.');
    }
  };

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? inputText).trim();
    if (!text || isSending) return;

    setErrorMsg(null);
    if (!promptOverride) setInputText('');

    const optimisticUserMsg: AIConversationMessage = {
      id: `local_u_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
      module: 'assistant',
    };

    const historyForApi = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setIsSending(true);

    try {
      const res = await aiService.sendChatMessage({
        message: text,
        conversationId: activeConversationId,
        portfolioSnapshot: metrics,
        history: historyForApi,
      });

      setActiveConversationId(res.conversation.id);
      setMessages(res.conversation.messages);
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== res.conversation.id);
        return [res.conversation, ...filtered];
      });
      onUsageUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao obter resposta do CrediControl AI.');
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
    } finally {
      setIsSending(false);
    }
  };

  const prompts = currentUser.role === 'admin' ? QUICK_PROMPTS_ADMIN : QUICK_PROMPTS_EMPLOYEE;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Sidebar de Histórico */}
      <div className="lg:col-span-4 xl:col-span-3 bg-[#171717] border border-neutral-800 rounded-2xl p-4 flex flex-col max-h-[640px]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-white font-['Outfit'] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#8BCF00]" />
            Histórico Salvo
          </h3>
          <button
            type="button"
            onClick={handleNewConversation}
            className="px-2.5 py-1.5 rounded-lg bg-[#8BCF00] hover:bg-[#9DE000] text-black text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
          >
            <Plus className="w-3.5 h-3.5" /> Nova
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {isLoadingHistory ? (
            <div className="text-xs text-neutral-400 flex items-center gap-2 py-4 justify-center">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#8BCF00]" />
              Carregando histórico...
            </div>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-neutral-500 text-center py-6">
              Nenhuma conversa salva ainda. Inicie uma pergunta ao lado.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                onClick={() => handleSelectConversation(conv)}
                className={`group p-2.5 rounded-xl border text-left cursor-pointer transition-all flex items-start justify-between gap-2 ${
                  activeConversationId === conv.id
                    ? 'bg-[#8BCF00]/15 border-[#8BCF00]/40 text-white'
                    : 'bg-neutral-900/70 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold truncate">{conv.title || 'Conversa'}</p>
                  <p className="text-[10px] text-neutral-500 mt-0.5">
                    {conv.messages?.length || 0} msgs ·{' '}
                    {new Date(conv.updatedAt).toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteConversation(conv.id, e)}
                  className="p-1 text-neutral-500 hover:text-[#FF3B30] opacity-75 group-hover:opacity-100 cursor-pointer"
                  title="Excluir conversa"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Área de Chat */}
      <div className="lg:col-span-8 xl:col-span-9 bg-[#171717] border border-neutral-800 rounded-2xl flex flex-col h-[640px]">
        <div className="px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#8BCF00]/15 text-[#8BCF00] flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white font-['Outfit']">
                Assistente CrediControl AI
              </h3>
              <p className="text-[11px] text-neutral-400">
                Contexto determinístico sincronizado · Respostas persistidas no Firestore
              </p>
            </div>
          </div>
          <span className="text-[11px] px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-800 text-neutral-300">
            Perfil: {currentUser.role === 'admin' ? 'Administrador' : 'Funcionário'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 && (
            <div className="py-8 max-w-2xl mx-auto text-center space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-[#8BCF00]/15 text-[#8BCF00] flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white font-['Outfit']">
                  Como posso ajudar na gestão hoje?
                </h4>
                <p className="text-xs text-neutral-400 mt-1">
                  Pergunte sobre indicadores da carteira, estratégia de cobrança ou análise de risco.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {prompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => handleSend(prompt)}
                    className="p-3 rounded-xl bg-neutral-900/90 hover:bg-neutral-800 border border-neutral-800 hover:border-[#8BCF00]/40 text-xs text-neutral-200 transition-all cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-xl bg-[#8BCF00]/15 text-[#8BCF00] flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#8BCF00] text-black font-medium'
                    : 'bg-neutral-900 border border-neutral-800 text-neutral-100'
                }`}
              >
                {msg.content}
                {msg.tokensUsed ? (
                  <p className="text-[10px] text-neutral-500 mt-2">
                    Consumo: {msg.tokensUsed} tokens
                  </p>
                ) : null}
              </div>

              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-neutral-800 text-neutral-200 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          ))}

          {isSending && (
            <div className="flex gap-3 justify-start">
              <div className="w-8 h-8 rounded-xl bg-[#8BCF00]/15 text-[#8BCF00] flex items-center justify-center shrink-0">
                <RefreshCw className="w-4 h-4 animate-spin" />
              </div>
              <div className="rounded-2xl px-4 py-3 bg-neutral-900 border border-neutral-800 text-xs text-neutral-400">
                Analisando dados do sistema com OpenAI...
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#FF3B30]/10 border border-[#FF3B30]/30 text-xs text-[#FF3B30] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-4 border-t border-neutral-800 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Digite sua pergunta financeira ou operacional..."
            disabled={isSending}
            className="flex-1 bg-neutral-950 border border-neutral-800 focus:border-[#8BCF00] rounded-xl px-4 py-2.5 text-xs text-white outline-none"
          />
          <button
            type="submit"
            disabled={isSending || !inputText.trim()}
            className="bg-[#8BCF00] hover:bg-[#9DE000] disabled:opacity-50 text-black font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer transition-all"
          >
            <Send className="w-4 h-4" /> Enviar
          </button>
        </form>
      </div>
    </div>
  );
};
