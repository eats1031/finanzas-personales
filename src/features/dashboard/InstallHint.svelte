<script lang="ts">
  import Banner from '$ui/components/Banner.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { preferences } from '$stores/preferences.svelte';
</script>

{#if !appStatus.standalone && !preferences.installHintDismissed}
  <Banner
    tone="info"
    title="Instala la app antes de registrar datos"
    onDismiss={() => preferences.dismissInstallHint()}
    testid="install-hint"
  >
    {#if appStatus.ios}
      En Safari toca <strong>Compartir</strong> y luego
      <strong>Agregar a pantalla de inicio</strong>. La app instalada guarda sus datos aparte: lo
      que registres aquí en Safari no pasa a la app instalada.
    {:else}
      Puedes instalarla desde el menú del navegador (Instalar app). Así funciona sin conexión y el
      sistema protege mejor tus datos.
    {/if}
  </Banner>
{/if}
