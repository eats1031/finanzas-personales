<script lang="ts">
  import { ChartPie, ChevronLeft, ChevronRight, Download } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import Button from '$ui/components/Button.svelte';
  import Money from '$ui/components/Money.svelte';
  import BarChart from '$ui/charts/BarChart.svelte';
  import LineChart from '$ui/charts/LineChart.svelte';
  import DonutChart from '$ui/charts/DonutChart.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { ui } from '$stores/ui.svelte';
  import {
    categoryBreakdown,
    change,
    debtActivity,
    expenseByAccount,
    expensePace,
    formatShare,
    monthlySeries,
    natureBreakdown,
    netWorthSeries,
    reportPeriod,
    shortMonth,
    topExpenses,
    totalsFor,
    type PeriodKind,
  } from '$domain/reports/reports';
  import { csvFileName, movementsCsv } from '$domain/reports/csv';
  import { buildMovementItems, filterMovements } from '$domain/movements/view';
  import { formatCOP, formatCompactCOP } from '$domain/money/money';
  import { dayLabel, monthLabel, type ISODate } from '$domain/dates/dates';
  import { deliverFile } from '$shared/deliver-file';
  import { router } from '$app/router.svelte';
  import { changeText, slices } from './report-view';

  const ledger = ledgerQuery();
  /** El color sigue al tipo de gasto, no a su puesto. */
  const NATURE_COLORS = {
    fixed: 'var(--chart-1)',
    variable: 'var(--chart-2)',
    occasional: 'var(--chart-3)',
    none: 'var(--chart-other)',
  } as const;

  let kind = $state<PeriodKind>('month');
  let offset = $state(0);
  let customStart = $state(`${appStatus.today.slice(0, 8)}01`);
  let customEnd = $state(appStatus.today);
  let incomeView = $state(false);

  const period = $derived(
    reportPeriod(kind, offset, appStatus.today, { start: customStart, end: customEnd }),
  );
  const data = $derived($ledger);
  const hasData = $derived(!!data && data.transactions.length > 0);
  const totals = $derived(
    data ? totalsFor(data, period.start, period.end, appStatus.today) : undefined,
  );
  const before = $derived(
    data ? totalsFor(data, period.previous.start, period.previous.end, appStatus.today) : undefined,
  );
  const expense = $derived(
    data ? categoryBreakdown(data, period, 'expense', appStatus.today) : undefined,
  );
  const income = $derived(
    data ? categoryBreakdown(data, period, 'income', appStatus.today) : undefined,
  );
  const shown = $derived(incomeView ? income : expense);
  const parts = $derived(shown ? slices(shown) : []);
  const natures = $derived(expense ? natureBreakdown(expense) : []);
  const byAccount = $derived(data ? expenseByAccount(data, period, appStatus.today) : []);
  const top = $derived(data ? topExpenses(data, period, appStatus.today, 5) : []);
  const pace = $derived(totals ? expensePace(period, totals.expense, appStatus.today) : null);
  const debts = $derived(data ? debtActivity(data, period, appStatus.today) : undefined);
  const hasDebts = $derived(
    !!debts && (debts.cardStart || debts.cardEnd || debts.loanStart || debts.loanEnd) !== 0,
  );

  /** Mes final de las series: el del período, sin pasar de hoy. */
  const seriesEnd = $derived<ISODate>(period.end < appStatus.today ? period.end : appStatus.today);
  const months = $derived(kind === 'year' ? 12 : 6);
  const evolution = $derived(
    data
      ? monthlySeries(data, kind === 'year' ? period.end : seriesEnd, months, appStatus.today)
      : [],
  );
  const worth = $derived(data ? netWorthSeries(data, seriesEnd, 12, appStatus.today) : []);

  const periodName = $derived(
    kind === 'month' ? period.label : kind === 'year' ? `el año ${period.label}` : 'el período',
  );
  const previousName = $derived(period.previous.label);

  function setKind(value: string) {
    kind = value as PeriodKind;
    offset = 0;
  }

  function openMovements(categoryIds: string[]) {
    ui.movementPreset = {
      start: period.start,
      end: period.end,
      ...(categoryIds.length === 1 ? { categoryId: categoryIds[0]! } : {}),
    };
    router.go('/movimientos');
  }

  async function exportCsv() {
    if (!data) return;
    const items = filterMovements(buildMovementItems(data, appStatus.today), {
      start: period.start,
      end: period.end,
    }).filter((m) => !m.pending);
    if (!items.length) {
      toasts.show('error', 'No hay movimientos en este período.');
      return;
    }
    const file = new File([movementsCsv(items)], csvFileName(period.start, period.end), {
      type: 'text/csv',
    });
    const outcome = await deliverFile(file, {
      preferShare: appStatus.ios,
      title: 'Movimientos',
    });
    if (outcome !== 'cancelled')
      toasts.show('success', `${items.length} movimiento(s) exportados a CSV.`);
  }
