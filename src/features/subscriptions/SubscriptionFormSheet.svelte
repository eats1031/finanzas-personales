<script lang="ts">
  import { untrack } from 'svelte';
  import { CirclePlay, CircleX, Trash2 } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery, firstValue } from '$stores/ledger';
  import {
    createSubscription,
    deleteSubscription,
    setSubscriptionCancelled,
    updateSubscription,
  } from '$data/repositories/recurrences';
  import { FREQUENCY_TEXT } from '$domain/recurrences/recurrences';
  import { selectableCategories } from '$domain/categories/categories';
  import { isLiability, type Frequency } from '$domain/types';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();

  let name = $state('');
  let amount = $state<Cents | null>(null);
  let accountId = $state('');
  let categoryId = $state('');
  let frequency = $state<Frequency>('monthly');
  let intervalDays = $state(30);
  let startDate = $state(appStatus.today);
  let autoConfirm = $state(false);
  let cancelled = $state(false);
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let confirmDelete = $state(false);
  let ready = $state(false);
  let formKey = $state(0);

  const editingId = $derived(ui.subscription?.id);
  const accounts = $derived(
    ($ledger?.accounts ?? []).filter(
      (a) => a.status === 'active' && (!isLiability(a.kind) || a.kind === 'credit_card'),
    ),
  );
  const categories = $derived(selectableCategories($ledger?.categories ?? [], 'expense'));
  const onCard = $derived(accounts.find((a) => a.id === accountId)?.kind === 'credit_card');

  $effect(() => {
    const current = ui.subscription;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function prepare(current: { id?: string }) {
    ready = false;
    errors = {};
    confirmDelete = false;
    void (async () => {
      const data = $ledger ?? (await firstValue(ledger));
      const sub = current.id ? data.subscriptions.find((s) => s.id === current.id) : undefined;
      const r = sub ? data.recurrences.find((x) => x.id === sub.recurrenceId) : undefined;
      name = sub?.name ?? '';
      amount = r?.template.amount ?? null;
      accountId = r?.template.accountId ?? '';
      categoryId =
        r?.template.categoryId ??
        data.categories.find((c) => c.systemKey === 'expense.subscriptions' && !c.archived)?.id ??
        '';
      frequency = r?.frequency ?? 'monthly';
      intervalDays = r?.intervalDays ?? 30;
      startDate = r
        ? r.nextDate > (r.endDate ?? r.nextDate)
          ? appStatus.today
          : r.nextDate
        : appStatus.today;
      autoConfirm = r?.autoConfirm ?? false;
      cancelled = sub?.status === 'cancelled';
      formKey++;
      ready = true;
    })();
  }

  $effect(() => {
    if (!ready) return;
    if (accounts.length && !accounts.some((a) => a.id === accountId)) accountId = accounts[0]!.id;
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    errors = {};
    saving = true;
    const input = {
      name,
      amount: amount ?? Number.NaN,
      accountId,
      categoryId,
      frequency,
      ...(frequency === 'custom' ? { intervalDays: Number(intervalDays) } : {}),
      startDate,
      autoConfirm,
    };
    try {
      if (editingId) await updateSubscription(editingId, input);
      else await createSubscription(input);
      toasts.show('success', editingId ? 'Suscripción actualizada.' : 'Suscripción agregada.');
      ui.subscription = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else toasts.show('error', 'No se pudo guardar. Tus datos no cambiaron.');
    } finally {
      saving = false;
    }
  }

  async function toggleCancel() {
    if (!editingId) return;
    await setSubscriptionCancelled(editingId, !cancelled);
    toasts.show('success', cancelled ? 'Suscripción reactivada.' : 'Suscripción cancelada.');
    ui.subscription = null;
  }

  async function remove() {
    if (!editingId) return;
    if (!confirmDelete) {
      confirmDelete = true;
      return;
    }
    await deleteSubscription(editingId);
    toasts.show('success', 'Suscripción eliminada. Los cobros ya registrados se conservan.');
    ui.subscription = null;
  }
</script>

<Sheet
  open={ui.subscription !== null}
  title={editingId ? 'Editar suscripción' : 'Nueva suscripción'}
  onclose={() => (ui.subscription = null)}
  testid="subscription-form"
>
  {#if !ready || !$ledger}
    <p class="loading">Cargando…</p>
  {:else if !accounts.length}
    <p class="loading">Primero crea una cuenta o una tarjeta para cobrar la suscripción.</p>
  {:else}
    {#key formKey}
      <form class="form" onsubmit={save} novalidate>
        <Field label="Nombre" for="sb-name" error={errors.name}>
          <input
            id="sb-name"
            class="input"
            type="text"
            maxlength="40"
            autocomplete="off"
            placeholder="Netflix, Spotify, iCloud…"
            bind:value={name}
            aria-invalid={!!errors.name}
          />
        </Field>
        <Field label="Valor de cada cobro" for="sb-amount" error={errors.amount}>
          <MoneyInput
            id="sb-amount"
            value={amount}
            onchange={(v) => (amount = v)}
            size="large"
            invalid={!!errors.amount}
            testid="subscription-amount"
          />
        </Field>
        <Field
          label="Se cobra a"
          for="sb-account"
          error={errors.accountId}
          hint={onCard
            ? 'Cada cobro sube la deuda de la tarjeta y cuenta como gasto ese día.'
            : 'Cada cobro sale de esta cuenta y cuenta como gasto.'}
        >
          <select id="sb-account" class="input" bind:value={accountId}>
            {#each accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
          </select>
        </Field>
        <Field label="Categoría" for="sb-category" error={errors.categoryId}>
          <select id="sb-category" class="input" bind:value={categoryId}>
            {#each categories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
          </select>
        </Field>
        <Field label="Se cobra" for="sb-frequency" error={errors.frequency}>
          <select id="sb-frequency" class="input" bind:value={frequency}>
            {#each Object.entries(FREQUENCY_TEXT) as [value, text] (value)}
              <option {value}>{text}</option>
            {/each}
          </select>
        </Field>
        {#if frequency === 'custom'}
          <Field label="Cada cuántos días" for="sb-interval" error={errors.intervalDays}>
            <input
              id="sb-interval"
              class="input"
              type="number"
              inputmode="numeric"
              min="1"
              max="365"
              bind:value={intervalDays}
            />
          </Field>
        {/if}
        <Field label="Próximo cobro" for="sb-start" error={errors.startDate}>
          <input id="sb-start" class="input" type="date" bind:value={startDate} />
        </Field>
        <label class="check">
          <input type="checkbox" bind:checked={autoConfirm} />
          <span>
            Registrar cada cobro automáticamente
            <small>Si no, aparece en "Por confirmar" el día del cobro.</small>
          </span>
        </label>
        {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
        <div class="form-actions">
          <Button type="submit" full disabled={saving} data-testid="save-subscription">
            {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Agregar suscripción'}
          </Button>
          {#if editingId}
            <Button
              variant="secondary"
              full
              onclick={toggleCancel}
              data-testid="cancel-subscription"
            >
              {#if cancelled}<CirclePlay size={18} aria-hidden="true" /> Reactivar{:else}<CircleX
                  size={18}
                  aria-hidden="true"
                /> Cancelar suscripción{/if}
            </Button>
            <Button variant="destructive" full onclick={remove}>
              <Trash2 size={18} aria-hidden="true" />
              {confirmDelete ? 'Toca otra vez para eliminar' : 'Eliminar'}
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
