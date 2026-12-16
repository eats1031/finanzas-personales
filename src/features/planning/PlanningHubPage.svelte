<script lang="ts">
  import { CalendarDays, PiggyBank, Repeat } from '@lucide/svelte';
  import BudgetsList from '$features/budgets/BudgetsList.svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import { href } from '$app/routes';

  let { section }: { section: string } = $props();

  const options = [
    { value: 'presupuestos', label: 'Presupuestos', href: href('/planificar') },
    { value: 'metas', label: 'Metas', href: href('/planificar/metas') },
    { value: 'calendario', label: 'Calendario', href: href('/planificar/calendario') },
    { value: 'suscripciones', label: 'Suscripciones', href: href('/planificar/suscripciones') },
  ];
</script>

<PageHeader title="Planificar" />
<SegmentedControl {options} value={section} label="Herramienta de planificación" />

<div class="content">
  {#if section === 'presupuestos'}
    <BudgetsList />
  {:else}
    <Card>
      {#if section === 'metas'}
        <EmptyState
          icon={PiggyBank}
          title="Sin metas de ahorro"
          text="Fondo de emergencia, viaje, estudios… con avance, aportes y fecha estimada."
          phase={4}
        />
      {:else if section === 'calendario'}
        <EmptyState
          icon={CalendarDays}
          title="Calendario vacío"
          text="Pagos de salario, servicios, cortes y límites de tarjetas, cuotas y recurrentes."
          phase={4}
        />
      {:else if section === 'suscripciones'}
        <EmptyState
          icon={Repeat}
          title="Sin suscripciones"
          text="Netflix, YouTube, iCloud y otras, con su costo mensual y anual."
          phase={4}
        />
      {/if}
    </Card>
  {/if}
</div>

<style>
  .content {
    margin-top: var(--space-4);
  }
</style>
