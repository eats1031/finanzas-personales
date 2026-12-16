/**
 * Movimientos programados y suscripciones (Fase 4).
 *
 * Una ocurrencia se convierte en movimiento solo al confirmarla (o automáticamente al llegar su
 * fecha, si se eligió). Confirmar u omitir verifica, dentro de la misma transacción, que esa
 * fecha siga pendiente (`nextDate`) y la avanza: así una ocurrencia nunca se registra dos veces,
 * ni con dos pestañas abiertas ni al reintentar.
 */
import { db as defaultDb, type FinanzasDB } from '../db';
import { writeAtomically } from '../database-service';
import { loadMovementContext } from './context';
import { insertMovement, MOVEMENT_STORES } from './movements';
import type { Id, Recurrence, Subscription } from '$domain/types';
import {
  isRecurringKind,
  nextOccurrence,
  templateMovement,
  validateRecurrence,
  type RecurrenceInput,
} from '$domain/recurrences/recurrences';
import { subscriptionKind } from '$domain/subscriptions/subscriptions';
import type { MovementInput } from '$domain/operations/movements';
import { ValidationError } from '$domain/validation/errors';
import { formatCOP, isCents, type Cents } from '$domain/money/money';
import { addDays, todayInBogota, type ISODate } from '$domain/dates/dates';
import { newId, nowTimestamp } from '$shared/ids';

const REC_STORES = ['recurrences', 'subscriptions', 'accounts', 'categories'] as const;
const CONFIRM_STORES = [...MOVEMENT_STORES, 'recurrences'] as const;
const MAX_CATCH_UP = 400;

function toTemplate(v: RecurrenceInput): Recurrence['template'] {
  return {
    kind: v.kind,
    description: v.description,
    amount: v.amount,
    accountId: v.accountId,
    ...(v.toAccountId ? { toAccountId: v.toAccountId } : {}),
    ...(v.categoryId ? { categoryId: v.categoryId } : {}),
    ...(v.paymentMethod ? { paymentMethod: v.paymentMethod } : {}),
  };
}

/** Primera ocurrencia de la serie en o después de `from`. */
function firstOnOrAfter(rec: Recurrence, from: ISODate): ISODate {
  let date = rec.startDate;
  for (let i = 0; date < from && i < 5000; i++) date = nextOccurrence(rec, date);
  return date;
}

async function validated(db: FinanzasDB, input: RecurrenceInput): Promise<RecurrenceInput> {
  const ctx = await loadMovementContext(db);
  const result = validateRecurrence(input, ctx);
  if (!result.ok) throw new ValidationError(result.errors);
  return result.value;
}

function build(id: Id, v: RecurrenceInput, nextDate: ISODate, createdAt?: string): Recurrence {
  return {
    id,
    template: toTemplate(v),
    frequency: v.frequency,
    ...(v.intervalDays ? { intervalDays: v.intervalDays } : {}),
    startDate: v.startDate,
    ...(v.endDate ? { endDate: v.endDate } : {}),
    nextDate,
    autoConfirm: v.autoConfirm,
    createdAt: createdAt ?? nowTimestamp(),
  };
}

function label(input: RecurrenceInput): string {
  const amount = isCents(input.amount) ? formatCOP(input.amount) : 'valor inválido';
  return `${String(input.description || 'Programado').trim()} ${amount}`;
}

export async function createRecurrence(
  input: RecurrenceInput,
  db: FinanzasDB = defaultDb,
): Promise<Id> {
  const id = newId();
  await writeAtomically(
    [...REC_STORES],
    {
      action: 'create',
      entity: 'recurrence',
      entityId: id,
      summary: `Programado: ${label(input)}`,
    },
    async () => {
      const v = await validated(db, input);
      await db.recurrences.add(build(id, v, v.startDate));
    },
    db,
  );
  return id;
}

/**
 * Editar cambia solo lo que viene: los movimientos ya confirmados no se tocan. Las fechas
 * pendientes se recalculan con la nueva frecuencia desde la próxima pendiente.
 */
export async function updateRecurrence(
  id: Id,
  input: RecurrenceInput,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    [...REC_STORES],
    {
      action: 'update',
      entity: 'recurrence',
      entityId: id,
      summary: `Programado: ${label(input)}`,
    },
    async () => {
      const current = await db.recurrences.get(id);
      if (!current) throw new ValidationError({ form: 'El programado ya no existe.' });
      const v = await validated(db, input);
      const draft = build(id, v, v.startDate, current.createdAt);
      draft.nextDate =
        v.startDate >= current.nextDate ? v.startDate : firstOnOrAfter(draft, current.nextDate);
      if (current.paused) draft.paused = true;
      await db.recurrences.put(draft);
    },
    db,
  );
}

