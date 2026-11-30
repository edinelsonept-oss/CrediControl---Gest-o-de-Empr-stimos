"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.maskCpf = maskCpf;
exports.sanitizeCpfInText = sanitizeCpfInText;
exports.buildSystemInstructions = buildSystemInstructions;
function maskCpf(cpf) {
    if (!cpf)
        return 'Não informado';
    const digits = String(cpf).replace(/\D/g, '');
    if (digits.length === 11) {
        return `${digits.slice(0, 3)}.***.***-${digits.slice(9)}`;
    }
    return '***';
}
function sanitizeCpfInText(text) {
    return text.replace(/\b(\d{3})\.?(\d{3})\.?(\d{3})-?(\d{2})\b/g, '$1.***.***-$4');
}
function buildSystemInstructions(role, extra) {
    return [
        'Você é o CrediControl AI, assistente oficial do sistema CrediControl — Gestão de Empréstimos.',
        'Responda sempre em Português do Brasil com linguagem objetiva e ética.',
        'O sistema calcula todos os valores financeiros; interprete os números fornecidos sem inventar cálculos.',
        `Perfil autenticado: ${role === 'admin' ? 'Administrador' : 'Funcionário Operacional'}.`,
        extra || '',
    ]
        .filter(Boolean)
        .join('\n');
}
//# sourceMappingURL=context.js.map