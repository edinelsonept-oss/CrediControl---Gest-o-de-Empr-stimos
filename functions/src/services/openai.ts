import { defineSecret } from 'firebase-functions/params';
import OpenAI from 'openai';
import { adminDb } from './firestore';

// Secret stored in Google Secret Manager (configured via `firebase functions:secrets:set OPENAI_API_KEY`)
export const openAiApiKey = defineSecret('OPENAI_API_KEY');

export function getOpenAIClient(): OpenAI {
  const key = openAiApiKey.value();
  if (!key) {
    throw new Error('OPENAI_API_KEY secret is not configured in Google Secret Manager.');
  }
  return new OpenAI({ apiKey: key });
}

export async function logAiUsage(params: {
  userId: string;
  userEmail: string;
  userName: string;
  userRole: 'admin' | 'employee';
  module: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  success: boolean;
  errorMessage?: string;
}) {
  const now = new Date().toISOString();
  const id = `usage_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  await adminDb.collection('ai_usage_logs').doc(id).set({
    id,
    ...params,
    createdAt: now,
    dateKey: now.slice(0, 10),
  });
}

export async function callStructuredOpenAI<T>(params: {
  model: string;
  temperature: number;
  maxOutputTokens: number;
  instructions: string;
  input: unknown;
  schemaName: string;
  schema: Record<string, unknown>;
}): Promise<{ data: T; usage: { input: number; output: number; total: number } }> {
  const client = getOpenAIClient();
  const response = await client.responses.create({
    model: params.model,
    instructions: params.instructions,
    input: params.input as any,
    temperature: params.temperature,
    max_output_tokens: params.maxOutputTokens,
    text: {
      format: {
        type: 'json_schema',
        name: params.schemaName,
        strict: true,
        schema: params.schema,
      },
    },
  });

  const input = response.usage?.input_tokens ?? 0;
  const output = response.usage?.output_tokens ?? 0;
  const total = response.usage?.total_tokens ?? input + output;
  const parsed = JSON.parse(response.output_text || '{}') as T;

  return { data: parsed, usage: { input, output, total } };
}