/**
 * Pausar detiene las ocurrencias. Al reanudar, las fechas que pasaron durante la pausa se
 * saltan: la próxima es la primera desde hoy.
 */
export async function setRecurrencePaused(
  id: Id,
  paused: boolean,
  db: FinanzasDB = defaultDb,
  today: ISODate = todayInBogota(),
): Promise<void> {
  await writeAtomically(
    ['recurrences'],
    {
      action: 'update',
      entity: 'recurrence',
      entityId: id,
      summary: paused ? 'Programado en pausa' : 'Programado reanudado',
    },
    async () => {
      const current = await db.recurrences.get(id);
      if (!current) throw new ValidationError({ form: 'El programado ya no existe.' });
      if (paused) {
        await db.recurrences.put({ ...current, paused: true });
      } else {
        const { paused: _paused, ...rest } = current;
        void _paused;
        const nextDate =
          current.nextDate >= today ? current.nextDate : firstOnOrAfter(current, today);
        await db.recurrences.put({ ...rest, nextDate });
      }
    },
    db,
  );
}

/** Elimina el programado (y su suscripción). Los movimientos ya registrados se conservan. */
export async function deleteRecurrence(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['recurrences', 'subscriptions', 'transactions'],
    { action: 'delete', entity: 'recurrence', entityId: id, summary: 'Programado eliminado' },
    () => removeRecurrence(db, id),
    db,
  );
}

async function removeRecurrence(db: FinanzasDB, id: Id): Promise<void> {
  if (!(await db.recurrences.get(id)))
    throw new ValidationError({ form: 'El programado ya no existe.' });
  await db.subscriptions.where('recurrenceId').equals(id).delete();
  const linked = await db.transactions.where('recurrenceId').equals(id).toArray();
  for (const tx of linked) {
    const { recurrenceId: _r, occurrenceDate: _o, ...rest } = tx;
    void _r;
    void _o;
    await db.transactions.put({ ...rest, updatedAt: nowTimestamp() });
  }
  await db.recurrences.delete(id);
}

export interface RepeatOptions {
  frequency: RecurrenceInput['frequency'];
  intervalDays?: number;
  endDate?: ISODate;
  autoConfirm: boolean;
}

/**
 * Registra un movimiento y lo deja programado para repetirse, en una sola transacción: el
 * movimiento es la primera ocurrencia y la próxima queda pendiente.
 */
export async function createMovementWithRepeat(
  input: MovementInput,
  repeat: RepeatOptions,
  db: FinanzasDB = defaultDb,
): Promise<Id> {
  const txId = newId();
  const recId = newId();
  await writeAtomically(
    [...CONFIRM_STORES, 'subscriptions'],
    {
      action: 'create',
      entity: 'recurrence',
      entityId: recId,
      summary: `Movimiento repetido: ${String(input.description || input.kind).trim()}`,
    },
    async () => {
      if (!isRecurringKind(input.kind)) {
        throw new ValidationError({ form: 'Este tipo de movimiento no se puede repetir.' });
      }
      const v = await insertMovement(db, txId, input, {
        recurrenceId: recId,
        occurrenceDate: input.date,
      });
      const rec = await validated(db, {
        kind: input.kind,
        description: v.description,
        amount: v.amount,
        accountId: v.accountId,
        ...(v.toAccountId ? { toAccountId: v.toAccountId } : {}),
        ...(v.categoryId ? { categoryId: v.categoryId } : {}),
        ...(v.paymentMethod ? { paymentMethod: v.paymentMethod } : {}),
        frequency: repeat.frequency,
        ...(repeat.frequency === 'custom' ? { intervalDays: repeat.intervalDays! } : {}),
        startDate: v.date,
        ...(repeat.endDate ? { endDate: repeat.endDate } : {}),
        autoConfirm: repeat.autoConfirm,
      });
      const draft = build(recId, rec, v.date);
      draft.nextDate = nextOccurrence(draft, v.date);
      await db.recurrences.add(draft);
    },
    db,
  );
  return txId;
}

export interface ConfirmOptions {
  /** Valor real si cambió (por ejemplo, un servicio que llegó más alto). */
  amount?: Cents;
  /** Fecha real del movimiento; por defecto la de la ocurrencia (o hoy, si es futura). */
  date?: ISODate;
}

