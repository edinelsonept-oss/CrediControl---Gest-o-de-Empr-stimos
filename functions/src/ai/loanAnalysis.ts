import { callStructuredOpenAI, logAiUsage } from '../services/openai';
import { AuthenticatedActor } from './permissions';
import { buildSystemInstructions, maskCpf } from './context';

export async function handleLoanAnalysis(
  actor: AuthenticatedActor,
  settings: any,
  body: Record<string, any>
) {
  const { loanId, loanContext } = body;
  if (!loanId || !loanContext) {
    throw Object.assign(new Error('Dados do empréstimo são obrigatórios.'), { status: 400 });
  }

  const result = await callStructuredOpenAI({
    model: settings.model,
    temperature: settings.temperature,
    maxOutputTokens: settings.maxOutputTokens,
    instructions: buildSystemInstructions(
      actor.role,
      'Avalie risco de inadimplência e plano de ação para o contrato informado.'
    ),
    input: `Contrato:\n${JSON.stringify(loanContext)}`,
    schemaName: 'loan_analysis',
    schema: {
      type: 'object',
      additionalProperties: false,
      required: [
        'loanId',
        'resumoContrato',
        'riscoInadimplencia',
        'analiseFinanceira',
        'planoAcaoRecomendado',
      ],
      properties: {
        loanId: { type: 'string' },
        resumoContrato: { type: 'string' },
        riscoInadimplencia: { type: 'string', enum: ['baixo', 'medio', 'alto'] },
        analiseFinanceira: { type: 'string' },
        planoAcaoRecomendado: { type: 'array', items: { type: 'string' } },
      },
    },
  });

  await logAiUsage({
    userId: actor.uid,
    userEmail: actor.email,
    userName: actor.name,
    userRole: actor.role,
    module: 'loans',
    model: settings.model,
    inputTokens: result.usage.input,
    outputTokens: result.usage.output,
    totalTokens: result.usage.total,
    success: true,
  });

  return { result: result.data, model: settings.model, usage: result.usage };
}

export async function handleClientAnalysis(
  actor: AuthenticatedActor,
  settings: any,
  body: Record<string, any>
) {
  const { clientId, clientContext } = body;
  if (!clientId || !clientContext) {
    throw Object.assign(new Error('Dados do cliente são obrigatórios.'), { status: 400 });
  }

  const sanitized = settings.maskPiiBeforeAI
    ? { ...clientContext, cpf: maskCpf(clientContext.cpf) }
    : clientContext;

  const result = await callStructuredOpenAI({
    model: settings.model,
    temperature: settings.temperature,
    maxOutputTokens: settings.maxOutputTokens,
    instructions: buildSystemInstructions(
      actor.role,
      'Avalie histórico de pagamentos e perfil de crédito do cliente.'
    ),
    input: `Cliente:\n${JSON.stringify(sanitized)}`,
    schemaName: 'client_analysis',
    schema: {
      type: 'object',
      additionalProperties: false,
      required: [
        'clientId',
        'perfilPagador',
        'nivelConfianca',
        'historicoResumo',
        'recomendacoesCredito',
      ],
      properties: {
        clientId: { type: 'string' },
        perfilPagador: { type: 'string' },
        nivelConfianca: { type: 'string', enum: ['alto', 'medio', 'baixo'] },
        historicoResumo: { type: 'string' },
        recomendacoesCredito: { type: 'array', items: { type: 'string' } },
      },
    },
  });

  await logAiUsage({
    userId: actor.uid,
    userEmail: actor.email,
    userName: actor.name,
    userRole: actor.role,
    module: 'clients',
    model: settings.model,
    inputTokens: result.usage.input,
    outputTokens: result.usage.output,
    totalTokens: result.usage.total,
    success: true,
  });

  return { result: result.data, model: settings.model, usage: result.usage };
}
