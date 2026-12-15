<script lang="ts">
  import {
    ArrowDownLeft,
    ArrowLeftRight,
    ArrowUpRight,
    CalendarDays,
    ChartColumn,
    Eye,
    EyeOff,
    ListChecks,
    Receipt,
    Settings,
    TrendingUp,
  } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import Money from '$ui/components/Money.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import InstallHint from './InstallHint.svelte';
  import { preferences } from '$stores/preferences.svelte';
  import { summaryQuery } from '$stores/dashboard';
  import { monthLabel, todayInBogota } from '$domain/dates/dates';
  import { href } from '$app/routes';

  interface Props {
    onadd: (kind?: string) => void;
  }
  let { onadd }: Props = $props();

  const summary = summaryQuery();
  const label = monthLabel(todayInBogota());
  const month = label.charAt(0).toUpperCase() + label.slice(1);
</script>

<PageHeader title="Inicio" subtitle={month}>
  {#snippet actions()}
    <IconButton
      label={preferences.hideAmounts ? 'Mostrar valores' : 'Ocultar valores'}
      pressed={preferences.hideAmounts}
      onclick={() => preferences.toggleHideAmounts()}
      data-testid="privacy-toggle"
    >
      {#if preferences.hideAmounts}<EyeOff size={22} />{:else}<Eye size={22} />{/if}
    </IconButton>
    <IconButton label="Reportes" href={href('/reportes')}><ChartColumn size={22} /></IconButton>
    <IconButton label="Configuración" href={href('/ajustes')}><Settings size={22} /></IconButton>
  {/snippet}
</PageHeader>

<div class="stack">
  <InstallHint />

  <Card tone="mint" testid="card-balance">
    <p class="label">Saldo total</p>
    <div data-testid="total-balance"><Money value={$summary?.totalBalance ?? 0} size="hero" /></div>
    <div class="row">
      <span class="label">Disponible</span>
      <span data-testid="available"><Money value={$summary?.available ?? 0} size="small" /></span>
    </div>
    {#if $summary && $summary.moneyAccountCount === 0}
      <p class="hint">Aún no tienes cuentas. Podrás crearlas en la Fase 2.</p>
    {/if}
  </Card>

  <Card title="Este mes" testid="card-month">
    <dl class="metrics">
      <div>
        <dt>Ingresos</dt>
        <dd><Money value={$summary?.monthIncome ?? 0} mode="flow" size="small" /></dd>
      </div>
      <div>
        <dt>Gastos</dt>
        <dd><Money value={-($summary?.monthExpense ?? 0)} mode="flow" size="small" /></dd>
      </div>
      <div>
        <dt>Ahorro</dt>
        <dd><Money value={$summary?.monthSavings ?? 0} mode="flow" size="small" /></dd>
      </div>
    </dl>
  </Card>

  <Card title="Deudas" testid="card-debts">
    <dl class="metrics two">
      <div>
        <dt>Tarjetas de crédito</dt>
        <dd><Money value={$summary?.cardDebt ?? 0} size="small" /></dd>
      </div>
      <div>
        <dt>Préstamos y deudas</dt>
        <dd><Money value={$summary?.loanDebt ?? 0} size="small" /></dd>
      </div>
    </dl>
  </Card>

  <Card title="Accesos rápidos">
    <div class="quick">
      <button type="button" onclick={() => onadd('expense')}>
        <span class="qicon neg"><ArrowDownLeft size={20} aria-hidden="true" /></span>Gasto
      </button>
      <button type="button" onclick={() => onadd('income')}>
        <span class="qicon pos"><ArrowUpRight size={20} aria-hidden="true" /></span>Ingreso
      </button>
      <button type="button" onclick={() => onadd('transfer')}>
        <span class="qicon info"><ArrowLeftRight size={20} aria-hidden="true" /></span>Transferir
      </button>
    </div>
  </Card>

  <div class="grid">
    <Card title="Próximos pagos">
      <EmptyState
        icon={CalendarDays}
        title="Sin vencimientos registrados"
        text="Aquí verás cortes de tarjeta, cuotas, servicios y suscripciones."
        phase={4}
      />
    </Card>
    <Card title="Presupuesto del mes">
      <EmptyState
        icon={ListChecks}
        title="Sin presupuestos"
        text="Verás cuánto llevas gastado frente a lo asignado."
        phase={3}
      />
    </Card>
    <Card title="Evolución">
      <EmptyState
        icon={TrendingUp}
        title="Sin datos suficientes"
        text="Ingresos frente a gastos, evolución del saldo y gastos por categoría."
        phase={5}
      />
    </Card>
    <Card title="Movimientos recientes">
      <EmptyState
        icon={Receipt}
        title="Sin movimientos"
        text="Tus últimos ingresos, gastos y transferencias."
        phase={2}
      />
    </Card>
  </div>
</div>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .label {
    font-size: var(--fs-caption);
    color: var(--text-2);
    font-weight: var(--fw-medium);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin-top: var(--space-4);
    padding-top: var(--space-3);
    border-top: 1px solid color-mix(in srgb, var(--positive) 18%, transparent);
  }
  .hint {
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .metrics {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-3);
    margin: 0;
  }
  .metrics.two {
    grid-template-columns: repeat(2, 1fr);
  }
  .metrics dt {
    font-size: var(--fs-caption);
    color: var(--text-2);
    margin-bottom: 2px;
  }
  .metrics dd {
    margin: 0;
  }
  .quick {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-2);
  }
  .quick button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    min-height: 76px;
    padding: var(--space-3) var(--space-1);
    border: 1px solid var(--border);
    border-radius: var(--radius-button);
    background: var(--surface);
    font-size: var(--fs-caption);
    font-weight: var(--fw-medium);
  }
  .qicon {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
  }
  .qicon.neg {
    background: var(--negative-soft);
    color: var(--negative);
  }
  .qicon.pos {
    background: var(--mint-soft);
    color: var(--positive);
  }
  .qicon.info {
    background: var(--sky-soft);
    color: var(--info);
  }
  .grid {
    display: grid;
    gap: var(--space-4);
  }
  @media (min-width: 720px) {
    .grid {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
