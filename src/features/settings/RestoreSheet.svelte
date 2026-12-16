<script lang="ts">
  /**
   * Restaurar una copia (Fase 6): elegir archivo → contraseña si está cifrada → revisar lo que
   * trae → confirmar → resultado. Nada se escribe hasta el último paso.
   */
  import { untrack } from 'svelte';
  import { CircleAlert, FileUp, LockKeyhole, ShieldCheck } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Button from '$ui/components/Button.svelte';
  import Banner from '$ui/components/Banner.svelte';
  import Field from '$ui/components/Field.svelte';
  import Money from '$ui/components/Money.svelte';
  import { ui } from '$stores/ui.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { preferences } from '$stores/preferences.svelte';
  import { parseBackupText, validateBackup, type ValidationResult } from '$backup/validate';
  import { decryptBackup, WrongPasswordError, type EncryptedBackup } from '$backup/crypto';
  import { restoreBackup, type RestoreResult } from '$backup/restore';
  import { readPreferences } from '$backup/download';
  import { db } from '$data/db';
  import { formatDateCO, todayInBogota } from '$domain/dates/dates';
  import { router } from '$app/router.svelte';

  type Step = 'pick' | 'password' | 'review' | 'done';
  let step = $state<Step>('pick');
  let fileName = $state('');
  let error = $state<string[]>([]);
  // $state.raw: los datos de la copia van tal cual a IndexedDB (un proxy reactivo no se puede guardar).
  let envelope = $state.raw<EncryptedBackup | null>(null);
  let password = $state('');
  let checked = $state.raw<Extract<ValidationResult, { ok: true }> | null>(null);
  let current = $state<{ accounts: number; transactions: number } | null>(null);
  let understood = $state(false);
  let busy = $state(false);
  let result = $state.raw<RestoreResult | null>(null);
  let input = $state<HTMLInputElement>();

  $effect(() => {
    if (!ui.restore) return;
    untrack(reset);
  });

  function reset() {
    step = 'pick';
    fileName = '';
    error = [];
    envelope = null;
    password = '';
    checked = null;
    understood = false;
    busy = false;
    result = null;
    if (input) input.value = '';
  }

  const date = (iso: string) => formatDateCO(todayInBogota(new Date(iso)));

  async function onFile(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    error = [];
    fileName = file.name;
    busy = true;
    try {
      const parsed = parseBackupText(await file.text());
      if (parsed.kind === 'invalid') {
        error = [parsed.message];
      } else if (parsed.kind === 'encrypted') {
        envelope = parsed.envelope;
        step = 'password';
      } else {
        await review(parsed.backup);
      }
    } catch {
      error = ['No se pudo leer el archivo.'];
    } finally {
      busy = false;
    }
  }

  async function unlock(event: SubmitEvent) {
    event.preventDefault();
    if (!envelope || busy) return;
    busy = true;
    error = [];
    try {
      const json = await decryptBackup(envelope, password);
      await review(JSON.parse(json));
    } catch (e) {
      error = [e instanceof WrongPasswordError ? e.message : 'No se pudo abrir la copia cifrada.'];
    } finally {
      busy = false;
    }
  }

  async function review(raw: unknown) {
    const r = await validateBackup(raw, appStatus.today);
    if (!r.ok) {
      error = r.errors;
      step = 'pick';
      return;
    }
    checked = r;
    current = { accounts: await db.accounts.count(), transactions: await db.transactions.count() };
    step = 'review';
  }

  async function apply() {
    if (!checked || !understood || busy) return;
    busy = true;
    error = [];
    try {
      result = await restoreBackup(checked.backup, db, {
        appVersion: __APP_VERSION__,
        preferences: readPreferences(),
      });
      if (checked.backup.preferences !== undefined)
        preferences.replaceFrom(checked.backup.preferences);
      step = 'done';
      toasts.show('success', 'Copia restaurada.');
    } catch (e) {
      console.error(e);
      error = ['No se pudo restaurar. Tus datos no cambiaron.'];
      if (e instanceof Error) error.push(`Detalle técnico: ${e.name}`);
    } finally {
      busy = false;
    }
  }

  function finish() {
    ui.restore = false;
    router.go('/');
  }
</script>

<Sheet
  open={ui.restore}
  title="Restaurar una copia"
  onclose={() => (ui.restore = false)}
  testid="restore-sheet"
