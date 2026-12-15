import { afterEach, describe, expect, it } from 'vitest';
import { FinanzasDB, SCHEMA_VERSION, STORE_NAMES } from '$data/db';
import { DEFAULT_CATEGORY_COUNT } from '$data/seed/default-categories';
import { classifyDbError, openDatabase, writeAtomically } from '$data/database-service';
import { loadSummary } from '$stores/dashboard';
import { pesos } from '$domain/money/money';
import type { Account } from '$domain/types';

const opened: FinanzasDB[] = [];
function freshDb(): FinanzasDB {
  const database = new FinanzasDB(`prueba-${crypto.randomUUID()}`);
  opened.push(database);
  return database;
}

afterEach(async () => {
  while (opened.length) {
    const database = opened.pop();
    if (database) await database.delete();
  }
});

const sampleAccount = (id: string): Account => ({
  id,
  name: 'Cuenta de prueba',
  kind: 'savings',
  openingBalance: pesos(100_000),
  openingDate: '2026-12-01',
  isLiquid: true,
  status: 'active',
  order: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

describe('base de datos local (esquema v1)', () => {
  it('se abre y crea los 14 almacenes', async () => {
    const database = freshDb();
    const status = await openDatabase(database);
    expect(status).toEqual({ state: 'ready', schemaVersion: SCHEMA_VERSION });
    expect(STORE_NAMES).toHaveLength(14);
    expect(database.tables.map((t) => t.name).sort()).toEqual([...STORE_NAMES].sort());
  });

  it('registra metadatos y categorías iniciales una sola vez', async () => {
    const database = freshDb();
    await openDatabase(database);
    const meta = await database.meta.toArray();
    expect(meta.map((m) => m.key).sort()).toEqual(
      ['createdAt', 'installId', 'lastBackupAt', 'schemaVersion'].sort(),
    );
    expect((await database.meta.get('schemaVersion'))?.value).toBe(1);
    expect(await database.categories.count()).toBe(DEFAULT_CATEGORY_COUNT);

    // Reabrir no vuelve a sembrar datos.
    database.close();
    await openDatabase(database);
    expect(await database.categories.count()).toBe(DEFAULT_CATEGORY_COUNT);
  });

  it('incluye los conceptos colombianos y una categoría neutral de ajustes', async () => {
    const database = freshDb();
    await openDatabase(database);
    const names = (await database.categories.toArray()).map((c) => c.name);
    for (const n of [
      'Salario',
      'Pago quincenal',
      'Prima de servicios',
      'Cesantías',
      'Auxilio de transporte',
    ]) {
      expect(names).toContain(n);
    }
    const neutral = await database.categories.where('type').equals('neutral').toArray();
    expect(neutral.map((c) => c.systemKey)).toEqual(['system.adjustment']);
  });

  it('las escrituras atómicas guardan todo y dejan auditoría', async () => {
    const database = freshDb();
    await openDatabase(database);
    await writeAtomically(
      ['accounts'],
      { action: 'create', entity: 'account', entityId: 'a1', summary: 'Cuenta creada' },
      async () => {
        await database.accounts.add(sampleAccount('a1'));
      },
      database,
    );
    expect(await database.accounts.count()).toBe(1);
    expect(await database.auditLog.count()).toBe(1);
  });

  it('si un paso falla, no se guarda nada (todo o nada)', async () => {
    const database = freshDb();
    await openDatabase(database);
    await expect(
      writeAtomically(
        ['accounts'],
        { action: 'create', entity: 'account', entityId: 'a2', summary: 'Intento fallido' },
        async () => {
          await database.accounts.add(sampleAccount('a2'));
          throw new Error('Fallo simulado a mitad de la operación');
        },
        database,
      ),
    ).rejects.toThrow('Fallo simulado');
    expect(await database.accounts.count()).toBe(0);
    expect(await database.auditLog.count()).toBe(0);
  });

  it('el resumen del dashboard se calcula desde la base de datos', async () => {
    const database = freshDb();
    await openDatabase(database);
    expect((await loadSummary(database, '2026-12-14')).totalBalance).toBe(0);
    await database.accounts.add(sampleAccount('a3'));
    expect((await loadSummary(database, '2026-12-14')).totalBalance).toBe(pesos(100_000));
  });

  it('traduce errores de apertura a mensajes claros', () => {
    const named = (name: string) => Object.assign(new Error('x'), { name });
    expect(classifyDbError(named('MissingAPIError'))).toBe('unavailable');
    expect(classifyDbError(named('VersionError'))).toBe('version');
    expect(classifyDbError(named('QuotaExceededError'))).toBe('quota');
    expect(classifyDbError(new Error('otra cosa'))).toBe('unknown');
    const wrapped = Object.assign(named('OpenFailedError'), { inner: named('VersionError') });
    expect(classifyDbError(wrapped)).toBe('version');
  });

  it('no abre datos de un esquema más nuevo (app vieja en caché) y lo reporta sin lanzar', async () => {
    const database = freshDb();
    await openDatabase(database);
    await database.meta.put({ key: 'schemaVersion', value: SCHEMA_VERSION + 1 });
    database.close();

    const status = await openDatabase(database);
    expect(status.state).toBe('error');
    if (status.state === 'error') expect(status.kind).toBe('version');
  });
});