/** Confirma la ocurrencia pendiente `occurrence`: crea el movimiento y avanza la fecha. */
export async function confirmOccurrence(
  id: Id,
  occurrence: ISODate,
  options: ConfirmOptions = {},
  db: FinanzasDB = defaultDb,
  today: ISODate = todayInBogota(),
): Promise<Id> {
  const txId = newId();
  await writeAtomically(
    [...CONFIRM_STORES],
    {
      action: 'create',
      entity: 'transaction',
      entityId: txId,
      summary: `Programado confirmado (${occurrence})`,
    },
    async () => {
      const rec = await db.recurrences.get(id);
      if (!rec) throw new ValidationError({ form: 'El programado ya no existe.' });
      if (rec.paused) throw new ValidationError({ form: 'El programado está en pausa.' });
      if (rec.nextDate !== occurrence || (rec.endDate && occurrence > rec.endDate)) {
        throw new ValidationError({ form: 'Esa fecha ya se registró u omitió.' });
      }
      const date = options.date ?? (occurrence <= today ? occurrence : today);
      await insertMovement(db, txId, templateMovement(rec.template, date, options.amount), {
        recurrenceId: id,
        occurrenceDate: occurrence,
      });
      await db.recurrences.put({ ...rec, nextDate: nextOccurrence(rec, occurrence) });
    },
    db,
  );
  return txId;
}

/** Omite la ocurrencia pendiente (no se pagó o no aplica este período). */
export async function skipOccurrence(
  id: Id,
  occurrence: ISODate,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    ['recurrences'],
    {
      action: 'update',
      entity: 'recurrence',
      entityId: id,
      summary: `Ocurrencia omitida (${occurrence})`,
    },
    async () => {
      const rec = await db.recurrences.get(id);
      if (!rec) throw new ValidationError({ form: 'El programado ya no existe.' });
      if (rec.nextDate !== occurrence) {
        throw new ValidationError({ form: 'Esa fecha ya se registró u omitió.' });
      }
      await db.recurrences.put({ ...rec, nextDate: nextOccurrence(rec, occurrence) });
    },
    db,
  );
}

export interface AutoResult {
  created: number;
  /** Programados que no se pudieron registrar (por ejemplo, la cuenta se archivó). */
  failed: Id[];
}

/**
 * Registra las ocurrencias vencidas de los programados con registro automático. Cada programado
 * va en su propia transacción y relee su fecha pendiente: es seguro llamarla varias veces.
 */
export async function processAutoRecurrences(
  db: FinanzasDB = defaultDb,
  today: ISODate = todayInBogota(),
): Promise<AutoResult> {
  const result: AutoResult = { created: 0, failed: [] };
  const candidates = (await db.recurrences.toArray()).filter(
    (r) => r.autoConfirm && !r.paused && r.nextDate <= today,
  );
  for (const candidate of candidates) {
    try {
      const created = await writeAtomically(
        [...CONFIRM_STORES],
        {
          action: 'create',
          entity: 'recurrence',
          entityId: candidate.id,
          summary: 'Programado registrado automáticamente',
        },
        async () => {
          let rec = await db.recurrences.get(candidate.id);
          let count = 0;
          while (
            rec &&
            rec.autoConfirm &&
            !rec.paused &&
            rec.nextDate <= today &&
            (!rec.endDate || rec.nextDate <= rec.endDate) &&
            count < MAX_CATCH_UP
          ) {
            await insertMovement(db, newId(), templateMovement(rec.template, rec.nextDate), {
              recurrenceId: rec.id,
              occurrenceDate: rec.nextDate,
            });
            rec = { ...rec, nextDate: nextOccurrence(rec, rec.nextDate) };
            count++;
          }
          if (rec && count) await db.recurrences.put(rec);
          return count;
        },
        db,
      );
      result.created += created;
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      result.failed.push(candidate.id);
    }
  }
  return result;
}

// ── Suscripciones ────────────────────────────────────────────────────────────

export interface SubscriptionInput {
  name: string;
  amount: Cents;
  /** Cuenta de dinero (gasto) o tarjeta de crédito (compra con tarjeta). */
  accountId: Id;
  categoryId: Id;
  frequency: RecurrenceInput['frequency'];
  intervalDays?: number;
  /** Próximo cobro. */
  startDate: ISODate;
  autoConfirm: boolean;
}

