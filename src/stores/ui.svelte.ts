/** Hojas inferiores abiertas (formularios y detalles). Solo una a la vez. */
import type { Id } from '$domain/types';
import type { MovementKind } from '$domain/operations/movements';

export type MovementSheet =
  | { mode: 'create'; kind: Exclude<MovementKind, 'adjustment'>; accountId?: Id }
  | { mode: 'edit' | 'duplicate'; id: Id };

class UIStore {
  quickAdd = $state(false);
  movement = $state<MovementSheet | null>(null);
  detail = $state<Id | null>(null);
  account = $state<{ id?: Id } | null>(null);
  adjust = $state<Id | null>(null);
  category = $state<{ id?: Id; type: 'income' | 'expense' } | null>(null);

  closeAll() {
    this.quickAdd = false;
    this.movement = null;
    this.detail = null;
    this.account = null;
    this.adjust = null;
    this.category = null;
  }

  newMovement(kind: Exclude<MovementKind, 'adjustment'>, accountId?: Id) {
    this.closeAll();
    this.movement = { mode: 'create', kind, ...(accountId ? { accountId } : {}) };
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
}

export const ui = new UIStore();
