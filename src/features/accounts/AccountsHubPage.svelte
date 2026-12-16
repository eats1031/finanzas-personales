<script lang="ts">
  import PageHeader from '$ui/components/PageHeader.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import { href } from '$app/routes';
  import AccountsList from './AccountsList.svelte';
  import CardsList from '$features/cards/CardsList.svelte';
  import DebtsList from '$features/debts/DebtsList.svelte';

  let { section }: { section: string } = $props();

  const options = [
    { value: 'cuentas', label: 'Cuentas', href: href('/cuentas') },
    { value: 'tarjetas', label: 'Tarjetas', href: href('/cuentas/tarjetas') },
    { value: 'deudas', label: 'Deudas', href: href('/cuentas/deudas') },
  ];
</script>

<PageHeader title="Cuentas" />
<SegmentedControl {options} value={section} label="Tipo de cuenta" />

<div class="content">
  {#if section === 'cuentas'}
    <AccountsList />
  {:else if section === 'tarjetas'}
    <CardsList />
  {:else}
    <DebtsList />
  {/if}
</div>

<style>
  .content {
    margin-top: var(--space-4);
  }
</style>
