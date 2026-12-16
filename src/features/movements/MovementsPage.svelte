<script lang="ts">
  import { Plus, Receipt, Search, SlidersHorizontal, X } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import Money from '$ui/components/Money.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Field from '$ui/components/Field.svelte';
  import Button from '$ui/components/Button.svelte';
  import MovementList from './MovementList.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import {
    buildMovementItems,
    filterMovements,
    periodRange,
    totalsOf,
    PERIOD_LABELS,
    type PeriodPreset,
  } from '$domain/movements/view';
  import { MOVEMENT_KIND_LABELS, type MovementKind } from '$domain/operations/movements';
  import { formatDateCO } from '$domain/dates/dates';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();

  let text = $state('');
  let period = $state<PeriodPreset>('month');
  let customStart = $state('');
  let customEnd = $state('');
  let kind = $state<'' | MovementKind>('');
  let accountId = $state('');
  let categoryId = $state('');
  let min = $state<Cents | null>(null);
  let max = $state<Cents | null>(null);
  let showFilters = $state(false);

  // Desde un reporte: abre el historial con el período y la categoría o cuenta del reporte.
  if (ui.movementPreset) {
    const preset = ui.movementPreset;
    period = 'custom';
    customStart = preset.start;
    customEnd = preset.end;
    categoryId = preset.categoryId ?? '';
    accountId = preset.accountId ?? '';
    showFilters = !!(preset.categoryId || preset.accountId);
    ui.movementPreset = null;
  }

  const all = $derived($ledger ? buildMovementItems($ledger, appStatus.today) : []);
  const range = $derived(
    periodRange(period, appStatus.today, { start: customStart, end: customEnd }),
  );
  const filtered = $derived(
    filterMovements(all, {
      start: range.start,
      end: range.end,
      kinds: kind ? [kind] : [],
      accountId: accountId || undefined,
      categoryId: categoryId || undefined,
      min,
      max,
      text,
    }),
  );
  const totals = $derived(totalsOf(filtered));
  const extraFilters = $derived(
    [kind, accountId, categoryId, min, max].filter((v) => v !== '' && v !== null).length,
  );

  function clearFilters() {
    kind = '';
    accountId = '';
    categoryId = '';
    min = null;
    max = null;
  }

  const periodText = $derived(
    period === 'custom'
      ? `${range.start ? formatDateCO(range.start) : 'Inicio'} – ${range.end ? formatDateCO(range.end) : 'Hoy'}`
      : PERIOD_LABELS[period],
  );
</script>

