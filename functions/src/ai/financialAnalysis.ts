import { callStructuredOpenAI, logAiUsage } from '../services/openai';
import { AuthenticatedActor } from './permissions';
import { buildSystemInstructions } from './context';

export async function handleFinancialAnalysis(
  actor: AuthenticatedActor,
  settings: any,
  body: Record<string, any>
) {
  const { metrics } = body;
  if (!metrics || typeof metrics !== 'object') {
    throw Object.assign(new Error('Indicadores financeiros são obrigatórios.'), { status: 400 });
  }

  const result = await callStructuredOpenAI({
    model: settings.model,
    temperature: settings.temperature,
    maxOutputTokens: settings.maxOutputTokens,
    instructions: buildSystemInstructions(
      actor.role,
      'Analise os indicadores financeiros da carteira já calculados pelo sistema.'
    ),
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

  await logAiUsage({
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
