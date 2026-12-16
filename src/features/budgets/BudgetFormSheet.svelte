<script lang="ts">
  import { untrack } from 'svelte';
  import { Trash2 } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { db } from '$data/db';
  import { createBudget, deleteBudget, updateBudget } from '$data/repositories/budgets';
  import { ALERT_LEVELS, BUDGET_PERIOD_LABELS } from '$domain/budgets/budgets';
  import { selectableCategories } from '$domain/categories/categories';
  import { monthRange } from '$domain/dates/dates';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Budget } from '$domain/types';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();

  let name = $state('');
  let period = $state<Budget['period']>('monthly');
  let amount = $state<Cents | null>(null);
  let categoryIds = $state<string[]>([]);
  let thresholds = $state<number[]>([...ALERT_LEVELS]);
  let startDate = $state(monthRange(appStatus.today).start);
  let endDate = $state('');
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let confirmDelete = $state(false);
  let formKey = $state(0);

  const editingId = $derived(ui.budget?.id);
  const categories = $derived(selectableCategories($ledger?.categories ?? [], 'expense'));

  $effect(() => {
    const current = ui.budget;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function prepare(current: { id?: string }) {
    errors = {};
    confirmDelete = false;
    void (async () => {
      const b = current.id ? await db.budgets.get(current.id) : undefined;
      name = b?.name ?? '';
      period = b?.period ?? 'monthly';
      amount = b?.amount ?? null;
      categoryIds = b ? [...b.categoryIds] : [];
      thresholds = b ? [...b.alertThresholds] : [...ALERT_LEVELS];
      startDate = b?.startDate ?? monthRange(appStatus.today).start;
      endDate = b?.endDate ?? '';
      formKey++;
    })();
  }

  function toggle(list: 'categories' | 'thresholds', value: string | number) {
    if (list === 'categories') {
      const v = String(value);
      categoryIds = categoryIds.includes(v)
        ? categoryIds.filter((c) => c !== v)
        : [...categoryIds, v];
      // Un presupuesto de una sola categoría toma su nombre si no se ha escrito otro.
      if (!name.trim() && categoryIds.length === 1) {
        name = categories.find((c) => c.id === categoryIds[0])?.name ?? '';
      }
    } else {
      const v = Number(value);
      thresholds = thresholds.includes(v) ? thresholds.filter((t) => t !== v) : [...thresholds, v];
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    errors = {};
    saving = true;
    const input = {
      name,
      period,
      amount: amount ?? Number.NaN,
      categoryIds,
      alertThresholds: thresholds,
      startDate,
      ...(period === 'custom' && endDate ? { endDate } : {}),
    };
    try {
      if (editingId) await updateBudget(editingId, input);
      else await createBudget(input);
      toasts.show('success', editingId ? 'Presupuesto actualizado.' : 'Presupuesto creado.');
      ui.budget = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else toasts.show('error', 'No se pudo guardar el presupuesto.');
    } finally {
      saving = false;
    }
  }

  async function remove() {
    if (!editingId) return;
    if (!confirmDelete) {
      confirmDelete = true;
      return;
    }
    await deleteBudget(editingId);
    toasts.show('success', 'Presupuesto eliminado.');
    ui.budget = null;
  }
</script>

<Sheet
  open={ui.budget !== null}
  title={editingId ? 'Editar presupuesto' : 'Nuevo presupuesto'}
  onclose={() => (ui.budget = null)}
  testid="budget-form"
>
  {#key formKey}
    <form class="form" onsubmit={save} novalidate>
      <SegmentedControl
        options={Object.entries(BUDGET_PERIOD_LABELS).map(([value, label]) => ({ value, label }))}
        value={period}
        label="Período"
        onchange={(v) => (period = v as Budget['period'])}
      />
      <Field label="Valor del presupuesto" for="bg-amount" error={errors.amount}>
        <MoneyInput
          id="bg-amount"
          value={amount}
          onchange={(v) => (amount = v)}
          size="large"
          invalid={!!errors.amount}
          testid="budget-amount"
        />
      </Field>
      <Field
        label="Categorías de gasto"
        for="bg-categories"
        error={errors.categoryIds}
        hint="Las compras con tarjeta cuentan aquí; los pagos de la tarjeta no."
      >
        <div id="bg-categories" class="chips" role="group" aria-label="Categorías de gasto">
          {#each categories as c (c.id)}
            <button
              type="button"
              role="checkbox"
              aria-checked={categoryIds.includes(c.id)}
              class:selected={categoryIds.includes(c.id)}
              onclick={() => toggle('categories', c.id)}
            >
              {c.name}
            </button>
          {/each}
        </div>
      </Field>
      <Field label="Nombre" for="bg-name" error={errors.name}>
        <input
          id="bg-name"
          class="input"
          type="text"
          bind:value={name}
          maxlength="40"
          autocomplete="off"
          aria-invalid={!!errors.name}
        />
      </Field>
      {#if period === 'custom'}
        <div class="two">
          <Field label="Desde" for="bg-start" error={errors.startDate}>
            <input id="bg-start" class="input" type="date" bind:value={startDate} />
          </Field>
          <Field label="Hasta" for="bg-end" error={errors.endDate}>
            <input id="bg-end" class="input" type="date" bind:value={endDate} />
          </Field>
        </div>
      {/if}
      <Field
        label="Avisarme al llegar al"
        for="bg-alerts"
        error={errors.alertThresholds}
        hint="Los avisos aparecen dentro de la app."
      >
        <div id="bg-alerts" class="chips" role="group" aria-label="Alertas">
          {#each ALERT_LEVELS as t (t)}
            <button
              type="button"
              role="checkbox"
              aria-checked={thresholds.includes(t)}
              class:selected={thresholds.includes(t)}
              onclick={() => toggle('thresholds', t)}
            >
              {t} %
            </button>
          {/each}
        </div>
      </Field>
      {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
      <div class="form-actions">
        <Button type="submit" full disabled={saving} data-testid="save-budget">
          {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Crear presupuesto'}
        </Button>
        {#if editingId}
          <Button variant="destructive" full onclick={remove}>
            <Trash2 size={18} aria-hidden="true" />
            {confirmDelete ? 'Toca otra vez para eliminar' : 'Eliminar presupuesto'}
          </Button>
        {/if}
      </div>
    </form>
  {/key}
</Sheet>

<style>
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
  .chips button {
    min-height: 38px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--text);
    font-size: var(--fs-caption);
    font-weight: var(--fw-medium);
  }
  .chips .selected {
    background: var(--mint-soft);
    border-color: var(--positive);
    color: var(--positive);
    font-weight: var(--fw-semibold);
  }
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }
</style>
