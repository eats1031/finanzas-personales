/** Cuentas y billeteras: crear, editar, archivar, reactivar y eliminar. */
import { db as defaultDb, type FinanzasDB } from '../db';
import { writeAtomically } from '../database-service';
import { currentBalance } from './context';
import type { Account, Id } from '$domain/types';
import { validateAccount, type AccountInput } from '$domain/accounts/accounts';
import { ValidationError } from '$domain/validation/errors';
import { todayInBogota } from '$domain/dates/dates';
import { formatCOP } from '$domain/money/money';
import { newId, nowTimestamp } from '$shared/ids';

export async function createAccount(input: AccountInput, db: FinanzasDB = defaultDb): Promise<Id> {
  const id = newId();
  await writeAtomically(
    ['accounts'],
    {
      action: 'create',
      entity: 'account',
      entityId: id,
      summary: `Cuenta creada: ${input.name.trim()}`,
    },
    async () => {
      const existing = await db.accounts.toArray();
      const result = validateAccount(input, { existing, today: todayInBogota() });
      if (!result.ok) throw new ValidationError(result.errors);
      const now = nowTimestamp();
      const order = existing.reduce((max, a) => Math.max(max, a.order), -1) + 1;
      await db.accounts.add({
        id,
        ...result.value,
        status: 'active',
        order,
        createdAt: now,
        updatedAt: now,
      } satisfies Account);
    },
    db,
  );
  return id;
}

export async function updateAccount(
  id: Id,
  input: AccountInput,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    ['accounts', 'postings', 'transactions'],
    {
      action: 'update',
      entity: 'account',
      entityId: id,
      summary: `Cuenta editada: ${input.name.trim()}`,
    },
    async () => {
      const current = await db.accounts.get(id);
      if (!current) throw new ValidationError({ form: 'La cuenta ya no existe.' });
      const existing = await db.accounts.toArray();
      const result = validateAccount(input, { existing, editingId: id, today: todayInBogota() });
      if (!result.ok) throw new ValidationError(result.errors);
      // No se puede mover la fecha inicial después de movimientos ya registrados.
      const postings = await db.postings.where('accountId').equals(id).toArray();
      if (postings.length) {
        const txs = await db.transactions.bulkGet(postings.map((p) => p.transactionId));
        const earliest = txs.reduce((min, t) => (t && t.date < min ? t.date : min), '9999-12-31');
        if (result.value.openingDate > earliest) {
          throw new ValidationError({
            openingDate: 'Hay movimientos anteriores a esa fecha en esta cuenta.',
          });
        }
      }
      const { institution, ...rest } = result.value;
      const updated: Account = { ...current, ...rest, updatedAt: nowTimestamp() };
      if (institution) updated.institution = institution;
      else delete updated.institution;
      await db.accounts.put(updated);
    },
    db,
  );
}

/** Archivar oculta la cuenta y la saca de los totales; por eso exige saldo en cero. */
export async function archiveAccount(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['accounts', 'transactions', 'postings'],
    { action: 'update', entity: 'account', entityId: id, summary: 'Cuenta archivada' },
    async () => {
      const account = await db.accounts.get(id);
      if (!account) throw new ValidationError({ form: 'La cuenta ya no existe.' });
      const balance = await currentBalance(db, id);
      if (balance !== 0) {
        throw new ValidationError({
          form:
            account.kind === 'credit_card' || account.kind === 'loan'
              ? `Para archivarla, la deuda debe ser $ 0 (hoy es ${formatCOP(-balance)}).`
              : `Para archivarla, el saldo debe ser $ 0 (hoy es ${formatCOP(balance)}). Transfiere el saldo o haz un ajuste.`,
        });
      }
      const future = await db.postings.where('accountId').equals(id).toArray();
      const txs = await db.transactions.bulkGet(future.map((p) => p.transactionId));
      if (txs.some((t) => t && t.date > todayInBogota())) {
        throw new ValidationError({ form: 'La cuenta tiene movimientos con fecha futura.' });
      }
      await db.accounts.update(id, { status: 'archived', updatedAt: nowTimestamp() });
    },
    db,
  );
}

export async function unarchiveAccount(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['accounts'],
    { action: 'update', entity: 'account', entityId: id, summary: 'Cuenta reactivada' },
    async () => {
      const account = await db.accounts.get(id);
      if (!account) throw new ValidationError({ form: 'La cuenta ya no existe.' });
      const clash = (await db.accounts.toArray()).some(
        (a) =>
          a.id !== id &&
          a.status === 'active' &&
          a.name.toLocaleLowerCase('es') === account.name.toLocaleLowerCase('es'),
      );
      if (clash) throw new ValidationError({ form: 'Ya hay una cuenta activa con ese nombre.' });
      await db.accounts.update(id, { status: 'active', updatedAt: nowTimestamp() });
    },
    db,
  );
}

/** Solo se elimina una cuenta sin movimientos; si tiene historial, se archiva. */
export async function deleteAccount(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['accounts', 'postings', 'cardDetails', 'debtDetails'],
    { action: 'delete', entity: 'account', entityId: id, summary: 'Cuenta eliminada' },
    async () => {
      const used = await db.postings.where('accountId').equals(id).count();
      if (used > 0) {
        throw new ValidationError({
          form: 'Tiene movimientos: no se puede eliminar. Puedes archivarla.',
        });
      }
      await db.cardDetails.delete(id);
      await db.debtDetails.delete(id);
      await db.accounts.delete(id);
    },
    db,
  );
}
