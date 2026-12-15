<script lang="ts">
  import { CreditCard, HandCoins, Wallet } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import { href } from '$app/routes';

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
  <Card>
    {#if section === 'tarjetas'}
      <EmptyState
        icon={CreditCard}
        title="Sin tarjetas de crédito"
        text="Cupo total, utilizado y disponible, fechas de corte y de pago, compras diferidas y pagos."
        phase={3}
      />
    {:else if section === 'deudas'}
      <EmptyState
        icon={HandCoins}
        title="Sin deudas ni préstamos"
        text="Saldo pendiente, cuotas, abonos extraordinarios y progreso de reducción."
        phase={3}
      />
    {:else}
      <EmptyState
        icon={Wallet}
        title="Sin cuentas"
        text="Ahorros, corriente, efectivo, Nequi, Daviplata y otras billeteras, con su saldo calculado desde los movimientos."
        phase={2}
      />
    {/if}
  </Card>
</div>

<style>
  .content {
    margin-top: var(--space-4);
  }
</style>
