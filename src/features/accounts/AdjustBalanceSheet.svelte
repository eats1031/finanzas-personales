<script lang="ts">
  import { untrack } from 'svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery, accountRows } from '$stores/ledger';
  import { adjustBalanceTo } from '$data/repositories/movements';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();
  let real = $state<Cents | null>(null);
  let notes = $state('');
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let formKey = $state(0);

  const account = $derived(
    ui.adjust && $ledger
      ? accountRows($ledger, appStatus.today).find((a) => a.id === ui.adjust)
      : undefined,
  );
  const isDebt = $derived(account?.kind === 'credit_card' || account?.kind === 'loan');
  /** Saldo real en la convención del libro: en tarjetas y deudas, la deuda va en negativo. */
  const realBalance = $derived(real === null ? null : isDebt ? -real : real);
  const delta = $derived(account && realBalance !== null ? realBalance - account.balance : null);

  $effect(() => {
    if (!ui.adjust) return;
    untrack(() => {
      real = null;
      notes = '';
      errors = {};
      formKey++;
    });
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!account || saving) return;
    if (real === null || realBalance === null) {
      errors = {
        amount: isDebt ? 'Escribe la deuda real.' : 'Escribe el saldo real de la cuenta.',
      };
      return;
    }
    saving = true;
    try {
      await adjustBalanceTo(account.id, realBalance, notes.trim() ? { notes } : {});
      toasts.show('success', isDebt ? 'Deuda ajustada.' : 'Saldo ajustado.');
      ui.adjust = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else toasts.show('error', 'No se pudo ajustar el saldo. Tus datos no cambiaron.');
    } finally {
      saving = false;
    }
  }
</script>

<Sheet
  open={ui.adjust !== null && !!account}
  title={isDebt ? 'Ajustar deuda' : 'Ajustar saldo'}
  onclose={() => (ui.adjust = null)}
  testid="adjust-form"
>
  {#if account}
    {#key formKey}
      <form class="form" onsubmit={save} novalidate>
        <p class="lead">
          {isDebt ? 'Deuda' : 'Saldo'} en la app para <strong>{account.name}</strong>:
          <Money value={isDebt ? -account.balance : account.balance} size="small" />
        </p>
        <Field
          label={isDebt ? 'Deuda real hoy (según el extracto)' : 'Saldo real hoy'}
          for="adj-amount"
          error={errors.amount}
          hint="Se registrará la diferencia como un ajuste visible en el historial. No cuenta como ingreso ni gasto."
        >
          <MoneyInput
            id="adj-amount"
            value={real}
            onchange={(v) => (real = v)}
            size="large"
            allowNegative={!isDebt}
            autofocus
            testid="real-balance"
          />
        </Field>
        {#if delta !== null && delta !== 0}
          <p class="delta">
            {isDebt ? 'La deuda' : 'El saldo'} cambia en:
            <Money value={isDebt ? -delta : delta} mode="flow" size="small" />
          </p>
        {/if}
        <Field label="Motivo" for="adj-notes" optional>
          <input
            id="adj-notes"
            class="input"
            type="text"
            bind:value={notes}
            maxlength="500"
            placeholder="Por ejemplo: cuadre con el extracto"
          />
        </Field>
        <div class="form-actions">
          <Button type="submit" full disabled={saving} data-testid="save-adjustment">
            Registrar ajuste
          </Button>
        </div>
      </form>
    {/key}
  {/if}
</Sheet>

<style>
  .lead,
  .delta {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-2);
    font-size: var(--fs-secondary);
    color: var(--text-2);
  }
</style>
