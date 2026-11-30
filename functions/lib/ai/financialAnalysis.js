"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleFinancialAnalysis = handleFinancialAnalysis;
const openai_1 = require("../services/openai");
const context_1 = require("./context");
async function handleFinancialAnalysis(actor, settings, body) {
    const { metrics } = body;
    if (!metrics || typeof metrics !== 'object') {
        throw Object.assign(new Error('Indicadores financeiros são obrigatórios.'), { status: 400 });
    }
    const result = await (0, openai_1.callStructuredOpenAI)({
        model: settings.model,
        temperature: settings.temperature,
        maxOutputTokens: settings.maxOutputTokens,
        instructions: (0, context_1.buildSystemInstructions)(actor.role, 'Analise os indicadores financeiros da carteira já calculados pelo sistema.'),
        input: `Indicadores determinísticos:\n${JSON.stringify(metrics)}`,
        schemaName: 'financial_analysis',
        schema: {
            type: 'object',
            additionalProperties: false,
            required: [
                'resumoExecutivo',
                'interpretacaoIndicadores',
                'pontosAtencao',
                'recomendacoesPraticas',
                'saudeCarteira',
            ],
            properties: {
                resumoExecutivo: { type: 'string' },
                interpretacaoIndicadores: { type: 'array', items: { type: 'string' } },
                pontosAtencao: { type: 'array', items: { type: 'string' } },
                recomendacoesPraticas: { type: 'array', items: { type: 'string' } },
                saudeCarteira: { type: 'string', enum: ['saudavel', 'atencao', 'critica'] },
            },
        },
    });
    await (0, openai_1.logAiUsage)({
        userId: actor.uid,
        userEmail: actor.email,
        userName: actor.name,
        userRole: actor.role,
        module: 'financial',
        model: settings.model,
        inputTokens: result.usage.input,
        outputTokens: result.usage.output,
        totalTokens: result.usage.total,
        success: true,
    });
    return { result: result.data, model: settings.model, usage: result.usage };
}
//# sourceMappingURL=financialAnalysis.js.map