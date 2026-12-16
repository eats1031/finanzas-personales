/**
 * Deudas y préstamos: crear (con desembolso opcional a una cuenta propia) y editar.
 * La deuda es una cuenta de tipo "loan" cuyo saldo negativo es lo que se debe.
 */
import { db as defaultDb, type FinanzasDB } from '../db';
import { writeAtomically } from '../database-service';
import type { Account, DebtDetails, Id } from '$domain/types';
import { validateDebt, type DebtInput } from '$domain/debts/debts';
import { ValidationError } from '$domain/validation/errors';
import { todayInBogota } from '$domain/dates/dates';
import { negate } from '$domain/money/money';
import { newId, nowTimestamp } from '$shared/ids';

function detailsOf(accountId: Id, v: DebtInput): DebtDetails {
  return {
    accountId,
    debtType: v.debtType,
    creditor: v.creditor,
    principal: v.principal,
    installment: v.installment ?? 0,
    frequency: v.frequency,
    ...(v.nextDueDate ? { nextDueDate: v.nextDueDate } : {}),
    ...(v.rateBp !== undefined ? { rateBp: v.rateBp } : {}),
    ...(v.estimatedEnd ? { estimatedEnd: v.estimatedEnd } : {}),
  };
}

export async function createDebt(input: DebtInput, db: FinanzasDB = defaultDb): Promise<Id> {
  const id = newId();
  await writeAtomically(
    ['accounts', 'debtDetails', 'transactions', 'postings'],
    {
      action: 'create',
      entity: 'debt',
      entityId: id,
      summary: `Deuda creada: ${String(input.name).trim()}`,
    },
    async () => {
      const existing = await db.accounts.toArray();
      const result = validateDebt(input, { existing, today: todayInBogota() });
      if (!result.ok) throw new ValidationError(result.errors);
      const v = result.value;
      const now = nowTimestamp();
      const disbursed = !!v.disbursementAccountId;
      await db.accounts.add({
        id,
        name: v.name,
        kind: 'loan',
        institution: v.creditor,
        // Con desembolso, la deuda nace del movimiento; sin él, del saldo pendiente inicial.
        openingBalance: disbursed ? 0 : negate(v.pending),
        openingDate: v.openingDate,
        isLiquid: false,
        status: 'active',
        order: existing.reduce((max, a) => Math.max(max, a.order), -1) + 1,
        createdAt: now,
        updatedAt: now,
      } satisfies Account);
      await db.debtDetails.add(detailsOf(id, v));

      if (disbursed) {
        const target = existing.find((a) => a.id === v.disbursementAccountId)!;
        if (v.openingDate < target.openingDate) {
          throw new ValidationError({
            openingDate: 'La fecha es anterior a la creación de la cuenta donde entró el dinero.',
          });
        }
        const txId = newId();
        await db.transactions.add({
          id: txId,
          date: v.openingDate,
          kind: 'loan_disbursement',
          status: 'executed',
          description: `Desembolso ${v.name}`,
          createdAt: now,
          updatedAt: now,
        });
        await db.postings.bulkAdd([
          { id: newId(), transactionId: txId, accountId: id, amount: negate(v.principal) },
          { id: newId(), transactionId: txId, accountId: target.id, amount: v.principal },
        ]);
      }
    },
    db,
  );
  return id;
}

/** Editar no cambia el desembolso ya registrado; el saldo pendiente inicial solo aplica sin él. */
export async function updateDebt(
  id: Id,
  input: DebtInput,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    ['accounts', 'debtDetails', 'postings', 'transactions'],
    {
      action: 'update',
      entity: 'debt',
      entityId: id,
      summary: `Deuda editada: ${String(input.name).trim()}`,
    },
    async () => {
      const current = await db.accounts.get(id);
      if (!current || current.kind !== 'loan')
        throw new ValidationError({ form: 'La deuda ya no existe.' });
      const existing = await db.accounts.toArray();
      // El desembolso solo se registra al crear la deuda.
      const result = validateDebt(
        { ...input, disbursementAccountId: undefined },
        { existing, editingId: id, today: todayInBogota() },
      );
      if (!result.ok) throw new ValidationError(result.errors);
      const v = result.value;
      const postings = await db.postings.where('accountId').equals(id).toArray();
      const txs = (await db.transactions.bulkGet(postings.map((p) => p.transactionId))).filter(
        (t) => !!t,
      );
      const hasDisbursement = txs.some((t) => t.kind === 'loan_disbursement');
      const earliest = txs.reduce((min, t) => (t.date < min ? t.date : min), '9999-12-31');
      if (v.openingDate > earliest) {
        throw new ValidationError({
          openingDate: 'Hay movimientos anteriores a esa fecha en esta deuda.',
        });
      }
      await db.accounts.put({
        ...current,
        name: v.name,
        institution: v.creditor,
        openingBalance: hasDisbursement ? current.openingBalance : negate(v.pending),
        openingDate: v.openingDate,
        updatedAt: nowTimestamp(),
      });
      await db.debtDetails.put(detailsOf(id, v));
    },
    db,
  );
}
