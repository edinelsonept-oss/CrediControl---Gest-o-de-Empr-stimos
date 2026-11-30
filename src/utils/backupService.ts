/**
 * Database Backup and Disaster Recovery Service
 * Provides secure JSON export with integrity checksum,
 * and validated restoration for CrediControl database.
 */

import { Client, Loan, EmployeeUser, SystemSettings, DatabaseBackup, AuditLog, UserProfile } from '../types';
import { logAuditEvent } from './auditLogger';
import { sanitizeEmployeeRecord } from './securityValidator';

/**
 * Computes a cryptographic SHA-256 hex digest of payload data for tampering detection.
 */
async function computeSha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error('Web Crypto API (SHA-256) indisponível neste ambiente.');
  }
  const digest = await cryptoObj.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function buildCanonicalBackupPayload(
  schemaVersion: number,
  clients: Client[],
  loans: Loan[],
  employees: EmployeeUser[],
  settings: SystemSettings
): string {
  return JSON.stringify({
    schemaVersion,
    clients,
    loans,
    employees,
    settings,
  });
}

/**
 * Generates and downloads a complete, SHA-256 checksummed database backup snapshot.
 */
export async function generateDatabaseBackup(
  clients: Client[],
  loans: Loan[],
  employees: EmployeeUser[],
  settings: SystemSettings,
  user: UserProfile,
  auditLogs: AuditLog[] = []
): Promise<DatabaseBackup> {
  // Never export passwords or legacy credential fields
  const sanitizedEmployees = employees.map((emp) => sanitizeEmployeeRecord(emp));
  const schemaVersion = 2;

  const canonicalPayload = buildCanonicalBackupPayload(
    schemaVersion,
    clients,
    loans,
    sanitizedEmployees,
    settings
  );
  const hexDigest = await computeSha256Hex(canonicalPayload);
  const checksum = `sha256:${hexDigest}`;
  const now = new Date().toISOString();

  const backup: DatabaseBackup = {
    metadata: {
      app: 'CrediControl Gestão Financeira',
      version: '2.0.0',
      schemaVersion,
      exportedAt: now,
      exportedBy: `${user.name} (${user.email})`,
      totalClients: clients.length,
      totalLoans: loans.length,
      totalEmployees: sanitizedEmployees.length,
      checksum,
    },
    clients,
    loans,
    employees: sanitizedEmployees,
    settings,
    auditLogs: auditLogs.slice(0, 100),
  };

  // Log audit event
  await logAuditEvent(user, 'DATABASE_BACKUP', 'backup', `backup_${Date.now()}`, {
    totalClients: clients.length,
    totalLoans: loans.length,
    checksum,
  });

  // Trigger browser download
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const dateStr = now.slice(0, 10);
  link.download = `credicontrol_backup_seguro_${dateStr}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return backup;
}

/**
 * Validates a backup file asynchronously, verifying schema and SHA-256 integrity checksum.
 */
export async function validateBackupFile(content: string): Promise<{
  valid: boolean;
  error?: string;
  data?: DatabaseBackup;
}> {
  try {
    const parsed = JSON.parse(content);
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'Arquivo de backup em formato inválido.' };
    }

    if (
      !parsed.metadata ||
      typeof parsed.metadata.checksum !== 'string' ||
      !Array.isArray(parsed.clients) ||
      !Array.isArray(parsed.loans) ||
      !parsed.settings ||
      typeof parsed.settings !== 'object'
    ) {
      return {
        valid: false,
        error: 'Estrutura corrompida: metadados, checksum, clientes, empréstimos ou configurações ausentes.',
      };
    }

    const sanitizedEmployees = Array.isArray(parsed.employees)
      ? parsed.employees.map((emp: EmployeeUser) => sanitizeEmployeeRecord(emp))
      : [];

    const expectedChecksum = String(parsed.metadata.checksum);
    if (!expectedChecksum.startsWith('sha256:')) {
      return {
        valid: false,
        error: 'Assinatura de integridade ausente ou incompatível (esperado formato sha256:...).',
      };
    }

    const schemaVersion = Number(parsed.metadata.schemaVersion) || 2;
    const canonicalPayload = buildCanonicalBackupPayload(
      schemaVersion,
      parsed.clients,
      parsed.loans,
      sanitizedEmployees,
      parsed.settings
    );
    const computedDigest = await computeSha256Hex(canonicalPayload);
    const computedChecksum = `sha256:${computedDigest}`;

    if (computedChecksum !== expectedChecksum) {
      return {
        valid: false,
        error: 'Falha de integridade SHA-256: o arquivo de backup foi modificado ou está corrompido.',
      };
    }

    // Validate basic structure of client and loan entries
    for (const c of parsed.clients) {
      if (!c || typeof c.id !== 'string' || typeof c.fullName !== 'string' || typeof c.cpf !== 'string') {
        return { valid: false, error: 'Registro de cliente inválido no arquivo de backup.' };
      }
    }
    for (const l of parsed.loans) {
      if (
        !l ||
        typeof l.id !== 'string' ||
        typeof l.clientId !== 'string' ||
        typeof l.principalAmount !== 'number' ||
        l.principalAmount <= 0
      ) {
        return { valid: false, error: 'Registro de empréstimo inválido no arquivo de backup.' };
      }
    }

    return {
      valid: true,
      data: {
        ...(parsed as DatabaseBackup),
        employees: sanitizedEmployees,
      },
    };
  } catch (err: any) {
    return { valid: false, error: `Erro ao interpretar arquivo JSON: ${err.message}` };
  }
}
