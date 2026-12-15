<script lang="ts">
  import { Receipt } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
</script>

<PageHeader title="Movimientos" />

<Card>
  <EmptyState
    icon={Receipt}
    title="Aún no hay movimientos"
    text="Aquí estará el historial de ingresos, gastos, transferencias, compras con tarjeta, pagos y ajustes, con búsqueda y filtros por fecha, categoría, cuenta, tipo y valor."
    phase={2}
  />
</Card>
