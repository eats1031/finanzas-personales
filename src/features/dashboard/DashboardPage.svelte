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
  import { ledgerQuery, accountRows } from '$stores/ledger';
  import { upcomingPayments } from '$domain/planning/upcoming';
  import { budgetRows, statusText } from '$features/budgets/budget-view';
  import BudgetCard from '$features/budgets/BudgetCard.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { computeSummary } from '$domain/ledger/summary';
  import { buildMovementItems } from '$domain/movements/view';
  import { addDays, monthLabel, shortDate, todayInBogota } from '$domain/dates/dates';
  import { href } from '$app/routes';
  import MovementList from '$features/movements/MovementList.svelte';
  import Banner from '$ui/components/Banner.svelte';
  import Button from '$ui/components/Button.svelte';

  const ledger = ledgerQuery();
  const summary = $derived($ledger ? computeSummary($ledger, appStatus.today) : undefined);
  const rows = $derived($ledger ? accountRows($ledger, appStatus.today) : []);
  const upcoming = $derived(
    $ledger
      ? upcomingPayments(rows, $ledger.cardDetails, $ledger.debtDetails, appStatus.today).slice(
          0,
          6,
        )
      : [],
  );
  const budgets = $derived($ledger ? budgetRows($ledger, appStatus.today) : []);
  /** Presupuestos al 90 % o más: se avisan arriba, con texto, no solo con color. */
  const budgetAlerts = $derived(budgets.filter((b) => (b.usage.level ?? 0) >= 90));
  const cardLimit = $derived(
    ($ledger?.cardDetails ?? [])
      .filter((d) => rows.find((r) => r.id === d.accountId)?.status === 'active')
      .reduce((sum, d) => sum + d.creditLimit, 0),
  );
  const cardUse = $derived(
    cardLimit > 0 ? Math.round(((summary?.cardDebt ?? 0) * 100) / cardLimit) : 0,
  );
  const recent = $derived($ledger ? buildMovementItems($ledger, appStatus.today).slice(0, 5) : []);
  const label = $derived(monthLabel(appStatus.today));
  const month = $derived(label.charAt(0).toUpperCase() + label.slice(1));
  /** Recordatorio de respaldo: hay movimientos y no hay copia de los últimos 7 días. */
  const needsBackup = $derived(
    !!$ledger &&
      $ledger.transactions.length > 0 &&
      (!$ledger.lastBackupAt ||
        todayInBogota(new Date($ledger.lastBackupAt)) < addDays(appStatus.today, -7)),
  );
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
  {#each budgetAlerts as alert (alert.budget.id)}
    <Banner
      tone={alert.usage.remaining < 0 ? 'error' : 'warning'}
      title="Presupuesto {alert.budget.name}: {statusText(alert.usage)}"
      testid="budget-alert"
    >
      Llevas el {alert.usage.percent} % ({alert.periodText.toLowerCase()}).
      <a href={href('/planificar')}>Ver presupuesto</a>
    </Banner>
  {/each}
  {#if needsBackup}
    <Banner tone="warning" title="Haz una copia de seguridad" testid="backup-reminder">
      {$ledger?.lastBackupAt
        ? 'Tu última copia tiene más de 7 días.'
        : 'Aún no tienes ninguna copia.'}
      Tus datos solo están en este dispositivo. <a href={href('/ajustes')}>Exportar ahora</a>
    </Banner>
  {/if}

  <Card tone="mint" testid="card-balance">
    <p class="label">Saldo total</p>
    <div data-testid="total-balance"><Money value={summary?.totalBalance ?? 0} size="hero" /></div>
    <div class="row">
      <span class="label">Disponible</span>
      <span data-testid="available"><Money value={summary?.available ?? 0} size="small" /></span>
    </div>
    {#if summary && summary.moneyAccountCount === 0}
      <div class="hint">
        <p>Aún no tienes cuentas. Crea la primera para empezar a registrar.</p>
        <Button size="sm" onclick={() => ui.newAccount()} data-testid="create-first-account">
          Crear cuenta
        </Button>
      </div>
    {/if}
  </Card>

  <Card title="Este mes" testid="card-month">
    <dl class="metrics">
      <div>
        <dt>Ingresos</dt>
        <dd><Money value={summary?.monthIncome ?? 0} mode="flow" size="small" /></dd>
      </div>
      <div>
        <dt>Gastos</dt>
        <dd><Money value={-(summary?.monthExpense ?? 0)} mode="flow" size="small" /></dd>
      </div>
      <div>
        <dt>Ahorro</dt>
        <dd><Money value={summary?.monthSavings ?? 0} mode="flow" size="small" /></dd>
      </div>
    </dl>
  </Card>

  <Card title="Deudas" testid="card-debts">
    <dl class="metrics two">
      <div>
        <dt>
          Tarjetas de crédito{cardLimit > 0 ? ` · ${cardUse} % del cupo` : ''}
        </dt>
        <dd><Money value={summary?.cardDebt ?? 0} size="small" /></dd>
      </div>
      <div>
        <dt>Préstamos y deudas</dt>
        <dd><Money value={summary?.loanDebt ?? 0} size="small" /></dd>
      </div>
    </dl>
  </Card>

  <Card title="Accesos rápidos">
    <div class="quick">
      <button type="button" onclick={() => ui.newMovement('expense')}>
        <span class="qicon neg"><ArrowDownLeft size={20} aria-hidden="true" /></span>Gasto
      </button>
      <button type="button" onclick={() => ui.newMovement('income')}>
        <span class="qicon pos"><ArrowUpRight size={20} aria-hidden="true" /></span>Ingreso
      </button>
      <button type="button" onclick={() => ui.newMovement('transfer')}>
        <span class="qicon info"><ArrowLeftRight size={20} aria-hidden="true" /></span>Transferir
      </button>
    </div>
  </Card>

  <Card title="Movimientos recientes" testid="recent">
    {#snippet action()}
      {#if recent.length}<a class="see-all" href={href('/movimientos')}>Ver todos</a>{/if}
    {/snippet}
    {#if recent.length}
      <MovementList items={recent} grouped={false} />
    {:else}
      <EmptyState
        icon={Receipt}
        title="Sin movimientos"
        text="Registra tu primer ingreso o gasto con el botón +."
      />
    {/if}
  </Card>

  <div class="grid">
    <Card title="Próximos pagos" testid="upcoming">
      {#if upcoming.length}
        <ul class="upcoming">
          {#each upcoming as u (u.kind + u.accountId + u.date)}
            <li>
              <span class="when">{shortDate(u.date)}</span>
              <span class="what">{u.label}</span>
              {#if u.amount !== null}<Money value={u.amount} size="small" />{:else}<span
                  class="info-tag"
                >
                  Corte
                </span>{/if}
            </li>
          {/each}
        </ul>
        <p class="foot">Servicios, suscripciones y recurrentes se suman en la Fase 4.</p>
      {:else}
        <EmptyState
          icon={CalendarDays}
          title="Sin vencimientos próximos"
          text="Aquí verás cortes y pagos de tarjetas y cuotas de deudas de los próximos 30 días."
        />
      {/if}
    </Card>
    <Card title="Presupuestos" testid="dashboard-budgets">
      {#snippet action()}
        {#if budgets.length}<a class="see-all" href={href('/planificar')}>Ver todos</a>{/if}
      {/snippet}
      {#if budgets.length}
        <div class="budgets">
          {#each budgets.slice(0, 3) as row (row.budget.id)}
            <BudgetCard {row} categoryName={() => ''} compact />
          {/each}
        </div>
      {:else}
        <EmptyState
          icon={ListChecks}
          title="Sin presupuestos"
          text="Verás cuánto llevas gastado frente a lo asignado."
        >
          <Button size="sm" variant="secondary" onclick={() => ui.newBudget()}>
            Crear presupuesto
          </Button>
        </EmptyState>
      {/if}
    </Card>
    <Card title="Evolución">
      <EmptyState
        icon={TrendingUp}
        title="Sin datos suficientes"
        text="Ingresos frente a gastos, evolución del saldo y gastos por categoría."
        phase={5}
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
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .upcoming {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .upcoming li {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    padding: var(--space-2) 0;
    font-size: var(--fs-secondary);
  }
  .upcoming li + li {
    border-top: 1px solid var(--border);
  }
  .when {
    flex: none;
    width: 52px;
    font-size: var(--fs-caption);
    font-weight: var(--fw-semibold);
    color: var(--text-2);
  }
  .what {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .info-tag {
    font-size: 12px;
    color: var(--info);
    background: var(--sky-soft);
    padding: 1px 8px;
    border-radius: var(--radius-pill);
  }
  .foot {
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .budgets {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .see-all {
    font-size: var(--fs-caption);
    font-weight: var(--fw-semibold);
    text-decoration: none;
  }
  /* En el teléfono, una fila por cifra: los valores en millones no caben en tres columnas. */
  .metrics {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
  }
  .metrics > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .metrics dt {
    font-size: var(--fs-secondary);
    color: var(--text-2);
  }
  .metrics dd {
    margin: 0;
  }
  @media (min-width: 720px) {
    .metrics {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
    }
    .metrics.two {
      grid-template-columns: repeat(2, 1fr);
    }
    .metrics > div {
      flex-direction: column;
      gap: 2px;
    }
    .metrics dt {
      font-size: var(--fs-caption);
    }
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
