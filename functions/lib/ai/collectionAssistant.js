"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleCollectionMessage = handleCollectionMessage;
const openai_1 = require("../services/openai");
const context_1 = require("./context");
async function handleCollectionMessage(actor, settings, body) {
    const { scenario, tone, loanContext } = body;
    if (!scenario || !loanContext) {
        throw Object.assign(new Error('Cenário e dados do empréstimo são obrigatórios.'), { status: 400 });
    }
    const chosenTone = tone || settings.collectionTone || 'profissional';
    const result = await (0, openai_1.callStructuredOpenAI)({
        model: settings.model,
        temperature: settings.temperature,
        maxOutputTokens: settings.maxOutputTokens,
        instructions: (0, context_1.buildSystemInstructions)(actor.role, 'Redija rascunhos de mensagens respeitosas de cobrança conforme CDC. Nunca envie mensagens automaticamente; apenas gere rascunhos para revisão humana.'),
        input: `Cenário: ${scenario}\nTom: ${chosenTone}\nContrato: ${JSON.stringify(loanContext)}`,
        schemaName: 'collection_draft',
        schema: {
            type: 'object',
            additionalProperties: false,
            required: [
                'scenario',
                'mensagemPrincipal',
                'mensagemAlternativa',
                'orientacaoAbordagem',
                'avisoSeguranca',
            ],
            properties: {
                scenario: {
                    type: 'string',
                    enum: ['lembrete', 'vencimento', 'parcela_atrasada', 'negociacao'],
                },
                mensagemPrincipal: { type: 'string' },
                mensagemAlternativa: { type: 'string' },
                orientacaoAbordagem: { type: 'string' },
                avisoSeguranca: { type: 'string' },
            },
        },
    });
    await (0, openai_1.logAiUsage)({
        userId: actor.uid,
        userEmail: actor.email,
        userName: actor.name,
        userRole: actor.role,
        module: 'collection',
        model: settings.model,
        inputTokens: result.usage.input,
        outputTokens: result.usage.output,
        totalTokens: result.usage.total,
        success: true,
    });
    return { result: result.data, model: settings.model, usage: result.usage };
}
//# sourceMappingURL=collectionAssistant.js.map