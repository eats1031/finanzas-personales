<script lang="ts">
  import { Download, FileUp, LockKeyhole, ShieldCheck, Trash2, Undo2 } from '@lucide/svelte';
  import Field from '$ui/components/Field.svelte';
  import { ui } from '$stores/ui.svelte';
  import { MIN_PASSWORD_LENGTH, passwordProblem } from '$backup/crypto';
  import { undoInfo, undoLastRestore } from '$backup/restore';
  import Card from '$ui/components/Card.svelte';
  import Button from '$ui/components/Button.svelte';
  import Banner from '$ui/components/Banner.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { exportBackup } from '$backup/download';
  import { checkIntegrity, type IntegrityReport } from '$data/integrity';
  import { formatDateCO, todayInBogota } from '$domain/dates/dates';

  const ledger = ledgerQuery();
  let exporting = $state(false);
  let report = $state<IntegrityReport | null>(null);
  let protect = $state(false);
  let password = $state('');
  let confirmation = $state('');
  let passwordError = $state<string | null>(null);
  let undo = $state<{ createdAt: string } | null>(null);
  let confirmUndo = $state(false);

  // La copia para deshacer se revisa al abrir Ajustes y cada vez que cambian los datos.
  $effect(() => {
    void $ledger;
    void undoInfo().then((u) => (undo = u));
  });

  const last = $derived($ledger?.lastBackupAt ?? null);
  const lastText = $derived(
    last ? `${formatDateCO(todayInBogota(new Date(last)))}` : 'Nunca has hecho una copia.',
  );

  async function doExport() {
    passwordError = protect ? passwordProblem(password, confirmation) : null;
    if (passwordError) return;
    exporting = true;
    try {
      const outcome = await exportBackup({
        preferShare: appStatus.ios,
        ...(protect ? { password } : {}),
      });
      if (outcome !== 'cancelled') {
        password = '';
        confirmation = '';
      }
      if (outcome === 'cancelled') toasts.show('info', 'Exportación cancelada.');
      else toasts.show('success', 'Copia de seguridad creada. Guárdala fuera del teléfono.');
    } catch (error) {
      console.error(error);
      toasts.show('error', 'No se pudo crear la copia de seguridad.');
    } finally {
      exporting = false;
    }
  }

  async function verify() {
    report = await checkIntegrity();
  }

  async function doUndo() {
    if (!confirmUndo) {
      confirmUndo = true;
      return;
    }
    confirmUndo = false;
    try {
      await undoLastRestore();
      undo = null;
      toasts.show('success', 'Se deshizo la restauración: volvieron tus datos anteriores.');
    } catch (error) {
      console.error(error);
      toasts.show('error', 'No se pudo deshacer. Tus datos no cambiaron.');
    }
  }
</script>

