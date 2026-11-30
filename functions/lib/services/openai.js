"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.openAiApiKey = void 0;
exports.getOpenAIClient = getOpenAIClient;
exports.logAiUsage = logAiUsage;
exports.callStructuredOpenAI = callStructuredOpenAI;
const params_1 = require("firebase-functions/params");
const openai_1 = __importDefault(require("openai"));
const firestore_1 = require("./firestore");
// Secret stored in Google Secret Manager (configured via `firebase functions:secrets:set OPENAI_API_KEY`)
exports.openAiApiKey = (0, params_1.defineSecret)('OPENAI_API_KEY');
function getOpenAIClient() {
    const key = exports.openAiApiKey.value();
    if (!key) {
        throw new Error('OPENAI_API_KEY secret is not configured in Google Secret Manager.');
    }
    return new openai_1.default({ apiKey: key });
}
async function logAiUsage(params) {
    const now = new Date().toISOString();
    const id = `usage_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await firestore_1.adminDb.collection('ai_usage_logs').doc(id).set({
        id,
        ...params,
        createdAt: now,
        dateKey: now.slice(0, 10),
    });
}
async function callStructuredOpenAI(params) {
    const client = getOpenAIClient();
    const response = await client.responses.create({
        model: params.model,
        instructions: params.instructions,
        input: params.input,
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
    const parsed = JSON.parse(response.output_text || '{}');
    return { data: parsed, usage: { input, output, total } };
}
//# sourceMappingURL=openai.js.map