async function subscriptionRecurrence(
  db: FinanzasDB,
  input: SubscriptionInput,
): Promise<RecurrenceInput> {
  const name = String(input.name ?? '').trim();
  const errors: Record<string, string> = {};
  if (!name) errors.name = 'Escribe un nombre.';
  else if (name.length > 40) errors.name = 'Máximo 40 caracteres.';
  const account = input.accountId ? await db.accounts.get(input.accountId) : undefined;
  const rec: RecurrenceInput = {
    kind: subscriptionKind(account),
    description: name,
    amount: input.amount,
    accountId: input.accountId,
    categoryId: input.categoryId,
    frequency: input.frequency,
    ...(input.frequency === 'custom' ? { intervalDays: input.intervalDays! } : {}),
    startDate: input.startDate,
    autoConfirm: input.autoConfirm,
  };
  const ctx = await loadMovementContext(db);
  const result = validateRecurrence(rec, ctx);
  if (!result.ok || Object.keys(errors).length) {
    throw new ValidationError({ ...(result.ok ? {} : result.errors), ...errors });
  }
  return result.value;
}

export async function createSubscription(
  input: SubscriptionInput,
  db: FinanzasDB = defaultDb,
): Promise<Id> {
  const id = newId();
  await writeAtomically(
    [...REC_STORES],
    {
      action: 'create',
      entity: 'subscription',
      entityId: id,
      summary: `Suscripción: ${String(input.name).trim()}`,
    },
    async () => {
      const v = await subscriptionRecurrence(db, input);
      const recurrenceId = newId();
      await db.recurrences.add(build(recurrenceId, v, v.startDate));
      const sub: Subscription = { id, name: v.description, recurrenceId, status: 'active' };
      await db.subscriptions.add(sub);
    },
    db,
  );
  return id;
}

export async function updateSubscription(
  id: Id,
  input: SubscriptionInput,
  db: FinanzasDB = defaultDb,
): Promise<void> {
  await writeAtomically(
    [...REC_STORES],
    {
      action: 'update',
      entity: 'subscription',
      entityId: id,
      summary: `Suscripción: ${String(input.name).trim()}`,
    },
    async () => {
      const sub = await db.subscriptions.get(id);
      const current = sub ? await db.recurrences.get(sub.recurrenceId) : undefined;
      if (!sub || !current) throw new ValidationError({ form: 'La suscripción ya no existe.' });
      const v = await subscriptionRecurrence(db, input);
      const draft = build(current.id, v, v.startDate, current.createdAt);
      if (sub.status === 'cancelled' && current.endDate) draft.endDate = current.endDate;
      // En una suscripción, la fecha del formulario es el próximo cobro.
      draft.nextDate = v.startDate;
      if (current.paused) draft.paused = true;
      await db.recurrences.put(draft);
      await db.subscriptions.put({ ...sub, name: v.description });
    },
    db,
  );
}

/**
 * Cancelar: no habrá cobros desde hoy. Los cobros pasados se conservan y, si alguno quedó sin
 * confirmar, sigue en "Por confirmar".
 */
export async function setSubscriptionCancelled(
  id: Id,
  cancelled: boolean,
  db: FinanzasDB = defaultDb,
  today: ISODate = todayInBogota(),
): Promise<void> {
  await writeAtomically(
    ['subscriptions', 'recurrences'],
    {
      action: 'update',
      entity: 'subscription',
      entityId: id,
      summary: cancelled ? 'Suscripción cancelada' : 'Suscripción reactivada',
    },
    async () => {
      const sub = await db.subscriptions.get(id);
      const rec = sub ? await db.recurrences.get(sub.recurrenceId) : undefined;
      if (!sub || !rec) throw new ValidationError({ form: 'La suscripción ya no existe.' });
      if (cancelled) {
        // Fecha final = ayer: lo que venga desde hoy ya no ocurre (aunque sea antes del inicio).
        await db.recurrences.put({ ...rec, endDate: addDays(today, -1) });
        await db.subscriptions.put({ ...sub, status: 'cancelled' });
      } else {
        const { endDate: _e, ...rest } = rec;
        void _e;
        const nextDate = rec.nextDate >= today ? rec.nextDate : firstOnOrAfter(rec, today);
        await db.recurrences.put({ ...rest, nextDate });
        await db.subscriptions.put({ ...sub, status: 'active' });
      }
    },
    db,
  );
}

export async function deleteSubscription(id: Id, db: FinanzasDB = defaultDb): Promise<void> {
  await writeAtomically(
    ['recurrences', 'subscriptions', 'transactions'],
    { action: 'delete', entity: 'subscription', entityId: id, summary: 'Suscripción eliminada' },
    async () => {
      const sub = await db.subscriptions.get(id);
      if (!sub) throw new ValidationError({ form: 'La suscripción ya no existe.' });
      await removeRecurrence(db, sub.recurrenceId);
    },
    db,
  );
}