<Card title="Copias de seguridad" testid="backup-card">
  <dl class="info">
    <div>
      <dt>Última copia</dt>
      <dd data-testid="last-backup">{lastText}</dd>
    </div>
  </dl>
  <p class="help">
    Exporta un archivo con todos tus datos y guárdalo en Archivos, iCloud Drive u otro lugar fuera
    de esta app. Contiene información financiera: no lo compartas ni lo subas a sitios públicos.
  </p>
  <label class="check">
    <input type="checkbox" bind:checked={protect} data-testid="protect-backup" />
    <span>
      Proteger con contraseña
      <small>Cifra el archivo (AES-256). Recomendado si lo guardas en la nube.</small>
    </span>
  </label>
  {#if protect}
    <div class="password">
      <Field
        label="Contraseña"
        for="bk-password"
        hint={`Mínimo ${MIN_PASSWORD_LENGTH} caracteres.`}
      >
        <input
          id="bk-password"
          class="input"
          type="password"
          autocomplete="new-password"
          bind:value={password}
          data-testid="backup-password"
        />
      </Field>
      <Field label="Repite la contraseña" for="bk-password2" error={passwordError ?? undefined}>
        <input
          id="bk-password2"
          class="input"
          type="password"
          autocomplete="new-password"
          bind:value={confirmation}
          aria-invalid={!!passwordError}
          data-testid="backup-password2"
        />
      </Field>
      <Banner tone="warning" title="Si olvidas la contraseña, la copia no se puede abrir">
        La contraseña no se guarda en ningún lado y nadie puede recuperarla. Anótala en un lugar
        seguro.
      </Banner>
    </div>
  {/if}
  <div class="actions">
    <Button full onclick={doExport} disabled={exporting} data-testid="export-backup">
      {#if protect}<LockKeyhole size={18} aria-hidden="true" />{:else}<Download
          size={18}
          aria-hidden="true"
        />{/if}
      {exporting
        ? 'Preparando…'
        : protect
          ? 'Exportar copia protegida'
          : 'Exportar copia de seguridad'}
    </Button>
    <Button full variant="secondary" onclick={() => (ui.restore = true)} data-testid="open-restore">
      <FileUp size={18} aria-hidden="true" /> Restaurar desde un archivo
    </Button>
    <Button full variant="secondary" onclick={verify} data-testid="verify-integrity">
      <ShieldCheck size={18} aria-hidden="true" /> Verificar mis datos
    </Button>
  </div>
  {#if report}
    <div class="result">
      {#if report.ok}
        <Banner tone="success" title="Datos consistentes">
          {report.transactions} movimientos y {report.postings} asientos revisados: todos suman cero y
          sus cuentas y categorías existen.
        </Banner>
      {:else}
        <Banner tone="error" title="Se encontraron inconsistencias">
          Desbalanceados: {report.unbalanced.length} · Asientos sueltos: {report.orphanPostings
            .length}
          · Cuentas faltantes: {report.missingAccounts.length} · Categorías faltantes:
          {report.missingCategories.length} · Sin asientos: {report.emptyTransactions.length} · Referencias
          rotas en programados o metas: {report.brokenReferences.length}. Exporta una copia y
          avísame.
        </Banner>
      {/if}
    </div>
  {/if}
  {#if undo}
    <div class="result">
      <Banner tone="info" title="Restauraste una copia" testid="undo-banner">
        Se guardó automáticamente lo que había antes (el {formatDateCO(
          todayInBogota(new Date(undo.createdAt)),
        )}). Si no era la copia correcta, puedes volver a esos datos.
      </Banner>
      <Button full variant="secondary" onclick={doUndo} data-testid="undo-restore">
        <Undo2 size={18} aria-hidden="true" />
        {confirmUndo ? 'Toca otra vez para deshacer' : 'Deshacer la restauración'}
      </Button>
    </div>
  {/if}
  <p class="help">
    Para cambiar de teléfono: exporta aquí, guarda el archivo en iCloud Drive o envíalo por AirDrop,
    instala la app en el teléfono nuevo y usa "Restaurar desde un archivo".
  </p>
  <div class="danger">
    <Button
      full
      variant="destructive"
      onclick={() => (ui.resetData = true)}
      data-testid="open-reset"
    >
      <Trash2 size={18} aria-hidden="true" /> Borrar todos los datos de este teléfono
    </Button>
  </div>
</Card>

<style>
  .info {
    margin: 0;
  }
  .info div {
    display: flex;
    justify-content: space-between;
    gap: var(--space-4);
    font-size: var(--fs-secondary);
  }
  dt {
    color: var(--text-2);
  }
  dd {
    margin: 0;
  }
  .help {
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .actions {
    display: grid;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }
  .result {
    margin-top: var(--space-3);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .check {
    display: flex;
    gap: var(--space-3);
    align-items: flex-start;
    margin-top: var(--space-4);
    font-size: var(--fs-secondary);
  }
  .check input {
    width: 22px;
    height: 22px;
    flex: none;
    margin-top: 1px;
    accent-color: var(--positive);
  }
  .check small {
    display: block;
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .password {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-top: var(--space-3);
  }
  .danger {
    margin-top: var(--space-4);
    padding-top: var(--space-3);
    border-top: 1px solid var(--border);
  }
</style>
