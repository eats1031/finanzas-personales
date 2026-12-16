/**
 * Preferencias sencillas (localStorage): tema y privacidad de valores.
 * Los datos financieros nunca se guardan aquí; viven en IndexedDB.
 */

export type ThemePreference = 'auto' | 'light' | 'dark';

export interface Preferences {
  theme: ThemePreference;
  hideAmounts: boolean;
  installHintDismissed: boolean;
  /** Fase 8: ya se mostró (o no hacía falta) el aviso sobre los datos de la vista previa. */
  officialWelcomeDone: boolean;
}

export const PREFS_KEY = 'fp:prefs:v1';

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'auto',
  hideAmounts: false,
  installHintDismissed: false,
  officialWelcomeDone: false,
};

/** Lee y valida las preferencias guardadas; cualquier valor inválido vuelve al predeterminado. */
export function parsePreferences(raw: string | null): Preferences {
  if (!raw) return { ...DEFAULT_PREFERENCES };
  try {
    const data = JSON.parse(raw) as Partial<Record<keyof Preferences, unknown>>;
    return {
      theme:
        data.theme === 'light' || data.theme === 'dark' || data.theme === 'auto'
          ? data.theme
          : DEFAULT_PREFERENCES.theme,
      hideAmounts:
        typeof data.hideAmounts === 'boolean' ? data.hideAmounts : DEFAULT_PREFERENCES.hideAmounts,
      installHintDismissed:
        typeof data.installHintDismissed === 'boolean'
          ? data.installHintDismissed
          : DEFAULT_PREFERENCES.installHintDismissed,
      officialWelcomeDone:
        typeof data.officialWelcomeDone === 'boolean'
          ? data.officialWelcomeDone
          : DEFAULT_PREFERENCES.officialWelcomeDone,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function load(): Preferences {
  try {
    return parsePreferences(localStorage.getItem(PREFS_KEY));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function save(p: Preferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* sin almacenamiento: la preferencia dura solo esta sesión */
  }
}

class PreferencesStore {
  #state = $state<Preferences>(load());
  #systemDark = $state(false);

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      this.#systemDark = mq.matches;
      mq.addEventListener('change', (e) => {
        this.#systemDark = e.matches;
        this.#applyTheme();
      });
    }
    this.#applyTheme();
  }

  get theme(): ThemePreference {
    return this.#state.theme;
  }
  get hideAmounts(): boolean {
    return this.#state.hideAmounts;
  }
  get installHintDismissed(): boolean {
    return this.#state.installHintDismissed;
  }
  get officialWelcomeDone(): boolean {
    return this.#state.officialWelcomeDone;
  }
  markOfficialWelcomeDone(): void {
    if (this.#state.officialWelcomeDone) return;
    this.#state.officialWelcomeDone = true;
    save(this.#state);
  }
  get resolvedTheme(): 'light' | 'dark' {
    return this.#state.theme === 'auto' ? (this.#systemDark ? 'dark' : 'light') : this.#state.theme;
  }

  setTheme(theme: ThemePreference): void {
    this.#state.theme = theme;
    save(this.#state);
    this.#applyTheme();
  }

  toggleHideAmounts(): void {
    this.#state.hideAmounts = !this.#state.hideAmounts;
    save(this.#state);
  }

  /** Aplica las preferencias que venían en una copia restaurada (validadas como siempre). */
  replaceFrom(value: unknown): void {
    const next = parsePreferences(value === undefined ? null : JSON.stringify(value));
    this.#state.theme = next.theme;
    this.#state.hideAmounts = next.hideAmounts;
    this.#state.installHintDismissed = next.installHintDismissed;
    // El aviso de la versión oficial es de este teléfono: una copia restaurada no lo reactiva.
    this.#state.officialWelcomeDone = this.#state.officialWelcomeDone || next.officialWelcomeDone;
    save(this.#state);
    this.#applyTheme();
  }

  dismissInstallHint(): void {
    this.#state.installHintDismissed = true;
    save(this.#state);
  }

  #applyTheme(): void {
    if (typeof document === 'undefined') return;
    const theme = this.resolvedTheme;
    document.documentElement.dataset.theme = theme;
    const color = theme === 'dark' ? '#0E1720' : '#F5F8FA';
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', color);
    });
  }
}

export const preferences = new PreferencesStore();
