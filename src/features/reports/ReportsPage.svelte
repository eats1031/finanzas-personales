<script lang="ts">
  import { ChartPie } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
</script>

<PageHeader title="Reportes" />

<Card>
  <EmptyState
    icon={ChartPie}
    title="Sin reportes todavía"
    text="Ingresos frente a gastos, evolución del saldo y del ahorro, gastos por categoría, fijos frente a variables, deudas, uso de tarjetas y comparaciones mensuales y anuales. Todo calculado a partir de tus movimientos reales."
    phase={5}
  />
</Card>
