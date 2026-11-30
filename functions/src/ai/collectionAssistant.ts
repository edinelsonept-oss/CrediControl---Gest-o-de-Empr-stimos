import { callStructuredOpenAI, logAiUsage } from '../services/openai';
import { AuthenticatedActor } from './permissions';
import { buildSystemInstructions } from './context';

export async function handleCollectionMessage(
  actor: AuthenticatedActor,
  settings: any,
  body: Record<string, any>
) {
  const { scenario, tone, loanContext } = body;
  if (!scenario || !loanContext) {
    throw Object.assign(new Error('Cenário e dados do empréstimo são obrigatórios.'), { status: 400 });
  }

  const chosenTone = tone || settings.collectionTone || 'profissional';

  const result = await callStructuredOpenAI({
    model: settings.model,
    temperature: settings.temperature,
    maxOutputTokens: settings.maxOutputTokens,
    instructions: buildSystemInstructions(
      actor.role,
      'Redija rascunhos de mensagens respeitosas de cobrança conforme CDC. Nunca envie mensagens automaticamente; apenas gere rascunhos para revisão humana.'
    ),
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

  await logAiUsage({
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
