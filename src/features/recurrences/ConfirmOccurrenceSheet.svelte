<script lang="ts">
  import { untrack } from 'svelte';
  import { Check, SkipForward } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { confirmOccurrence, skipOccurrence } from '$data/repositories/recurrences';
  import { frequencyText, recurrenceTitle } from '$domain/recurrences/recurrences';
  import { MOVEMENT_KIND_LABELS, type MovementKind } from '$domain/operations/movements';
  import { formatDateCO } from '$domain/dates/dates';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();

  let amount = $state<Cents | null>(null);
  let date = $state(appStatus.today);
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let formKey = $state(0);

  const rec = $derived($ledger?.recurrences.find((r) => r.id === ui.occurrence?.recurrenceId));
  const accountName = (id: string | undefined) =>
    $ledger?.accounts.find((a) => a.id === id)?.name ?? '';

  $effect(() => {
    const current = ui.occurrence;
    const r = rec;
    if (!current || !r) return;
    untrack(() => {
      amount = r.template.amount;
      date = current.date <= appStatus.today ? current.date : appStatus.today;
      errors = {};
      formKey++;
    });
  });

  async function confirm(event: SubmitEvent) {
    event.preventDefault();
    if (saving || !ui.occurrence) return;
    errors = {};
    saving = true;
    try {
      await confirmOccurrence(ui.occurrence.recurrenceId, ui.occurrence.date, {
        amount: amount ?? Number.NaN,
        date,
      });
      toasts.show('success', 'Movimiento registrado.');
      ui.occurrence = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else toasts.show('error', 'No se pudo registrar. Tus datos no cambiaron.');
    } finally {
      saving = false;
    }
  }

  async function skip() {
    if (saving || !ui.occurrence) return;
    saving = true;
    try {
      await skipOccurrence(ui.occurrence.recurrenceId, ui.occurrence.date);
      toasts.show('success', 'Fecha omitida. No se registró nada.');
      ui.occurrence = null;
    } catch (error) {
      toasts.show('error', error instanceof ValidationError ? error.message : 'No se pudo omitir.');
    } finally {
      saving = false;
    }
  }
</script>

<Sheet
  open={ui.occurrence !== null}
  title="Confirmar programado"
  onclose={() => (ui.occurrence = null)}
  testid="occurrence-form"
>
  {#if rec && ui.occurrence}
    {#key formKey}
      <form class="form" onsubmit={confirm} novalidate>
        <div class="summary">
          <p class="name">{recurrenceTitle(rec)}</p>
          <p class="sub">
            {MOVEMENT_KIND_LABELS[rec.template.kind as MovementKind]} · {frequencyText(rec)} ·
            {accountName(rec.template.accountId)}{rec.template.toAccountId
              ? ` → ${accountName(rec.template.toAccountId)}`
              : ''}
          </p>
          <p class="sub">Fecha programada: {formatDateCO(ui.occurrence.date)}</p>
        </div>
        <Field label="Valor real" for="oc-amount" error={errors.amount}>
          <MoneyInput
            id="oc-amount"
            value={amount}
            onchange={(v) => (amount = v)}
            size="large"
            invalid={!!errors.amount}
            testid="occurrence-amount"
          />
        </Field>
        <Field label="Fecha del movimiento" for="oc-date" error={errors.date}>
          <input id="oc-date" class="input" type="date" bind:value={date} />
        </Field>
        {#if errors.accountId || errors.toAccountId || errors.categoryId}
          <p class="form-error" role="alert">
            {errors.accountId ?? errors.toAccountId ?? errors.categoryId} Edita el programado para cambiarla.
          </p>
        {/if}
        {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
        <div class="form-actions">
          <Button type="submit" full disabled={saving} data-testid="confirm-occurrence">
            <Check size={18} aria-hidden="true" /> Registrar
          </Button>
          <Button
            variant="secondary"
            full
            disabled={saving}
            onclick={skip}
            data-testid="skip-occurrence"
          >
            <SkipForward size={18} aria-hidden="true" /> Omitir esta vez
          </Button>
        </div>
      </form>
    {/key}
  {/if}
</Sheet>

<style>
  .summary {
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-field);
    background: var(--surface-2);
  }
  .name {
    font-weight: var(--fw-semibold);
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
</style>
