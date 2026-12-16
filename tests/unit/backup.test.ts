import { describe, expect, it } from 'vitest';
import {
  ENCRYPTED_FORMAT,
  PBKDF2_ITERATIONS,
  decryptBackup,
  encryptBackup,
  isEncryptedBackup,
  passwordProblem,
} from '$backup/crypto';
import { MAX_BACKUP_BYTES, parseBackupText } from '$backup/validate';
import { backupFileName } from '$backup/export';

describe('cifrado de copias', () => {
  it('usa los parámetros previstos: AES-GCM y PBKDF2 con 600 000 iteraciones', async () => {
    expect(PBKDF2_ITERATIONS).toBe(600_000);
    const e = await encryptBackup('{"x":1}', 'contraseña-larga', '2026-12-16T12:00:00.000Z');
    expect(e).toMatchObject({
      format: ENCRYPTED_FORMAT,
      formatVersion: 1,
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000 },
      cipher: { name: 'AES-GCM' },
    });
    expect(atob(e.kdf.salt)).toHaveLength(16);
    expect(atob(e.cipher.iv)).toHaveLength(12);
    expect(isEncryptedBackup(e)).toBe(true);
    expect(await decryptBackup(e, 'contraseña-larga')).toBe('{"x":1}');
  });

  it('cada copia usa sal y vector distintos', async () => {
    const a = await encryptBackup('{}', 'contraseña-larga', 'x', 100_000);
    const b = await encryptBackup('{}', 'contraseña-larga', 'x', 100_000);
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
    expect(a.data).not.toBe(b.data);
  });

  it('valida la contraseña', () => {
    expect(passwordProblem('1234567')).toBe('Usa al menos 8 caracteres.');
    expect(passwordProblem('12345678', '12345679')).toBe('Las contraseñas no coinciden.');
    expect(passwordProblem('12345678', '12345678')).toBeNull();
  });
});

describe('lectura del archivo', () => {
  it('rechaza archivos demasiado grandes', () => {
    expect(parseBackupText('x'.repeat(MAX_BACKUP_BYTES + 1))).toMatchObject({ kind: 'invalid' });
  });
  it('nombre del archivo según si está cifrado', () => {
    expect(backupFileName('2026-12-16')).toBe('finanzas-respaldo-2026-12-16.json');
    expect(backupFileName('2026-12-16', true)).toBe('finanzas-respaldo-2026-12-16.cifrado.json');
  });
});
