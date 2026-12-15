/** Mensajes breves de éxito, error, advertencia e información. */

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
  action?: { label: string; run: () => void };
}

class ToastStore {
  items = $state<Toast[]>([]);
  #next = 1;

  show(tone: ToastTone, message: string, options: { action?: Toast['action']; ms?: number } = {}) {
    const id = this.#next++;
    const toast: Toast = {
      id,
      tone,
      message,
      ...(options.action ? { action: options.action } : {}),
    };
    this.items = [...this.items, toast];
    const ms = options.ms ?? (tone === 'error' ? 6000 : 3500);
    if (ms > 0) setTimeout(() => this.dismiss(id), ms);
    return id;
  }

  dismiss(id: number) {
    this.items = this.items.filter((t) => t.id !== id);
  }
}

export const toasts = new ToastStore();
