<script lang="ts">
  import BudgetsList from '$features/budgets/BudgetsList.svelte';
  import GoalsList from '$features/goals/GoalsList.svelte';
  import CalendarPage from '$features/recurrences/CalendarPage.svelte';
  import SubscriptionsList from '$features/subscriptions/SubscriptionsList.svelte';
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
  {:else if section === 'metas'}
    <GoalsList />
  {:else if section === 'calendario'}
    <CalendarPage />
  {:else if section === 'suscripciones'}
    <SubscriptionsList />
  {/if}
</div>

<style>
  .content {
    margin-top: var(--space-4);
  }
</style>