</script>

<PageHeader title="Reportes" />

{#if data && !hasData}
  <Card>
    <EmptyState
      icon={ChartPie}
      title="Sin movimientos todavía"
      text="Cuando registres ingresos y gastos verás aquí su evolución, en qué se va tu dinero y cómo cambia tu patrimonio."
    />
  </Card>
{:else if data && totals && before && expense && income}
  <div class="stack">
    <div class="period">
      <SegmentedControl
        options={[
          { value: 'month', label: 'Mes' },
          { value: 'year', label: 'Año' },
          { value: 'custom', label: 'Rango' },
        ]}
        value={kind}
        label="Tipo de período"
        onchange={setKind}
      />
      {#if kind !== 'custom'}
        <div class="nav">
          <IconButton
            label={kind === 'month' ? 'Mes anterior' : 'Año anterior'}
            onclick={() => offset--}
            data-testid="report-prev"
          >
            <ChevronLeft size={22} />
          </IconButton>
          <h2 data-testid="report-period">
            {period.label.charAt(0).toUpperCase() + period.label.slice(1)}
          </h2>
          <IconButton
            label={kind === 'month' ? 'Mes siguiente' : 'Año siguiente'}
            onclick={() => offset++}
            disabled={offset >= 0}
            data-testid="report-next"
          >
            <ChevronRight size={22} />
          </IconButton>
        </div>
      {:else}
        <div class="range">
          <label>
            <span>Desde</span>
            <input class="input" type="date" bind:value={customStart} max={customEnd} />
          </label>
          <label>
            <span>Hasta</span>
            <input class="input" type="date" bind:value={customEnd} min={customStart} />
          </label>
        </div>
      {/if}
    </div>

    <Card title="Resumen" testid="report-summary">
      <dl class="summary">
        <div>
          <dt>Ingresos</dt>
          <dd data-testid="report-income"><Money value={totals.income} /></dd>
          {#if changeText(change(totals.income, before.income), previousName)}
            <dd class="delta">{changeText(change(totals.income, before.income), previousName)}</dd>
          {/if}
        </div>
        <div>
          <dt>Gastos</dt>
          <dd data-testid="report-expense"><Money value={totals.expense} /></dd>
          {#if changeText(change(totals.expense, before.expense), previousName)}
            <dd class="delta">
              {changeText(change(totals.expense, before.expense), previousName)}
            </dd>
          {/if}
        </div>
        <div>
          <dt>Ahorro (ingresos − gastos)</dt>
          <dd data-testid="report-net"><Money value={totals.net} mode="flow" /></dd>
        </div>
        <div>
          <dt>Tasa de ahorro</dt>
          <dd data-testid="report-rate">
            {totals.savingsRate === null ? '—' : `${totals.savingsRate} %`}
          </dd>
          <dd class="delta">del ingreso</dd>
        </div>
      </dl>
      {#if pace && totals.expense > 0}
        <p class="note" data-testid="report-pace">
          Gastas en promedio {formatCOP(pace.dailyAverage)} por día{pace.projected !== null
            ? `. A este ritmo, ${kind === 'month' ? 'el mes' : 'el período'} cerraría con ${formatCOP(pace.projected)} en gastos (estimado).`
            : '.'}
        </p>
      {/if}
      <p class="note">
        Transferencias, pagos de tarjeta, abonos a capital y ajustes no son ingresos ni gastos.
      </p>
    </Card>

    <Card
      title={incomeView ? 'Ingresos por categoría' : 'Gastos por categoría'}
      testid="report-categories"
    >
      <div class="switch">
        <SegmentedControl
          options={[
            { value: 'expense', label: 'Gastos' },
            { value: 'income', label: 'Ingresos' },
          ]}
          value={incomeView ? 'income' : 'expense'}
          label="Ver por categoría"
          onchange={(v) => (incomeView = v === 'income')}
        />
      </div>
      {#if parts.length}
        <div class="split">
          <DonutChart
            segments={parts.map((p) => ({ label: p.label, value: p.amount, color: p.color }))}
            summary="{incomeView ? 'Ingresos' : 'Gastos'} de {periodName} por categoría: {parts
              .map((p) => `${p.label} ${formatShare(p.share)}`)
              .join(', ')}."
            centerLabel="Total"
            centerValue={formatCompactCOP(shown?.total ?? 0)}
          />
        </div>
        <ul class="parts">
          {#each parts as p (p.key)}
            <li>
              <button
                type="button"
                class="part"
                onclick={() => openMovements(p.categoryIds)}
                data-testid="category-line"
              >
                <i style:background={p.color} aria-hidden="true"></i>
                <span class="what">
                  <span class="name">{p.label}</span>
                  <span class="sub">
                    {formatShare(p.share)}{p.previous ? ` · antes ${formatCOP(p.previous)}` : ''}
                  </span>
                </span>
                <Money value={p.amount} size="small" />
              </button>
            </li>
          {/each}
        </ul>
        <p class="note">Toca una categoría para ver sus movimientos.</p>
      {:else}
        <p class="note">Sin {incomeView ? 'ingresos' : 'gastos'} en {periodName}.</p>
      {/if}
    </Card>

    {#if natures.length}
      <Card title="Fijos, variables y ocasionales" testid="report-nature">
        <div
          class="segbar"
          role="img"
          aria-label="Gastos por tipo: {natures
            .map((n) => `${n.label} ${formatShare(n.share)}`)
            .join(', ')}."
        >
          {#each natures as n (n.key)}
            {#if n.amount > 0}
              <span class="seg" style:flex-grow={n.amount} style:background={NATURE_COLORS[n.key]}>
              </span>
            {/if}
          {/each}
        </div>
        <ul class="legend-list">
          {#each natures as n (n.key)}
            <li>
              <i style:background={NATURE_COLORS[n.key]} aria-hidden="true"></i>
              <span class="what">{n.label}</span>
              <span class="sub">{formatShare(n.share)}</span>
              <Money value={n.amount} size="small" />
            </li>
          {/each}
        </ul>
        <p class="note">
          Según la naturaleza de cada categoría (se cambia en Ajustes › Categorías).
        </p>
      </Card>
    {/if}

    <Card
      title={kind === 'year' ? `Ingresos y gastos de ${period.label}` : 'Ingresos y gastos por mes'}
      testid="report-evolution"
    >
      <BarChart
        points={evolution.map((p) => ({
          label:
            kind === 'year'
              ? p.label
              : shortMonth(
                  p.month,
                  evolution[0]!.month.slice(0, 4) !==
                    evolution[evolution.length - 1]!.month.slice(0, 4) &&
                    p.month.slice(5, 7) === '01',
                ),
          title: monthLabel(p.month),
          values: [p.income, p.expense],
        }))}
        series={[
          { name: 'Ingresos', color: 'var(--chart-1)' },
          { name: 'Gastos', color: 'var(--chart-2)' },
        ]}
        extra={{ name: 'Ahorro', value: (p) => (p.values[0] ?? 0) - (p.values[1] ?? 0) }}
        summary="Ingresos y gastos de {months} meses, de {monthLabel(
          evolution[0]?.month ?? seriesEnd,
        )} a {monthLabel(evolution[evolution.length - 1]?.month ?? seriesEnd)}."
        testid="evolution-chart"
      />
    </Card>

    <Card title="Patrimonio neto" testid="report-networth">
      <p class="note top">
        Dinero en tus cuentas menos lo que debes en tarjetas y préstamos, al cierre de cada mes.
      </p>
      {#if worth.length > 1}
        <LineChart
          points={worth.map((p) => ({
            label: p.label,
            title: dayLabel(p.date, appStatus.today),
            value: p.netWorth,
          }))}
          name="Patrimonio"
          summary="Patrimonio neto de los últimos {worth.length} meses: de {formatCOP(
            worth[0]!.netWorth,
          )} a {formatCOP(worth[worth.length - 1]!.netWorth)}."
          columns={[
            { name: 'Cuentas', value: (i) => worth[i]!.assets },
            { name: 'Deudas', value: (i) => worth[i]!.debts },
          ]}
          testid="networth-chart"
        />
      {:else}
        <p class="note">Se mostrará cuando haya más de un mes de historia.</p>
      {/if}
    </Card>

    {#if hasDebts && debts}
      <Card title="Deudas en el período" testid="report-debts">
        <dl class="summary">
          <div>
            <dt>Tarjetas</dt>
            <dd><Money value={debts.cardEnd} /></dd>
            <dd class="delta">al inicio {formatCOP(debts.cardStart)}</dd>
          </div>
          <div>
            <dt>Préstamos y deudas</dt>
            <dd><Money value={debts.loanEnd} /></dd>
            <dd class="delta">al inicio {formatCOP(debts.loanStart)}</dd>
          </div>
          <div>
            <dt>Pagado a tarjetas</dt>
            <dd data-testid="report-card-payments">
              <Money value={debts.cardPayments} size="small" />
            </dd>
          </div>
          <div>
            <dt>Abonado a capital</dt>
            <dd data-testid="report-capital"><Money value={debts.capitalPaid} size="small" /></dd>
          </div>
          <div>
            <dt>Intereses y cargos</dt>
            <dd data-testid="report-charges">
              <Money value={debts.financialCharges} size="small" />
            </dd>
          </div>
        </dl>
      </Card>
    {/if}

    {#if byAccount.length}
      <Card title="Gastos por cuenta o tarjeta" testid="report-accounts">
        <ul class="legend-list">
          {#each byAccount as a (a.accountId)}
            <li>
              <span class="what">{a.name}</span>
              <span class="sub">{formatShare(a.share)}</span>
              <Money value={a.amount} size="small" />
            </li>
          {/each}
        </ul>
        <p class="note">
          Una compra con tarjeta cuenta en la tarjeta, no en la cuenta con que la pagaste.
        </p>
      </Card>
    {/if}

    {#if top.length}
      <Card title="Mayores gastos" testid="report-top">
        <ol class="top-list">
          {#each top as t (t.transactionId)}
            <li>
              <button type="button" class="part" onclick={() => ui.showMovement(t.transactionId)}>
                <span class="what">
                  <span class="name">{t.description}</span>
                  <span class="sub">
                    {dayLabel(t.date, appStatus.today)}{t.categoryName !== t.description
                      ? ` · ${t.categoryName}`
                      : ''}
                  </span>
                </span>
                <Money value={t.amount} size="small" />
              </button>
            </li>
          {/each}
        </ol>
      </Card>
    {/if}

    <Button variant="secondary" full onclick={exportCsv} data-testid="export-csv">
      <Download size={18} aria-hidden="true" /> Exportar movimientos (CSV)
    </Button>
    <p class="note center">
      Los de {kind === 'custom' ? 'este período' : period.label}. El archivo se crea en tu
      dispositivo y se abre en Excel, Numbers o Google Sheets; no se sube a ningún lado.
    </p>
  </div>
{/if}

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .period {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .nav h2 {
    font-size: var(--fs-section);
    font-weight: var(--fw-semibold);
  }
  .range {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }
  .range label {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .summary {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;
  }
  .summary dt {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .summary dd {
    margin: 2px 0 0;
    font-weight: var(--fw-semibold);
  }
  .summary .delta {
    font-size: 12px;
    font-weight: var(--fw-regular);
    color: var(--text-2);
  }
  .note {
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .note.top {
    margin: 0 0 var(--space-3);
  }
  .note.center {
    margin-top: calc(-1 * var(--space-2));
    text-align: center;
  }
  .switch {
    margin-bottom: var(--space-2);
  }
  .split {
    display: flex;
    justify-content: center;
    padding: var(--space-2) 0 var(--space-3);
  }
  .parts,
  .legend-list,
  .top-list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .parts li + li,
  .legend-list li + li,
  .top-list li + li {
    border-top: 1px solid var(--border);
  }
  .part {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--touch);
    padding: var(--space-2) 0;
    border: 0;
    background: none;
    color: var(--text);
    text-align: left;
    font: inherit;
  }
  .legend-list li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 40px;
    padding: var(--space-1) 0;
    font-size: var(--fs-secondary);
  }
  i {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 4px;
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .legend-list .sub {
    flex: none;
  }
  .segbar {
    display: flex;
    gap: 2px;
    height: 28px;
    margin-bottom: var(--space-3);
  }
  .seg {
    min-width: 2px;
    border-radius: 4px;
  }
</style>
