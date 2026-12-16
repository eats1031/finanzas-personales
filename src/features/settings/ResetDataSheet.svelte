<script lang="ts">
  /** Borrar todos los datos (Fase 6). Exige escribir BORRAR; recomienda exportar antes. */
  import { untrack } from 'svelte';
  import { Download, Trash2 } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Button from '$ui/components/Button.svelte';
  import Banner from '$ui/components/Banner.svelte';
  import Field from '$ui/components/Field.svelte';
  import { ui } from '$stores/ui.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { exportBackup } from '$backup/download';
  import { resetAllData } from '$backup/restore';
  import { router } from '$app/router.svelte';
  import { preferences } from '$stores/preferences.svelte';

  const WORD = 'BORRAR';
  let typed = $state('');
  let busy = $state(false);

  $effect(() => {
    if (ui.resetData) untrack(() => (typed = ''));
  });

  async function exportFirst() {
    try {
      const outcome = await exportBackup({ preferShare: appStatus.ios });
      if (outcome !== 'cancelled') toasts.show('success', 'Copia de seguridad creada.');
    } catch {
      toasts.show('error', 'No se pudo crear la copia.');
    }
  }

  async function erase() {
    if (typed.trim().toUpperCase() !== WORD || busy) return;
    busy = true;
    try {
      await resetAllData();
      preferences.markOfficialWelcomeDone();
      toasts.show('success', 'Se borraron todos los datos de este teléfono.');
      ui.resetData = false;
      router.go('/');
    } catch (error) {
      console.error(error);
      toasts.show('error', 'No se pudo borrar. Tus datos no cambiaron.');
    } finally {
      busy = false;
    }
  }
</script>

<Sheet
  open={ui.resetData}
  title="Borrar todos los datos"
  onclose={() => (ui.resetData = false)}
  testid="reset-sheet"
>
  <div class="flow">
    <Banner tone="error" title="Esto no se puede deshacer">
      Se borran cuentas, movimientos, tarjetas, deudas, presupuestos, metas, programados e historial
      de este teléfono. La app queda como recién instalada, con las categorías por defecto. Tus
      preferencias de apariencia se conservan.
    </Banner>
    <Button full variant="secondary" onclick={exportFirst} data-testid="reset-export">
      <Download size={18} aria-hidden="true" /> Exportar una copia antes
    </Button>
    <Field label={`Para confirmar, escribe ${WORD}`} for="rd-confirm">
      <input
        id="rd-confirm"
        class="input"
        type="text"
        autocomplete="off"
        autocapitalize="characters"
        bind:value={typed}
        data-testid="reset-confirm"
      />
    </Field>
    <Button
      full
      variant="destructive"
      disabled={typed.trim().toUpperCase() !== WORD || busy}
      onclick={erase}
      data-testid="reset-apply"
    >
      <Trash2 size={18} aria-hidden="true" />
      {busy ? 'Borrando…' : 'Borrar todos mis datos'}
    </Button>
  </div>
</Sheet>

<style>
  .flow {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