<PageHeader title="Movimientos">
  {#snippet actions()}
    <IconButton
      label="Filtros"
      pressed={showFilters}
      onclick={() => (showFilters = !showFilters)}
      data-testid="filters-toggle"
    >
      <SlidersHorizontal size={22} />
    </IconButton>
    <IconButton label="Registrar gasto" onclick={() => ui.newMovement('expense')}>
      <Plus size={22} />
    </IconButton>
  {/snippet}
</PageHeader>

<div class="stack">
  <div class="search">
    <Search size={18} aria-hidden="true" />
    <input
      class="input"
      type="search"
      placeholder="Buscar por descripción, categoría o cuenta"
      aria-label="Buscar movimientos"
      bind:value={text}
      data-testid="search"
    />
  </div>

  <div class="periods" role="radiogroup" aria-label="Período">
    {#each Object.entries(PERIOD_LABELS) as [value, label] (value)}
      <button
        type="button"
        role="radio"
        aria-checked={period === value}
        class:selected={period === value}
        onclick={() => (period = value as PeriodPreset)}
      >
        {label}
      </button>
    {/each}
  </div>

  {#if period === 'custom'}
    <div class="two">
      <Field label="Desde" for="f-start">
        <input id="f-start" class="input" type="date" bind:value={customStart} />
      </Field>
      <Field label="Hasta" for="f-end">
        <input id="f-end" class="input" type="date" bind:value={customEnd} />
      </Field>
    </div>
  {/if}

  {#if showFilters}
    <Card title="Filtros" testid="filters">
      {#snippet action()}
        {#if extraFilters}<Button size="sm" variant="ghost" onclick={clearFilters}>
            <X size={16} aria-hidden="true" /> Limpiar
          </Button>{/if}
      {/snippet}
      <div class="form">
        <Field label="Tipo" for="f-kind">
          <select id="f-kind" class="input" bind:value={kind}>
            <option value="">Todos</option>
            {#each Object.entries(MOVEMENT_KIND_LABELS) as [value, label] (value)}
              <option {value}>{label}</option>
            {/each}
          </select>
        </Field>
        <Field label="Cuenta" for="f-account">
          <select id="f-account" class="input" bind:value={accountId}>
            <option value="">Todas</option>
            {#each $ledger?.accounts ?? [] as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
          </select>
        </Field>
        <Field label="Categoría" for="f-category">
          <select id="f-category" class="input" bind:value={categoryId}>
            <option value="">Todas</option>
            {#each ($ledger?.categories ?? []).filter((c) => c.type !== 'neutral') as c (c.id)}
              <option value={c.id}>{c.name}{c.type === 'income' ? ' (ingreso)' : ''}</option>
            {/each}
          </select>
        </Field>
        <div class="two">
          <Field label="Valor mínimo" for="f-min">
            <MoneyInput id="f-min" value={min} onchange={(v) => (min = v)} />
          </Field>
          <Field label="Valor máximo" for="f-max">
            <MoneyInput id="f-max" value={max} onchange={(v) => (max = v)} />
          </Field>
        </div>
      </div>
    </Card>
  {/if}

  <Card testid="movement-totals">
    <p class="period">{periodText}{extraFilters ? ` · ${extraFilters} filtro(s)` : ''}</p>
    <dl class="totals">
      <div>
        <dt>Ingresos</dt>
        <dd><Money value={totals.income} mode="flow" size="small" /></dd>
      </div>
      <div>
        <dt>Gastos</dt>
        <dd><Money value={-totals.expense} mode="flow" size="small" /></dd>
      </div>
      <div>
        <dt>Neto</dt>
        <dd data-testid="net"><Money value={totals.net} mode="flow" size="small" /></dd>
      </div>
    </dl>
  </Card>

  <Card>
    {#if !$ledger}
      <p class="loading">Cargando movimientos…</p>
    {:else if !all.length}
      <EmptyState
        icon={Receipt}
        title="Aún no hay movimientos"
        text="Registra tu primer ingreso o gasto con el botón +."
      />
    {:else if !filtered.length}
      <EmptyState
        icon={Search}
        title="Sin resultados"
        text="Prueba con otro período o quita filtros."
      />
    {:else}
      <MovementList items={filtered} />
    {/if}
  </Card>
</div>

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .search {
    position: relative;
  }
  .loading {
    padding: var(--space-6) 0;
    text-align: center;
    color: var(--text-2);
  }
  .search :global(svg) {
    position: absolute;
    left: var(--space-3);
    top: 50%;
    transform: translateY(-50%);
    color: var(--text-2);
  }
  .search .input {
    padding-left: 40px;
  }
  .periods {
    display: flex;
    gap: var(--space-2);
    overflow-x: auto;
    scrollbar-width: none;
    margin: 0 calc(-1 * var(--gutter));
    padding: 0 var(--gutter);
  }
  .periods::-webkit-scrollbar {
    display: none;
  }
  .periods button {
    flex: none;
    min-height: var(--touch);
    padding: 0 var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--text-2);
    font-size: var(--fs-caption);
    font-weight: var(--fw-medium);
  }
  .periods .selected {
    background: var(--text);
    border-color: var(--text);
    color: var(--bg);
  }
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }
  .period {
    font-size: var(--fs-caption);
    color: var(--text-2);
    margin-bottom: var(--space-2);
  }
  .totals {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .totals > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .totals dt {
    font-size: var(--fs-secondary);
    color: var(--text-2);
  }
  .totals dd {
    margin: 0;
  }
</style>
