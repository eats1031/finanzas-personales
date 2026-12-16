/**
 * Cifrado opcional de la copia de seguridad (Fase 6), con la Web Crypto API del navegador:
 * AES-256-GCM con una clave derivada de la contraseña por PBKDF2-SHA-256 (600 000 iteraciones,
 * sal aleatoria de 16 bytes). Sin librerías ni servidores.
 *
 * La contraseña no se guarda en ningún lado. Si se olvida, la copia no se puede abrir: no hay
 * forma de recuperarla. GCM detecta una contraseña incorrecta o un archivo alterado.
 */
export const ENCRYPTED_FORMAT = 'finanzas-personales.respaldo-cifrado';
export const ENCRYPTED_FORMAT_VERSION = 1;
export const PBKDF2_ITERATIONS = 600_000;
export const MIN_PASSWORD_LENGTH = 8;

export interface EncryptedBackup {
  format: typeof ENCRYPTED_FORMAT;
  formatVersion: number;
  /** Para mostrar antes de pedir la contraseña; no revela datos financieros. */
  exportedAt: string;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  /** Copia en JSON cifrada, en base64. */
  data: string;
}

export class WrongPasswordError extends Error {
  constructor() {
    super('La contraseña no es correcta o el archivo está dañado.');
    this.name = 'WrongPasswordError';
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function passwordProblem(password: string, confirmation?: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH)
    return `Usa al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  if (confirmation !== undefined && password !== confirmation)
    return 'Las contraseñas no coinciden.';
  return null;
}

export async function encryptBackup(
  json: string,
  password: string,
  exportedAt: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<EncryptedBackup> {
  const problem = passwordProblem(password);
  if (problem) throw new Error(problem);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(json),
  );
  return {
    format: ENCRYPTED_FORMAT,
    formatVersion: ENCRYPTED_FORMAT_VERSION,
    exportedAt,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
    data: toBase64(new Uint8Array(cipher)),
  };
}

export function isEncryptedBackup(value: unknown): value is EncryptedBackup {
  const v = value as Partial<EncryptedBackup> | null;
  return (
    !!v &&
    typeof v === 'object' &&
    v.format === ENCRYPTED_FORMAT &&
    typeof v.data === 'string' &&
    typeof v.kdf?.salt === 'string' &&
    typeof v.kdf?.iterations === 'number' &&
    typeof v.cipher?.iv === 'string'
  );
}

/** Devuelve el JSON de la copia. Lanza WrongPasswordError si la contraseña no sirve. */
export async function decryptBackup(envelope: EncryptedBackup, password: string): Promise<string> {
  if (envelope.formatVersion > ENCRYPTED_FORMAT_VERSION) {
    throw new Error('La copia cifrada es de una versión más nueva de la app.');
  }
  const iterations = envelope.kdf.iterations;
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 10_000_000) {
    throw new WrongPasswordError();
  }
  try {
    const key = await deriveKey(password, fromBase64(envelope.kdf.salt), iterations);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(envelope.cipher.iv) },
      key,
      fromBase64(envelope.data),
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new WrongPasswordError();
  }
}
