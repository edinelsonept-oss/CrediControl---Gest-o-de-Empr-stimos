"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleSmartReport = handleSmartReport;
const openai_1 = require("../services/openai");
const context_1 = require("./context");
async function handleSmartReport(actor, settings, body) {
    const { reportType, periodLabel, metrics, highlights } = body;
    if (!metrics) {
        throw Object.assign(new Error('Dados do relatório são obrigatórios.'), { status: 400 });
    }
    const result = await (0, openai_1.callStructuredOpenAI)({
        model: settings.model,
        temperature: settings.temperature,
        maxOutputTokens: settings.maxOutputTokens,
        instructions: (0, context_1.buildSystemInstructions)(actor.role, 'Gere relatório gerencial estruturado utilizando exclusivamente os indicadores fornecidos.'),
        input: `Tipo: ${reportType || 'Executivo'}\nPeríodo: ${periodLabel || 'Atual'}\nIndicadores: ${JSON.stringify(metrics)}\nDestaques: ${JSON.stringify(highlights || {})}`,
        schemaName: 'smart_report',
        schema: {
            type: 'object',
            additionalProperties: false,
            required: ['titulo', 'periodoReferencia', 'resumoExecutivo', 'secoes', 'conclusaoGerencial'],
            properties: {
                titulo: { type: 'string' },
                periodoReferencia: { type: 'string' },
                resumoExecutivo: { type: 'string' },
                secoes: {
                    type: 'array',
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        required: ['titulo', 'conteudo', 'destaques'],
                        properties: {
                            titulo: { type: 'string' },
                            conteudo: { type: 'string' },
                            destaques: { type: 'array', items: { type: 'string' } },
                        },
                    },
                },
                conclusaoGerencial: { type: 'string' },
            },
        },
    });
    await (0, openai_1.logAiUsage)({
        userId: actor.uid,
        userEmail: actor.email,
        userName: actor.name,
        userRole: actor.role,
        module: 'reports',
        model: settings.model,
        inputTokens: result.usage.input,
        outputTokens: result.usage.output,
        totalTokens: result.usage.total,
        success: true,
    });
    return { result: result.data, model: settings.model, usage: result.usage };
}
//# sourceMappingURL=reportGenerator.js.map