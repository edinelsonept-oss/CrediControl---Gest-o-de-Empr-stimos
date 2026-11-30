import { callStructuredOpenAI, logAiUsage } from '../services/openai';
import { AuthenticatedActor } from './permissions';
import { buildSystemInstructions } from './context';

export async function handleDocumentAnalysis(
  actor: AuthenticatedActor,
  settings: any,
  body: Record<string, any>
) {
  const { imageDataUrl, documentHint, clientFirstName } = body;
  if (
    typeof imageDataUrl !== 'string' ||
    !/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(imageDataUrl) ||
    imageDataUrl.length > 10_000_000
  ) {
    throw Object.assign(new Error('Imagem válida (JPEG, PNG ou WEBP até 10MB) é obrigatória.'), {
      status: 400,
    });
  }

  const piiRule = settings.maskPiiBeforeAI
    ? 'LGPD: Mascare dígitos centrais de CPF ou documentos sensíveis ao retornar o resumo estruturado.'
    : 'Extraia os dados principais do documento para conferência.';

  const result = await callStructuredOpenAI({
    model: settings.model,
    temperature: settings.temperature,
    maxOutputTokens: settings.maxOutputTokens,
    instructions: buildSystemInstructions(
      actor.role,
      `Analise a imagem digitalizada de documento (contrato, RG/CNH ou comprovante). ${piiRule}`
    ),
    input: [
      {
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: `Classifique e extraia informações do documento.${
              documentHint ? ` Dica: ${documentHint}.` : ''
            }${clientFirstName ? ` Primeiro nome: ${clientFirstName}.` : ''}`,
          },
          { type: 'input_image', image_url: imageDataUrl, detail: 'high' },
        ],
      },
    ],
    schemaName: 'scanner_analysis',
    schema: {
      type: 'object',
      additionalProperties: false,
      required: [
        'tipoDocumentoIdentificado',
        'confiancaLeitura',
        'resumoDocumento',
        'dadosExtraidos',
        'alertasValidacao',
        'recomendacaoArmazenamento',
      ],
      properties: {
        tipoDocumentoIdentificado: { type: 'string' },
        confiancaLeitura: { type: 'string', enum: ['alta', 'media', 'baixa'] },
        resumoDocumento: { type: 'string' },
        dadosExtraidos: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['campo', 'valor'],
            properties: {
              campo: { type: 'string' },
              valor: { type: 'string' },
            },
          },
        },
        alertasValidacao: { type: 'array', items: { type: 'string' } },
        recomendacaoArmazenamento: { type: 'string' },
      },
    },
  });

  await logAiUsage({
    userId: actor.uid,
    userEmail: actor.email,
    userName: actor.name,
    userRole: actor.role,
    module: 'scanner',
    model: settings.model,
    inputTokens: result.usage.input,
    outputTokens: result.usage.output,
    totalTokens: result.usage.total,
    success: true,
  });

  return { result: result.data, model: settings.model, usage: result.usage };
}
