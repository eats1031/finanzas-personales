<script lang="ts">
  import { Download, ShieldCheck } from '@lucide/svelte';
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

  const last = $derived($ledger?.lastBackupAt ?? null);
  const lastText = $derived(
    last ? `${formatDateCO(todayInBogota(new Date(last)))}` : 'Nunca has hecho una copia.',
  );

  async function doExport() {
    exporting = true;
    try {
      const outcome = await exportBackup({ preferShare: appStatus.ios });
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
  <div class="actions">
    <Button full onclick={doExport} disabled={exporting} data-testid="export-backup">
      <Download size={18} aria-hidden="true" />
      {exporting ? 'Preparando…' : 'Exportar copia de seguridad'}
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
  <p class="help">
    La restauración desde un archivo y la migración entre teléfonos llegan en la Fase 6.
  </p>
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
  }
</style>
