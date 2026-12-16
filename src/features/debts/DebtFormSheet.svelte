<script lang="ts">
  import { untrack } from 'svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { db } from '$data/db';
  import { createDebt, updateDebt } from '$data/repositories/debts';
  import { DEBT_TYPE_LABELS, FREQUENCY_LABELS, type DebtFrequency } from '$domain/debts/debts';
  import { formatBp, parsePercentToBp } from '$domain/cards/cards';
  import { isLiability, type DebtType } from '$domain/types';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();

  let name = $state('');
  let debtType = $state<DebtType>('bank_loan');
  let creditor = $state('');
  let principal = $state<Cents | null>(null);
  let pending = $state<Cents | null>(null);
  let pendingTouched = $state(false);
  let openingDate = $state(appStatus.today);
  let installment = $state<Cents | null>(null);
  let frequency = $state<DebtFrequency>('monthly');
  let nextDueDate = $state('');
  let rate = $state('');
  let estimatedEnd = $state('');
  let disbursementAccountId = $state('');
  let hasDisbursement = $state(false);
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let formKey = $state(0);

  const editingId = $derived(ui.debt?.id);
  const moneyAccounts = $derived(
    ($ledger?.accounts ?? []).filter((a) => a.status === 'active' && !isLiability(a.kind)),
  );

  $effect(() => {
    const current = ui.debt;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function prepare(current: { id?: string }) {
    errors = {};
    void (async () => {
      const account = current.id ? await db.accounts.get(current.id) : undefined;
      const d = current.id ? await db.debtDetails.get(current.id) : undefined;
      // ¿La deuda nació de un desembolso registrado? Entonces el saldo sale de los movimientos.
      const ownPostings = current.id
        ? await db.postings.where('accountId').equals(current.id).toArray()
        : [];
      const ownTx = await db.transactions.bulkGet(ownPostings.map((p) => p.transactionId));
      const disbursed = ownTx.some((t) => t?.kind === 'loan_disbursement');
      name = account?.name ?? '';
      debtType = d?.debtType ?? 'bank_loan';
      creditor = d?.creditor ?? '';
      principal = d?.principal ?? null;
      pending = account ? -account.openingBalance : null;
      pendingTouched = !!account;
      openingDate = account?.openingDate ?? appStatus.today;
      installment = d?.installment || null;
      frequency = (d?.frequency as DebtFrequency) ?? 'monthly';
      nextDueDate = d?.nextDueDate ?? '';
      rate = d?.rateBp !== undefined ? formatBp(d.rateBp).replace(' %', '') : '';
      estimatedEnd = d?.estimatedEnd ?? '';
      disbursementAccountId = '';
      hasDisbursement = disbursed;
      formKey++;
    })();
  }

  function changePrincipal(v: Cents | null) {
    principal = v;
    // Mientras no se toque, el saldo pendiente sigue al valor inicial.
    if (!pendingTouched) pending = v;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    errors = {};
    const rateBp = parsePercentToBp(rate);
    if (rateBp !== null && Number.isNaN(rateBp)) {
      errors = { rateBp: 'Escribe la tasa como un número, por ejemplo 18,5.' };
      return;
    }
    saving = true;
    const input = {
      name,
      debtType,
      creditor,
      principal: principal ?? Number.NaN,
      pending: disbursementAccountId ? (principal ?? Number.NaN) : (pending ?? Number.NaN),
      openingDate,
      frequency,
      ...(installment ? { installment } : {}),
      ...(nextDueDate ? { nextDueDate } : {}),
      ...(rateBp !== null ? { rateBp } : {}),
      ...(estimatedEnd ? { estimatedEnd } : {}),
      ...(!editingId && disbursementAccountId ? { disbursementAccountId } : {}),
    };
    try {
      if (editingId) await updateDebt(editingId, input);
      else await createDebt(input);
      toasts.show('success', editingId ? 'Deuda actualizada.' : 'Deuda registrada.');
      ui.debt = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else {
        console.error(error);
        toasts.show('error', 'No se pudo guardar la deuda. Tus datos no cambiaron.');
      }
    } finally {
      saving = false;
    }
  }
</script>

<Sheet
  open={ui.debt !== null}
  title={editingId ? 'Editar deuda' : 'Nueva deuda o préstamo'}
  onclose={() => (ui.debt = null)}
  testid="debt-form"
>
  {#key formKey}
    <form class="form" onsubmit={save} novalidate>
      <Field label="Tipo" for="db-type" error={errors.debtType}>
        <select id="db-type" class="input" bind:value={debtType}>
          {#each Object.entries(DEBT_TYPE_LABELS) as [value, label] (value)}
            <option {value}>{label}</option>
          {/each}
        </select>
      </Field>
      <Field label="Nombre" for="db-name" error={errors.name}>
        <input
          id="db-name"
          class="input"
          type="text"
          bind:value={name}
          maxlength="40"
          autocomplete="off"
          placeholder="Por ejemplo: Crédito moto"
          aria-invalid={!!errors.name}
        />
      </Field>
      <Field label="Acreedor" for="db-creditor" error={errors.creditor}>
        <input
          id="db-creditor"
          class="input"
          type="text"
          bind:value={creditor}
          maxlength="60"
          autocomplete="off"
          placeholder="Banco o persona a quien le debes"
          aria-invalid={!!errors.creditor}
        />
      </Field>
      <Field label="Valor inicial" for="db-principal" error={errors.principal}>
        <MoneyInput
          id="db-principal"
          value={principal}
          onchange={changePrincipal}
          invalid={!!errors.principal}
          testid="debt-principal"
        />
      </Field>

      {#if !editingId}
        <Field
          label="¿El dinero entró a una de tus cuentas?"
          for="db-disbursement"
          error={errors.disbursementAccountId}
          optional
          hint="Elige la cuenta si el préstamo es nuevo: se registra el desembolso (no cuenta como ingreso)."
        >
          <select id="db-disbursement" class="input" bind:value={disbursementAccountId}>
            <option value="">No, es una deuda que ya tenía</option>
            {#each moneyAccounts as a (a.id)}<option value={a.id}>Sí, en {a.name}</option>{/each}
          </select>
        </Field>
      {/if}

      {#if !disbursementAccountId && !hasDisbursement}
        <Field
          label="Saldo pendiente"
          for="db-pending"
          error={errors.pending}
          hint="Lo que debes hoy. Desde aquí se restan los abonos."
        >
          <MoneyInput
            id="db-pending"
            value={pending}
            onchange={(v) => {
              pending = v;
              pendingTouched = true;
            }}
            invalid={!!errors.pending}
            testid="debt-pending-input"
          />
        </Field>
      {/if}

      <Field
        label="Fecha"
        for="db-date"
        error={errors.openingDate}
        hint="Fecha del desembolso o del saldo pendiente."
      >
        <input
          id="db-date"
          class="input"
          type="date"
          bind:value={openingDate}
          max={appStatus.today}
        />
      </Field>
      <div class="two">
        <Field label="Cuota" for="db-installment" error={errors.installment} optional>
          <MoneyInput
            id="db-installment"
            value={installment}
            onchange={(v) => (installment = v)}
            testid="debt-installment"
          />
        </Field>
        <Field label="Frecuencia" for="db-frequency" error={errors.frequency}>
          <select id="db-frequency" class="input" bind:value={frequency}>
            {#each Object.entries(FREQUENCY_LABELS) as [value, label] (value)}
              <option {value}>{label}</option>
            {/each}
          </select>
        </Field>
      </div>
      <Field label="Próxima fecha de pago" for="db-next" error={errors.nextDueDate} optional>
        <input id="db-next" class="input" type="date" bind:value={nextDueDate} />
      </Field>
      <div class="two">
        <Field label="Tasa E.A. (%)" for="db-rate" error={errors.rateBp} optional>
          <input
            id="db-rate"
            class="input"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            bind:value={rate}
            placeholder="18,5"
          />
        </Field>
        <Field label="Finaliza" for="db-end" error={errors.estimatedEnd} optional>
          <input id="db-end" class="input" type="date" bind:value={estimatedEnd} />
        </Field>
      </div>
      {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
      <div class="form-actions">
        <Button type="submit" full disabled={saving} data-testid="save-debt">
          {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Registrar deuda'}
        </Button>
      </div>
    </form>
  {/key}
</Sheet>

<style>
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }
</style>
