<script lang="ts">
  import { untrack } from 'svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { addContribution } from '$data/repositories/goals';
  import { savedAmount } from '$domain/goals/goals';
  import { isLiability } from '$domain/types';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();

  let type = $state<'deposit' | 'withdrawal'>('deposit');
  let amount = $state<Cents | null>(null);
  let date = $state(appStatus.today);
  let otherAccountId = $state('');
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let formKey = $state(0);

  const goal = $derived($ledger?.goals.find((g) => g.id === ui.contribution?.goalId));
  const saved = $derived(goal ? savedAmount(goal.id, $ledger?.goalContributions ?? []) : 0);
  const others = $derived(
    ($ledger?.accounts ?? []).filter(
      (a) => a.status === 'active' && !isLiability(a.kind) && a.id !== goal?.accountId,
    ),
  );
  const goalAccount = $derived($ledger?.accounts.find((a) => a.id === goal?.accountId));

  $effect(() => {
    const current = ui.contribution;
    if (!current) return;
    untrack(() => {
      type = current.type;
      amount = null;
      date = appStatus.today;
      otherAccountId = '';
      errors = {};
      formKey++;
    });
  });

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving || !ui.contribution) return;
    errors = {};
    saving = true;
    try {
      await addContribution({
        goalId: ui.contribution.goalId,
        date,
        amount: amount ?? Number.NaN,
        type,
        ...(otherAccountId ? { otherAccountId } : {}),
      });
      toasts.show('success', type === 'deposit' ? 'Aporte registrado.' : 'Retiro registrado.');
      ui.contribution = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else toasts.show('error', 'No se pudo guardar. Tus datos no cambiaron.');
    } finally {
      saving = false;
    }
  }
</script>

<Sheet
  open={ui.contribution !== null}
  title={goal ? `${type === 'deposit' ? 'Aportar a' : 'Retirar de'} ${goal.name}` : 'Meta'}
  onclose={() => (ui.contribution = null)}
  testid="contribution-form"
>
  {#key formKey}
    <form class="form" onsubmit={save} novalidate>
      <SegmentedControl
        options={[
          { value: 'deposit', label: 'Aporte' },
          { value: 'withdrawal', label: 'Retiro' },
        ]}
        value={type}
        label="Tipo"
        onchange={(v) => (type = v as 'deposit' | 'withdrawal')}
      />
      <Field label="Valor" for="ct-amount" error={errors.amount}>
        <MoneyInput
          id="ct-amount"
          value={amount}
          onchange={(v) => (amount = v)}
          size="large"
          invalid={!!errors.amount}
          testid="contribution-amount"
        />
      </Field>
      <p class="hint">Ahorrado hasta hoy: <Money value={saved} size="small" /></p>
      {#if goalAccount}
        <Field
          label={type === 'deposit' ? 'Desde' : 'Hacia'}
          for="ct-other"
          error={errors.otherAccountId}
          hint={otherAccountId
            ? `Se registra una transferencia ${type === 'deposit' ? 'hacia' : 'desde'} ${goalAccount.name}.`
            : `El dinero ya está en ${goalAccount.name}: solo se suma a la meta.`}
        >
          <select id="ct-other" class="input" bind:value={otherAccountId}>
            <option value="">Ya está en {goalAccount.name}</option>
            {#each others as a (a.id)}
              <option value={a.id}>
                {type === 'deposit' ? 'Transferir desde' : 'Transferir a'}
                {a.name}
              </option>
            {/each}
          </select>
        </Field>
      {:else}
        <p class="hint">
          El dinero se queda en tus cuentas: {type === 'deposit'
            ? 'se aparta y deja de contar como disponible.'
            : 'vuelve a contar como disponible.'}
        </p>
      {/if}
      <Field label="Fecha" for="ct-date" error={errors.date}>
        <input id="ct-date" class="input" type="date" bind:value={date} max={appStatus.today} />
      </Field>
      {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
      <div class="form-actions">
        <Button type="submit" full disabled={saving} data-testid="save-contribution">
          {saving ? 'Guardando…' : type === 'deposit' ? 'Registrar aporte' : 'Registrar retiro'}
        </Button>
      </div>
    </form>
  {/key}
</Sheet>

<style>
  .hint {
    font-size: var(--fs-caption);
    color: var(--text-2);
    margin-top: calc(-1 * var(--space-2));
  }
</style>
