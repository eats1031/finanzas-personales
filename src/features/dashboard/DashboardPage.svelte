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
    PiggyBank,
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
  import { ledgerQuery, accountRows, ledgerSummary } from '$stores/ledger';
  import { calendarEvents, spendable } from '$domain/planning/calendar';
  import { goalProgress } from '$domain/goals/goals';
  import { calendarInput, pendingConfirmations } from '$features/planning/planning-view';
  import EventList from '$features/planning/EventList.svelte';
  import BarChart from '$ui/charts/BarChart.svelte';
  import { monthlySeries, shortMonth } from '$domain/reports/reports';
  import ProgressBar from '$ui/components/ProgressBar.svelte';
  import { budgetRows, statusText } from '$features/budgets/budget-view';
  import BudgetCard from '$features/budgets/BudgetCard.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { buildMovementItems } from '$domain/movements/view';
  import { addDays, monthLabel, shortDate, todayInBogota } from '$domain/dates/dates';
  import { href } from '$app/routes';
  import MovementList from '$features/movements/MovementList.svelte';
  import Banner from '$ui/components/Banner.svelte';
  import Button from '$ui/components/Button.svelte';

  const ledger = ledgerQuery();
  const summary = $derived($ledger ? ledgerSummary($ledger, appStatus.today) : undefined);
  const rows = $derived($ledger ? accountRows($ledger, appStatus.today) : []);
  const planInput = $derived($ledger ? calendarInput($ledger, appStatus.today) : undefined);
  /** Próximos 30 días: lo que sale o vence (las fechas vencidas sin confirmar primero). */
  const upcoming = $derived(
    planInput
      ? calendarEvents(planInput, '0000-01-01', addDays(appStatus.today, 30), appStatus.today)
          .filter(
            (e) =>
              (e.overdue || e.date >= appStatus.today) &&
              e.flow !== 'in' &&
              e.kind !== 'goal_deadline',
          )
          .slice(0, 6)
      : [],
  );
  const pending = $derived($ledger ? pendingConfirmations($ledger, appStatus.today) : []);

  /**
   * Fase 8: quien usó la vista previa tiene datos de prueba en este teléfono (es la misma
   * dirección). La primera vez que abre la versión oficial se le ofrece empezar de cero.
   * Un teléfono sin datos no necesita el aviso.
   */
  const hasData = $derived(
    !!$ledger && ($ledger.accounts.length > 0 || $ledger.transactions.length > 0),
  );
  $effect(() => {
    if ($ledger && !hasData && !preferences.officialWelcomeDone) {
      preferences.markOfficialWelcomeDone();
    }
  });
  const showOfficialWelcome = $derived(
    __APP_CHANNEL__ === 'official' && hasData && !preferences.officialWelcomeDone,
  );
  const evolution = $derived(
    $ledger ? monthlySeries($ledger, appStatus.today, 6, appStatus.today) : [],
  );
  const pendingCount = $derived(pending.reduce((n, p) => n + p.count, 0));
  const canSpend = $derived(
    summary && planInput ? spendable(summary.available, planInput, appStatus.today) : undefined,
  );
  const goals = $derived(
    ($ledger?.goals ?? [])
      .filter((g) => g.status === 'active')
      .map((goal) => ({
        goal,
        progress: goalProgress(goal, $ledger?.goalContributions ?? [], appStatus.today),
      }))
      .slice(0, 3),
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
  {#if showOfficialWelcome}
    <Banner tone="info" title="Bienvenido a la versión oficial" testid="official-welcome">
      Los datos que ves se registraron antes, en la vista previa. Si eran de prueba, bórralos para
      empezar con tus datos reales (puedes exportar una copia antes).
      <div class="welcome-actions">
        <Button
          size="sm"
          variant="destructive"
          onclick={() => (ui.resetData = true)}
          data-testid="official-start-fresh"
        >
          Empezar de cero
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onclick={() => preferences.markOfficialWelcomeDone()}
          data-testid="official-keep"
        >
          Conservar mis datos
        </Button>
      </div>
    </Banner>
  {/if}
  {#if pendingCount}
    <Banner
      tone="info"
      title="Tienes {pendingCount} movimiento(s) por confirmar"
      testid="pending-banner"
    >
      Son programados con fecha pasada; no cambian tus saldos hasta registrarlos.
      <a href={href('/planificar/calendario')}>Revisar</a>
    </Banner>
  {/if}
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
    {#if summary && summary.moneyAccountCount + summary.cardCount + summary.loanCount > 0}
      <div class="row">
        <span class="label">
          Patrimonio neto
          <span class="sub">Lo que tienes menos tarjetas y préstamos</span>
        </span>
        <span data-testid="net-worth"><Money value={summary.netWorth} size="small" /></span>
      </div>
    {/if}
    {#if canSpend && summary && summary.moneyAccountCount > 0}
      <div class="row">
        <span class="label">Puedes gastar sin comprometerte</span>
        <span data-testid="spendable"><Money value={canSpend.spendable} size="small" /></span>
      </div>
      <details class="spend">
        <summary>
          {canSpend.nextIncome
            ? `Hasta tu próximo ingreso (${canSpend.nextIncome.label}, ${shortDate(canSpend.until)})`
            : `En los próximos 30 días (no hay un ingreso programado)`}
          {#if canSpend.committed > 0}
            · comprometido <Money value={canSpend.committed} size="small" />
          {/if}
        </summary>
        {#if canSpend.items.length}
          <EventList
            events={canSpend.items}
            recurrences={$ledger?.recurrences ?? []}
            testid="committed-list"
          />
        {:else}
          <p class="foot">No hay pagos programados ni vencimientos en ese período.</p>
        {/if}
        <p class="foot">
          Disponible menos lo programado o por vencer. Programa tu salario en Planificar ›
          Calendario para medirlo hasta ese día.
        </p>
      </details>
    {/if}
    {#if summary && summary.moneyAccountCount === 0}
      <div class="hint">
        <p>Aún no tienes cuentas. Crea la primera para empezar a registrar.</p>
        <Button size="sm" onclick={() => ui.newAccount()} data-testid="create-first-account">
          Crear cuenta
        </Button>
        {#if ($ledger?.transactions.length ?? 0) === 0}
          <p class="from-phone">
            ¿Vienes de otro teléfono?
            <button
              type="button"
              class="link"
              onclick={() => (ui.restore = true)}
              data-testid="first-run-restore"
            >
              Restaurar una copia
            </button>
          </p>
        {/if}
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
      {#snippet action()}
        <a class="see-all" href={href('/planificar/calendario')}>Calendario</a>
      {/snippet}
      {#if upcoming.length}
        <EventList
          events={upcoming}
          recurrences={$ledger?.recurrences ?? []}
          testid="upcoming-list"
        />
      {:else}
        <EmptyState
          icon={CalendarDays}
          title="Sin vencimientos próximos"
          text="Cortes y pagos de tarjetas, cuotas, suscripciones y programados de los próximos 30 días."
        >
          <Button size="sm" variant="secondary" onclick={() => ui.newRecurrence()}>
            Programar un movimiento
          </Button>
        </EmptyState>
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
    <Card title="Metas de ahorro" testid="dashboard-goals">
      {#snippet action()}
        {#if goals.length}<a class="see-all" href={href('/planificar/metas')}>Ver todas</a>{/if}
      {/snippet}
      {#if goals.length}
        <ul class="goals">
          {#each goals as { goal, progress } (goal.id)}
            <li>
              <a href={href(`/planificar/meta/${goal.id}`)}>
                <span class="goal-top">
                  <span class="what">{goal.name}</span>
                  <span class="pct">{progress.percent} %</span>
                </span>
                <ProgressBar
                  value={progress.percent}
                  label="Avance de {goal.name}"
                  kind="progress"
                />
                <span class="foot">
                  <Money value={progress.saved} size="small" /> de <Money
                    value={goal.target}
                    size="small"
                  />
                </span>
              </a>
            </li>
          {/each}
        </ul>
      {:else}
        <EmptyState
          icon={PiggyBank}
          title="Sin metas de ahorro"
          text="Fondo de emergencia, viaje, estudios… con avance y fecha estimada."
        >
          <Button size="sm" variant="secondary" onclick={() => ui.newGoal()}>Crear meta</Button>
        </EmptyState>
      {/if}
    </Card>
    <Card title="Evolución" testid="dashboard-evolution">
      {#snippet action()}
        <a class="see-all" href={href('/reportes')}>Ver reportes</a>
      {/snippet}
      {#if evolution.some((p) => p.income || p.expense)}
        <BarChart
          points={evolution.map((p) => ({
            label: shortMonth(p.month),
            title: monthLabel(p.month),
            values: [p.income, p.expense],
          }))}
          series={[
            { name: 'Ingresos', color: 'var(--chart-1)' },
            { name: 'Gastos', color: 'var(--chart-2)' },
          ]}
          height={150}
          summary="Ingresos y gastos de los últimos 6 meses."
        />
      {:else}
        <EmptyState
          icon={TrendingUp}
          title="Sin datos suficientes"
          text="Cuando registres ingresos y gastos verás aquí cómo cambian mes a mes."
        />
      {/if}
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
    gap: var(--space-3);
    margin-top: var(--space-4);
    padding-top: var(--space-3);
    border-top: 1px solid color-mix(in srgb, var(--positive) 18%, transparent);
  }
  .sub {
    display: block;
    font-weight: var(--fw-regular);
  }
  .hint {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-3);
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .what {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .foot {
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .welcome-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-3);
  }
  .from-phone {
    width: 100%;
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .link {
    border: 0;
    background: none;
    padding: var(--space-2) var(--space-1);
    color: var(--info);
    font: inherit;
    font-weight: var(--fw-semibold);
    text-decoration: underline;
    cursor: pointer;
  }
  .spend {
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .spend summary {
    cursor: pointer;
    padding: var(--space-1) 0;
  }
  .goals {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .goals a {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    color: var(--text);
    text-decoration: none;
  }
  .goal-top {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
    font-size: var(--fs-secondary);
  }
  .pct {
    font-weight: var(--fw-semibold);
  }
  .budgets {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .see-all {
    display: inline-flex;
    align-items: center;
    min-height: var(--touch);
    margin: -14px 0;
    padding: 0 var(--space-1);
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
  /* Una columna que no crece con su contenido: sin minmax(0, 1fr), un nombre largo en
     Próximos pagos ensanchaba la columna y la tarjeta se salía de la pantalla. */
  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-4);
  }
  @media (min-width: 720px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
