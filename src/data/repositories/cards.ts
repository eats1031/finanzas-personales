/** Tarjetas de crédito: crear y editar (la cuenta y sus datos propios, en una sola transacción). */
import { db as defaultDb, type FinanzasDB } from '../db';
import { writeAtomically } from '../database-service';
import type { Account, CardDetails, Id } from '$domain/types';
import { validateCard, type CardInput } from '$domain/cards/cards';
import { ValidationError } from '$domain/validation/errors';
import { todayInBogota } from '$domain/dates/dates';
import { negate } from '$domain/money/money';
import { newId, nowTimestamp } from '$shared/ids';

function detailsOf(accountId: Id, v: CardInput): CardDetails {
  return {
    accountId,
    creditLimit: v.creditLimit,
    statementDay: v.statementDay,
    dueDay: v.dueDay,
    ...(v.last4 ? { last4: v.last4 } : {}),
    ...(v.rateBp !== undefined ? { rateBp: v.rateBp } : {}),
    ...(v.handlingFee ? { handlingFee: v.handlingFee } : {}),
  };
}

export async function createCard(input: CardInput, db: FinanzasDB = defaultDb): Promise<Id> {
  const id = newId();
  await writeAtomically(
    ['accounts', 'cardDetails'],
    {
      action: 'create',
      entity: 'card',
      entityId: id,
      summary: `Tarjeta creada: ${String(input.name).trim()}`,
    },
    async () => {
      const existing = await db.accounts.toArray();
      const result = validateCard(input, { existing, today: todayInBogota() });
      if (!result.ok) throw new ValidationError(result.errors);
      const v = result.value;
      const now = nowTimestamp();
      await db.accounts.add({
        id,
        name: v.name,
        kind: 'credit_card',
        ...(v.institution ? { institution: v.institution } : {}),
        // La deuda inicial se guarda como saldo negativo.
        openingBalance: negate(v.currentDebt),
        openingDate: v.openingDate,
        isLiquid: false,
        status: 'active',
        order: existing.reduce((max, a) => Math.max(max, a.order), -1) + 1,
        createdAt: now,
        updatedAt: now,
      } satisfies Account);
      await db.cardDetails.add(detailsOf(id, v));
    },
    db,
  );
  return id;
}

export async function updateCard(
  id: Id,
  input: CardInput,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    ['accounts', 'cardDetails', 'postings', 'transactions'],
    {
      action: 'update',
      entity: 'card',
      entityId: id,
      summary: `Tarjeta editada: ${String(input.name).trim()}`,
    },
    async () => {
      const current = await db.accounts.get(id);
      if (!current || current.kind !== 'credit_card')
        throw new ValidationError({ form: 'La tarjeta ya no existe.' });
      const existing = await db.accounts.toArray();
      const result = validateCard(input, { existing, editingId: id, today: todayInBogota() });
      if (!result.ok) throw new ValidationError(result.errors);
      const v = result.value;
      const postings = await db.postings.where('accountId').equals(id).toArray();
      if (postings.length) {
        const txs = await db.transactions.bulkGet(postings.map((p) => p.transactionId));
        const earliest = txs.reduce((min, t) => (t && t.date < min ? t.date : min), '9999-12-31');
        if (v.openingDate > earliest) {
          throw new ValidationError({
            openingDate: 'Hay movimientos anteriores a esa fecha en esta tarjeta.',
          });
        }
      }
      const updated: Account = {
        ...current,
        name: v.name,
        openingBalance: negate(v.currentDebt),
        openingDate: v.openingDate,
        updatedAt: nowTimestamp(),
      };
      if (v.institution) updated.institution = v.institution;
      else delete updated.institution;
      await db.accounts.put(updated);
      await db.cardDetails.put(detailsOf(id, v));
    },
    db,
  );
}