>
  <div class="flow">
    {#if step === 'pick'}
      <p class="help">
        Elige el archivo de la copia (por ejemplo, desde Archivos o iCloud Drive). Primero verás lo
        que contiene; nada cambia hasta que confirmes.
      </p>
      <label class="picker">
        <FileUp size={22} aria-hidden="true" />
        <span>{busy ? 'Leyendo…' : fileName || 'Elegir archivo de copia'}</span>
        <input
          bind:this={input}
          type="file"
          accept=".json,application/json"
          onchange={onFile}
          data-testid="restore-file"
        />
      </label>
    {:else if step === 'password' && envelope}
      <form class="form" onsubmit={unlock} novalidate>
        <Banner tone="info" title="Copia protegida con contraseña">
          Creada el {date(envelope.exportedAt)}. Escribe la contraseña que usaste al exportarla.
        </Banner>
        <Field label="Contraseña de la copia" for="rs-password">
          <input
            id="rs-password"
            class="input"
            type="password"
            autocomplete="current-password"
            bind:value={password}
            data-testid="restore-password"
          />
        </Field>
        <Button type="submit" full disabled={busy || !password} data-testid="restore-unlock">
          <LockKeyhole size={18} aria-hidden="true" />
          {busy ? 'Abriendo…' : 'Abrir copia'}
        </Button>
      </form>
    {:else if step === 'review' && checked}
      {@const p = checked.preview}
      <Banner tone="success" title="Copia válida" testid="restore-valid">
        Huella verificada, cada movimiento suma cero y todas las referencias existen.
      </Banner>
      <dl class="facts" data-testid="restore-preview">
        <div>
          <dt>Creada</dt>
          <dd>{date(p.exportedAt)} · versión {p.appVersion}</dd>
        </div>
        <div>
          <dt>Cuentas, tarjetas y deudas</dt>
          <dd>{p.counts.accounts}</dd>
        </div>
        <div>
          <dt>Movimientos</dt>
          <dd>{p.counts.transactions}</dd>
        </div>
        {#if p.firstDate && p.lastDate}
          <div>
            <dt>Desde – hasta</dt>
            <dd>{formatDateCO(p.firstDate)} – {formatDateCO(p.lastDate)}</dd>
          </div>
        {/if}
        <div>
          <dt>Metas · programados · presupuestos</dt>
          <dd>{p.counts.goals} · {p.counts.recurrences} · {p.counts.budgets}</dd>
        </div>
        <div>
          <dt>Saldo total en la copia</dt>
          <dd><Money value={p.summary.totalBalance} size="small" /></dd>
        </div>
        <div>
          <dt>Deudas en la copia</dt>
          <dd><Money value={p.summary.cardDebt + p.summary.loanDebt} size="small" /></dd>
        </div>
      </dl>
      {#each checked.warnings as w (w)}<p class="warn">{w}</p>{/each}
      <Banner tone="warning" title="Se reemplazarán todos tus datos actuales">
        {#if current && (current.accounts || current.transactions)}
          Hoy tienes {current.accounts} cuenta(s) y {current.transactions} movimiento(s) en este teléfono.
        {/if}
        Antes de reemplazarlos se guarda una copia automática para poder deshacer.
      </Banner>
      <label class="check">
        <input type="checkbox" bind:checked={understood} data-testid="restore-understood" />
        Entiendo que los datos de este teléfono se reemplazan por los de la copia.
      </label>
      <Button
        full
        variant="destructive"
        disabled={!understood || busy}
        onclick={apply}
        data-testid="restore-apply"
      >
        {busy ? 'Restaurando…' : 'Reemplazar mis datos con esta copia'}
      </Button>
      <Button full variant="ghost" onclick={reset}>Elegir otro archivo</Button>
    {:else if step === 'done' && result}
      <Banner
        tone={result.integrity.ok ? 'success' : 'error'}
        title={result.integrity.ok ? 'Copia restaurada' : 'Restaurada con inconsistencias'}
        testid="restore-done"
      >
        {result.counts.accounts} cuenta(s) y {result.counts.transactions} movimiento(s).
        {result.integrity.ok
          ? 'Verificación: todos los movimientos suman cero y sus referencias existen.'
          : 'La verificación encontró problemas: exporta una copia y revisa Ajustes › Verificar mis datos.'}
      </Banner>
      <p class="help">
        <ShieldCheck size={16} aria-hidden="true" /> Si no era la copia correcta, puedes deshacerla desde
        Ajustes › Copias de seguridad.
      </p>
      <Button full onclick={finish} data-testid="restore-finish">Ir al inicio</Button>
    {/if}

    {#if error.length}
      <div class="errors" role="alert" data-testid="restore-errors">
        <CircleAlert size={18} aria-hidden="true" />
        <ul>
          {#each error as e (e)}<li>{e}</li>{/each}
        </ul>
      </div>
    {/if}
  </div>
</Sheet>

<style>
  .flow {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .help {
    font-size: var(--fs-secondary);
    color: var(--text-2);
  }
  .picker {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    min-height: 96px;
    padding: var(--space-4);
    border: 2px dashed var(--border);
    border-radius: var(--radius-card);
    color: var(--info);
    font-weight: var(--fw-semibold);
    text-align: center;
    cursor: pointer;
  }
  .picker:focus-within {
    border-color: var(--info);
  }
  .picker input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .facts {
    margin: 0;
    display: flex;
    flex-direction: column;
  }
  .facts div {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--border);
    font-size: var(--fs-secondary);
  }
  .facts dt {
    color: var(--text-2);
  }
  .facts dd {
    margin: 0;
    text-align: right;
    font-weight: var(--fw-medium);
  }
  .warn {
    font-size: var(--fs-caption);
    color: var(--warning);
  }
  .check {
    display: flex;
    gap: var(--space-3);
    align-items: flex-start;
    font-size: var(--fs-secondary);
  }
  .check input {
    width: 22px;
    height: 22px;
    flex: none;
    margin-top: 1px;
    accent-color: var(--negative);
  }
  .errors {
    display: flex;
    gap: var(--space-2);
    padding: var(--space-3);
    border-radius: var(--radius-field);
    background: var(--negative-soft);
    color: var(--negative);
    font-size: var(--fs-secondary);
  }
  .errors ul {
    margin: 0;
    padding-left: var(--space-4);
  }
</style>
