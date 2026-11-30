"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleAssistantChat = handleAssistantChat;
const firestore_1 = require("../services/firestore");
const openai_1 = require("../services/openai");
const context_1 = require("./context");
async function handleAssistantChat(actor, settings, body) {
    const { message, conversationId, portfolioSnapshot, history } = body;
    if (typeof message !== 'string' || !message.trim()) {
        throw Object.assign(new Error('Mensagem é obrigatória.'), { status: 400 });
    }
    const cleanMessage = settings.maskPiiBeforeAI ? (0, context_1.sanitizeCpfInText)(message.trim()) : message.trim();
    const safeSnapshot = actor.role === 'admin'
        ? portfolioSnapshot
        : portfolioSnapshot
            ? {
                referenceDate: portfolioSnapshot.referenceDate,
                emprestimosAtivos: portfolioSnapshot.emprestimosAtivos,
                emprestimosEmAtraso: portfolioSnapshot.emprestimosEmAtraso,
                emprestimosVencendoHoje: portfolioSnapshot.emprestimosVencendoHoje,
                totalClientes: portfolioSnapshot.totalClientes,
            }
            : null;
    const instructions = (0, context_1.buildSystemInstructions)(actor.role, safeSnapshot ? `Indicadores atuais do sistema: ${JSON.stringify(safeSnapshot)}` : '');
    const pastMessages = Array.isArray(history)
        ? history
            .slice(-8)
            .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m?.content === 'string')
            .map((m) => ({
            role: m.role,
            content: settings.maskPiiBeforeAI ? (0, context_1.sanitizeCpfInText)(m.content) : m.content,
        }))
        : [];
    const client = (0, openai_1.getOpenAIClient)();
    const response = await client.responses.create({
        model: settings.model,
        instructions,
        input: [...pastMessages, { role: 'user', content: cleanMessage }],
        temperature: settings.temperature,
        max_output_tokens: settings.maxOutputTokens,
    });
    const replyText = response.output_text?.trim() || 'Não foi possível gerar resposta.';
    const inputTokens = response.usage?.input_tokens ?? 0;
    const outputTokens = response.usage?.output_tokens ?? 0;
    const totalTokens = response.usage?.total_tokens ?? inputTokens + outputTokens;
    await (0, openai_1.logAiUsage)({
        userId: actor.uid,
        userEmail: actor.email,
        userName: actor.name,
        userRole: actor.role,
        module: 'assistant',
        model: settings.model,
        inputTokens,
        outputTokens,
        totalTokens,
        success: true,
    });
    const requestedConvId = typeof conversationId === 'string' && conversationId.trim() ? conversationId.trim() : '';
    if (requestedConvId && !/^[a-zA-Z0-9_-]{1,128}$/.test(requestedConvId)) {
        throw Object.assign(new Error('Identificador de conversa inválido.'), { status: 400 });
    }
    const convId = requestedConvId || `conv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const convRef = firestore_1.adminDb.collection('ai_conversations').doc(convId);
    const existingSnap = await convRef.get();
    const nowIso = new Date().toISOString();
    const existingData = existingSnap.exists ? existingSnap.data() : null;
    if (existingData && existingData.userId && existingData.userId !== actor.uid && actor.role !== 'admin') {
        throw Object.assign(new Error('Sem permissão para alterar esta conversa.'), { status: 403 });
    }
    const existingMessages = existingData && existingData.userId === actor.uid && Array.isArray(existingData.messages)
        ? existingData.messages
        : [];
    const updatedMessages = [
        ...existingMessages,
        { id: `msg_u_${Date.now()}`, role: 'user', content: cleanMessage, timestamp: nowIso, module: 'assistant' },
        {
            id: `msg_a_${Date.now() + 1}`,
            role: 'assistant',
            content: replyText,
            timestamp: new Date().toISOString(),
            module: 'assistant',
            tokensUsed: totalTokens,
        },
    ].slice(-40);
    const conversationPayload = {
        id: convId,
        userId: actor.uid,
        userEmail: actor.email,
        userName: actor.name,
        userRole: actor.role,
        title: existingData?.title || cleanMessage.slice(0, 60),
        module: 'assistant',
        messages: updatedMessages,
        createdAt: existingData?.createdAt || nowIso,
        updatedAt: new Date().toISOString(),
    };
    await convRef.set(conversationPayload);
    return { reply: replyText, conversation: conversationPayload, usage: { inputTokens, outputTokens, totalTokens } };
}
//# sourceMappingURL=assistant.js.map