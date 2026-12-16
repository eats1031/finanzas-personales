/** Hojas inferiores abiertas (formularios y detalles). Solo una a la vez. */
import type { Id } from '$domain/types';
import type { MovementKind } from '$domain/operations/movements';

export type CreatableKind = Exclude<MovementKind, 'adjustment' | 'loan_disbursement'>;

export type MovementSheet =
  | { mode: 'create'; kind: CreatableKind; accountId?: Id; toAccountId?: Id }
  | { mode: 'edit' | 'duplicate'; id: Id };

class UIStore {
  quickAdd = $state(false);
  movement = $state<MovementSheet | null>(null);
  detail = $state<Id | null>(null);
  account = $state<{ id?: Id } | null>(null);
  adjust = $state<Id | null>(null);
  category = $state<{ id?: Id; type: 'income' | 'expense' } | null>(null);
  card = $state<{ id?: Id } | null>(null);
  debt = $state<{ id?: Id } | null>(null);
  budget = $state<{ id?: Id } | null>(null);

  closeAll() {
    this.quickAdd = false;
    this.movement = null;
    this.detail = null;
    this.account = null;
    this.adjust = null;
    this.category = null;
    this.card = null;
    this.debt = null;
    this.budget = null;
  }

  newMovement(kind: CreatableKind, preset: { accountId?: Id; toAccountId?: Id } | Id = {}) {
    this.closeAll();
    const p = typeof preset === 'string' ? { accountId: preset } : preset;
    this.movement = {
      mode: 'create',
      kind,
      ...(p.accountId ? { accountId: p.accountId } : {}),
      ...(p.toAccountId ? { toAccountId: p.toAccountId } : {}),
    };
  }
  editMovement(id: Id) {
    this.closeAll();
    this.movement = { mode: 'edit', id };
  }
  duplicateMovement(id: Id) {
    this.closeAll();
    this.movement = { mode: 'duplicate', id };
  }
  showMovement(id: Id) {
    this.closeAll();
    this.detail = id;
  }
  newAccount() {
    this.closeAll();
    this.account = {};
  }
  editAccount(id: Id) {
    this.closeAll();
    this.account = { id };
  }
  adjustAccount(id: Id) {
    this.closeAll();
    this.adjust = id;
  }
  newCategory(type: 'income' | 'expense') {
    this.closeAll();
    this.category = { type };
  }
  editCategory(id: Id, type: 'income' | 'expense') {
    this.closeAll();
    this.category = { id, type };
  }
  newCard() {
    this.closeAll();
    this.card = {};
  }
  editCard(id: Id) {
    this.closeAll();
    this.card = { id };
  }
  newDebt() {
    this.closeAll();
    this.debt = {};
  }
  editDebt(id: Id) {
    this.closeAll();
    this.debt = { id };
  }
  newBudget() {
    this.closeAll();
    this.budget = {};
  }
  editBudget(id: Id) {
    this.closeAll();
    this.budget = { id };
  }
}

export const ui = new UIStore();
