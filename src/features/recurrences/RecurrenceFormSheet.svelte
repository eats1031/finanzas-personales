<script lang="ts">
  import { untrack } from 'svelte';
  import { CirclePause, CirclePlay, Trash2 } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery, firstValue } from '$stores/ledger';
  import {
    createRecurrence,
    deleteRecurrence,
    setRecurrencePaused,
    updateRecurrence,
  } from '$data/repositories/recurrences';
  import {
    FREQUENCY_TEXT,
    RECURRING_KINDS,
    type RecurringKind,
  } from '$domain/recurrences/recurrences';
  import {
    accountsForKind,
    categoryKindOf,
    MOVEMENT_KIND_LABELS,
  } from '$domain/operations/movements';
  import { selectableCategories } from '$domain/categories/categories';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Frequency } from '$domain/types';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();

  let kind = $state<RecurringKind>('expense');
  let amount = $state<Cents | null>(null);
  let accountId = $state('');
  let toAccountId = $state('');
  let categoryId = $state('');
  let description = $state('');
  let frequency = $state<Frequency>('monthly');
  let intervalDays = $state(30);
  let startDate = $state(appStatus.today);
  let endDate = $state('');
  let autoConfirm = $state(false);
  let paused = $state(false);
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let confirmDelete = $state(false);
  let ready = $state(false);
  let formKey = $state(0);

  const editingId = $derived(ui.recurrence?.id);
  const active = $derived(($ledger?.accounts ?? []).filter((a) => a.status === 'active'));
  const options = $derived(accountsForKind(kind, active));
  const catType = $derived(categoryKindOf(kind));
  const categories = $derived(
    catType ? selectableCategories($ledger?.categories ?? [], catType) : [],
  );
  const fromLabel = $derived(
    kind === 'card_purchase' ? 'Tarjeta' : kind === 'income' ? 'Cuenta de destino' : 'Desde',
  );
  const toLabel = $derived(
    kind === 'card_payment' ? 'Tarjeta que pagas' : kind === 'debt_payment' ? 'Deuda' : 'Hacia',
  );

  $effect(() => {
    const current = ui.recurrence;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function prepare(current: { id?: string }) {
    ready = false;
    errors = {};
    confirmDelete = false;
    void (async () => {
      const data = $ledger ?? (await firstValue(ledger));
      const r = current.id ? data.recurrences.find((x) => x.id === current.id) : undefined;
      kind = (r?.template.kind as RecurringKind) ?? 'expense';
      amount = r?.template.amount ?? null;
      accountId = r?.template.accountId ?? '';
      toAccountId = r?.template.toAccountId ?? '';
      categoryId = r?.template.categoryId ?? '';
      description = r?.template.description ?? '';
      frequency = r?.frequency ?? 'monthly';
      intervalDays = r?.intervalDays ?? 30;
      startDate = r?.startDate ?? appStatus.today;
      endDate = r?.endDate ?? '';
      autoConfirm = r?.autoConfirm ?? false;
      paused = !!r?.paused;
      formKey++;
      ready = true;
    })();
  }

  // Si la cuenta elegida no sirve para este tipo, se propone la primera válida.
  $effect(() => {
    if (!ready) return;
    if (options.from.length && !options.from.some((a) => a.id === accountId)) {
      accountId = options.from[0]!.id;
    }
    if (
      options.to?.length &&
      (!options.to.some((a) => a.id === toAccountId) || toAccountId === accountId)
    ) {
      toAccountId = options.to.find((a) => a.id !== accountId)?.id ?? '';
    }
    if (catType && categoryId && !categories.some((c) => c.id === categoryId)) categoryId = '';
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    errors = {};
    saving = true;
    const input = {
      kind,
      description,
      amount: amount ?? Number.NaN,
      accountId,
      ...(options.to ? { toAccountId } : {}),
      ...(catType ? { categoryId } : {}),
      frequency,
      ...(frequency === 'custom' ? { intervalDays: Number(intervalDays) } : {}),
      startDate,
      ...(endDate ? { endDate } : {}),
      autoConfirm,
    };
    try {
      if (editingId) await updateRecurrence(editingId, input);
      else await createRecurrence(input);
      toasts.show('success', editingId ? 'Programado actualizado.' : 'Movimiento programado.');
      ui.recurrence = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else toasts.show('error', 'No se pudo guardar. Tus datos no cambiaron.');
    } finally {
      saving = false;
    }
  }

  async function togglePause() {
    if (!editingId) return;
    await setRecurrencePaused(editingId, !paused);
    toasts.show('success', paused ? 'Programado reanudado.' : 'Programado en pausa.');
    ui.recurrence = null;
  }

  async function remove() {
    if (!editingId) return;
    if (!confirmDelete) {
      confirmDelete = true;
      return;
    }
    await deleteRecurrence(editingId);
    toasts.show('success', 'Programado eliminado. Los movimientos ya registrados se conservan.');
    ui.recurrence = null;
  }
</script>

<Sheet
  open={ui.recurrence !== null}
  title={editingId ? 'Editar programado' : 'Programar movimiento'}
  onclose={() => (ui.recurrence = null)}
  testid="recurrence-form"
>
  {#if !ready || !$ledger}
    <p class="loading">Cargando…</p>
  {:else}
    {#key formKey}
      <form class="form" onsubmit={save} novalidate>
        <Field label="Tipo" for="rc-kind" error={errors.kind}>
          <select id="rc-kind" class="input" bind:value={kind}>
            {#each RECURRING_KINDS as k (k)}<option value={k}>
                {MOVEMENT_KIND_LABELS[k]}
              </option>{/each}
          </select>
        </Field>
        <Field label="Valor" for="rc-amount" error={errors.amount}>
          <MoneyInput
            id="rc-amount"
            value={amount}
            onchange={(v) => (amount = v)}
            size="large"
            invalid={!!errors.amount}
            testid="recurrence-amount"
          />
        </Field>
        {#if catType}
          <Field label="Categoría" for="rc-category" error={errors.categoryId}>
            <select
              id="rc-category"
              class="input"
              bind:value={categoryId}
              aria-invalid={!!errors.categoryId}
            >
              <option value="" disabled>Elige una categoría</option>
              {#each categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
            </select>
          </Field>
        {/if}
        <Field label={fromLabel} for="rc-account" error={errors.accountId}>
          <select id="rc-account" class="input" bind:value={accountId}>
            {#each options.from as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
          </select>
        </Field>
        {#if options.to}
          <Field label={toLabel} for="rc-to" error={errors.toAccountId}>
            <select id="rc-to" class="input" bind:value={toAccountId}>
              {#each options.to as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
            </select>
          </Field>
        {/if}
        {#if kind === 'debt_payment'}
          <p class="hint">
            Se registra como capital. Si la cuota trae intereses, edita el movimiento al
            confirmarlo.
          </p>
        {/if}
        <Field label="Descripción" for="rc-description" error={errors.description} optional>
          <input
            id="rc-description"
            class="input"
            type="text"
            maxlength="80"
            autocomplete="off"
            placeholder="Arriendo, salario, servicios…"
            bind:value={description}
          />
        </Field>
        <Field label="Se repite" for="rc-frequency" error={errors.frequency}>
          <select id="rc-frequency" class="input" bind:value={frequency}>
            {#each Object.entries(FREQUENCY_TEXT) as [value, text] (value)}
              <option {value}>{text}</option>
            {/each}
          </select>
        </Field>
        {#if frequency === 'custom'}
          <Field label="Cada cuántos días" for="rc-interval" error={errors.intervalDays}>
            <input
              id="rc-interval"
              class="input"
              type="number"
              inputmode="numeric"
              min="1"
              max="365"
              bind:value={intervalDays}
            />
          </Field>
        {/if}
        <div class="two">
          <Field
            label={editingId ? 'Primera fecha de la serie' : 'Primera fecha'}
            for="rc-start"
            error={errors.startDate}
          >
            <input id="rc-start" class="input" type="date" bind:value={startDate} />
          </Field>
          <Field label="Hasta" for="rc-end" error={errors.endDate} optional>
            <input id="rc-end" class="input" type="date" bind:value={endDate} />
          </Field>
        </div>
        <label class="check">
          <input type="checkbox" bind:checked={autoConfirm} data-testid="auto-confirm" />
          <span>
            Registrarlo solo cuando llegue la fecha
            <small>Si no, te lo mostramos en "Por confirmar" para que lo revises.</small>
          </span>
        </label>
        <p class="hint">
          Mientras no se confirme, un programado no cambia tus saldos. Editarlo no cambia los
          movimientos que ya se registraron.
        </p>
        {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
        <div class="form-actions">
          <Button type="submit" full disabled={saving} data-testid="save-recurrence">
            {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Programar'}
          </Button>
          {#if editingId}
            <Button variant="secondary" full onclick={togglePause}>
              {#if paused}<CirclePlay size={18} aria-hidden="true" /> Reanudar{:else}<CirclePause
                  size={18}
                  aria-hidden="true"
                /> Pausar{/if}
            </Button>
            <Button variant="destructive" full onclick={remove}>
              <Trash2 size={18} aria-hidden="true" />
              {confirmDelete ? 'Toca otra vez para eliminar' : 'Eliminar programado'}
            </Button>
          {/if}
        </div>
      </form>
    {/key}
  {/if}
</Sheet>

<style>
  .loading {
    padding: var(--space-6) 0;
    text-align: center;
    color: var(--text-2);
  }
  .hint {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }
  .check {
    display: flex;
    gap: var(--space-3);
    align-items: flex-start;
    font-size: var(--fs-secondary);
  }
  .check input {
    width: 22px;
    height: 22px;
    margin-top: 2px;
    accent-color: var(--positive);
  }
  .check small {
    display: block;
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
</style>
