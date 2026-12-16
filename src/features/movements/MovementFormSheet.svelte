<script lang="ts">
  import { untrack } from 'svelte';
  import { Wallet } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Money from '$ui/components/Money.svelte';
  import ChipGroup from '$ui/components/ChipGroup.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import Button from '$ui/components/Button.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery, accountRows, firstValue, type LedgerData } from '$stores/ledger';
  import {
    createMovement,
    lastUsedFor,
    loadMovementInput,
    updateMovement,
  } from '$data/repositories/movements';
  import {
    CARD_CHARGE_KINDS,
    MAX_INSTALLMENTS,
    MOVEMENT_KIND_LABELS,
    PAYMENT_METHODS,
    maxDate,
    MIN_DATE,
    type MovementInput,
    type MovementKind,
    type PaymentMethod,
  } from '$domain/operations/movements';
  import { selectableCategories } from '$domain/categories/categories';
  import { isLiability } from '$domain/types';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Cents } from '$domain/money/money';
  import type { Frequency } from '$domain/types';
  import { FREQUENCY_TEXT, isRecurringKind } from '$domain/recurrences/recurrences';
  import { createMovementWithRepeat } from '$data/repositories/recurrences';

  const ledger = ledgerQuery();
  const REPEAT_OPTIONS = ['weekly', 'biweekly', 'semimonthly', 'monthly', 'yearly'] as const;

  let kind = $state<MovementKind>('expense');
  let amount = $state<Cents | null>(null);
  let interest = $state<Cents | null>(null);
  let extraPayment = $state(false);
  let installments = $state(1);
  let date = $state(appStatus.today);
  let description = $state('');
  let notes = $state('');
  let showNotes = $state(false);
  let accountId = $state('');
  let toAccountId = $state('');
  let categoryId = $state('');
  let paymentMethod = $state<string>('');
  /** Fase 4: '' = no se repite; si no, la frecuencia del programado que se crea. */
  let repeat = $state<'' | Frequency>('');
  let repeatAuto = $state(false);
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let ready = $state(false);
  let formKey = $state(0);

  const sheet = $derived(ui.movement);
  const editing = $derived(sheet?.mode === 'edit');
  const canRepeat = $derived(
    !!sheet && sheet.mode !== 'edit' && isRecurringKind(kind) && Number(installments) <= 1,
  );
  const open = $derived(sheet !== null);

  const active = $derived(($ledger?.accounts ?? []).filter((a) => a.status === 'active'));
  const money = $derived(active.filter((a) => !isLiability(a.kind)));
  const cards = $derived(active.filter((a) => a.kind === 'credit_card'));
  const loans = $derived(active.filter((a) => a.kind === 'loan'));
  const balances = $derived(
    $ledger
      ? new Map(accountRows($ledger, appStatus.today).map((a) => [a.id, a.balance]))
      : new Map<string, number>(),
  );

  const usesCard = $derived(CARD_CHARGE_KINDS.has(kind) || kind === 'card_advance');
  /** Cuentas válidas para el origen y el destino de cada tipo. */
  const fromOptions = $derived(
    usesCard
      ? cards
      : kind === 'loan_disbursement'
        ? loans
        : kind === 'adjustment'
          ? active
          : money,
  );
  const toOptions = $derived(
    kind === 'card_payment' ? cards : kind === 'debt_payment' ? loans : money,
  );
  const hasTo = $derived(
    ['transfer', 'card_advance', 'card_payment', 'debt_payment', 'loan_disbursement'].includes(
      kind,
    ),
  );
  const categoryType = $derived<'income' | 'expense' | null>(
    kind === 'income'
      ? 'income'
      : kind === 'expense' || CARD_CHARGE_KINDS.has(kind)
        ? 'expense'
        : null,
  );
  const categories = $derived(
    categoryType ? selectableCategories($ledger?.categories ?? [], categoryType) : [],
  );
  const expenseCategories = $derived(selectableCategories($ledger?.categories ?? [], 'expense'));

  const missing = $derived.by((): 'money' | 'card' | 'loan' | null => {
    if (!ready || !$ledger) return null;
    if (usesCard && !cards.length) return 'card';
    if (kind === 'card_payment' && !cards.length) return 'card';
    if ((kind === 'debt_payment' || kind === 'loan_disbursement') && !loans.length) return 'loan';
    if (kind !== 'adjustment' && !usesCard && kind !== 'loan_disbursement' && !money.length)
      return 'money';
    if ((kind === 'card_advance' || kind === 'loan_disbursement') && !money.length) return 'money';
    return null;
  });

  const title = $derived(
    !sheet
      ? ''
      : sheet.mode === 'edit'
        ? `Editar ${MOVEMENT_KIND_LABELS[kind].toLowerCase()}`
        : sheet.mode === 'duplicate'
          ? 'Duplicar movimiento'
          : `Registrar ${MOVEMENT_KIND_LABELS[kind].toLowerCase()}`,
  );

  $effect(() => {
    const current = sheet;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function systemCategory(key: string, data: LedgerData | undefined): string {
    return (data?.categories ?? []).find((c) => c.systemKey === key && !c.archived)?.id ?? '';
  }

  function defaultCategory(k: MovementKind, data: LedgerData | undefined = $ledger): string {
    if (k === 'interest' || k === 'debt_payment') return systemCategory('expense.interest', data);
    if (k === 'fee') return systemCategory('expense.card_fee', data);
    return '';
  }

  function prepare(current: NonNullable<typeof sheet>) {
    ready = false;
    errors = {};
    void (async () => {
      const data = $ledger ?? (await firstValue(ledger));
      let input: Partial<MovementInput>;
      if (current.mode === 'create') {
        input = { kind: current.kind, ...(await lastUsedFor(current.kind)) };
        if (current.accountId) input.accountId = current.accountId;
        if (current.toAccountId) input.toAccountId = current.toAccountId;
      } else {
        const loaded = await loadMovementInput(current.id);
        if (!loaded) {
          toasts.show('error', 'Ese movimiento ya no existe.');
          ui.movement = null;
          return;
        }
        input = current.mode === 'duplicate' ? { ...loaded, date: appStatus.today } : loaded;
      }
      const isNew = current.mode === 'create';
      kind = input.kind ?? 'expense';
      amount = isNew ? null : (input.amount ?? null);
      interest = isNew ? null : (input.interest ?? null);
      extraPayment = isNew ? false : !!input.extraPayment;
      installments = input.installments ?? 1;
      date = input.date ?? appStatus.today;
      description = isNew ? '' : (input.description ?? '');
      notes = input.notes ?? '';
      showNotes = !!input.notes;
      accountId = input.accountId ?? '';
      toAccountId = input.toAccountId ?? '';
      categoryId = input.categoryId || defaultCategory(kind, data);
      paymentMethod = input.paymentMethod ?? '';
      repeat = '';
      repeatAuto = false;
      formKey++;
      ready = true;
    })();
  }

  // Si la cuenta propuesta no sirve para este tipo, se elige la primera válida.
  $effect(() => {
    if (!ready) return;
    if (fromOptions.length && !fromOptions.some((a) => a.id === accountId)) {
      accountId = fromOptions[0]!.id;
    }
    if (
      hasTo &&
      toOptions.length &&
      (!toOptions.some((a) => a.id === toAccountId) || toAccountId === accountId)
    ) {
      toAccountId = toOptions.find((a) => a.id !== accountId)?.id ?? '';
    }
  });

  function changeKind(next: string) {
    kind = next as MovementKind;
    categoryId = defaultCategory(kind);
    errors = {};
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!sheet || saving) return;
    errors = {};
    if (amount === null) {
      errors = { amount: 'Escribe el valor.' };
      return;
    }
    saving = true;
    const interestValue = kind === 'debt_payment' ? (interest ?? 0) : 0;
    const input: MovementInput = {
      kind,
      date,
      amount,
      description,
      accountId,
      ...(notes.trim() ? { notes } : {}),
      ...(hasTo ? { toAccountId } : {}),
      ...(categoryType ? { categoryId } : {}),
      ...(kind === 'debt_payment' && interestValue > 0
        ? { interest: interestValue, categoryId }
        : {}),
      ...(kind === 'debt_payment' && extraPayment ? { extraPayment: true } : {}),
      ...(kind === 'expense' && paymentMethod
        ? { paymentMethod: paymentMethod as PaymentMethod }
        : {}),
      ...(kind === 'card_purchase' ? { installments: Number(installments) } : {}),
    };
    try {
      if (sheet.mode === 'edit') {
        await updateMovement(sheet.id, input);
        toasts.show('success', 'Cambios guardados.');
      } else if (canRepeat && repeat) {
        await createMovementWithRepeat(input, { frequency: repeat, autoConfirm: repeatAuto });
        toasts.show('success', `${MOVEMENT_KIND_LABELS[kind]} registrado y programado.`);
      } else {
        await createMovement(input);
        toasts.show('success', `${MOVEMENT_KIND_LABELS[kind]} registrado.`);
      }
      ui.movement = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else {
        console.error(error);
        toasts.show('error', 'No se pudo guardar. Tus datos no cambiaron.');
      }
    } finally {
      saving = false;
    }
  }

  const basicKinds = [
    { value: 'expense', label: 'Gasto' },
    { value: 'income', label: 'Ingreso' },
    { value: 'transfer', label: 'Transferencia' },
  ];
  const chargeKinds = [
    { value: 'interest', label: 'Intereses' },
    { value: 'fee', label: 'Cuota de manejo u otro' },
  ];
  const methodOptions = Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label }));
  const installmentOptions = Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1);

  const fromLabel = $derived(
    usesCard
      ? 'Tarjeta'
      : kind === 'loan_disbursement'
        ? 'Préstamo'
        : kind === 'income'
          ? 'Cuenta de destino'
          : hasTo
            ? 'Desde'
            : 'Cuenta',
  );
  const toLabel = $derived(
    kind === 'card_payment' ? 'Tarjeta que pagas' : kind === 'debt_payment' ? 'Deuda' : 'Hacia',
  );
  const amountLabel = $derived(
    kind === 'debt_payment'
      ? 'Capital (lo que baja la deuda)'
      : kind === 'adjustment'
        ? 'Ajuste'
        : 'Valor',
  );
  const debtOf = (id: string) => -(balances.get(id) ?? 0);
  const MISSING = {
    money: [
      'Primero crea una cuenta',
      'Los movimientos salen o entran de una cuenta: ahorros, efectivo, Nequi…',
    ],
    card: ['Primero registra una tarjeta', 'Agrégala en Cuentas → Tarjetas.'],
    loan: ['Primero registra una deuda', 'Agrégala en Cuentas → Deudas.'],
  } as const;
</script>

<Sheet {open} {title} onclose={() => (ui.movement = null)} testid="movement-form">
  {#if !ready || !$ledger}
    <p class="loading">Cargando…</p>
  {:else if missing}
    <EmptyState icon={Wallet} title={MISSING[missing][0]} text={MISSING[missing][1]}>
      {#if missing === 'money'}
        <Button onclick={() => ui.newAccount()}>Crear cuenta</Button>
      {:else if missing === 'card'}
        <Button onclick={() => ui.newCard()}>Agregar tarjeta</Button>
      {:else}
        <Button onclick={() => ui.newDebt()}>Agregar deuda</Button>
      {/if}
    </EmptyState>
  {:else}
    {#key formKey}
      <form class="form" onsubmit={save} novalidate>
        {#if ['expense', 'income', 'transfer'].includes(kind)}
          <SegmentedControl
            options={basicKinds}
            value={kind}
            label="Tipo de movimiento"
            onchange={changeKind}
          />
        {:else if kind === 'interest' || kind === 'fee'}
          <SegmentedControl
            options={chargeKinds}
            value={kind}
            label="Tipo de cargo"
            onchange={changeKind}
          />
        {/if}

        <Field label={amountLabel} for="mv-amount" error={errors.amount}>
          <MoneyInput
            id="mv-amount"
            value={amount}
            onchange={(v) => (amount = v)}
            size="large"
            allowNegative={kind === 'adjustment'}
            invalid={!!errors.amount}
            describedBy={errors.amount ? 'mv-amount-error' : undefined}
            autofocus={!editing}
            testid="amount-input"
          />
        </Field>

        {#if kind === 'transfer' && money.length < 2}
          <p class="form-error" role="alert">
            Necesitas al menos dos cuentas activas para transferir.
          </p>
        {/if}

        {#if categoryType}
          <Field label="Categoría" for="mv-category" error={errors.categoryId}>
            <ChipGroup
              id="mv-category"
              label="Categoría"
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              value={categoryId}
              onchange={(v) => (categoryId = v)}
              invalid={!!errors.categoryId}
            />
          </Field>
        {/if}

        <Field label={fromLabel} for="mv-account" error={errors.accountId}>
          <select
            id="mv-account"
            class="input"
            bind:value={accountId}
            aria-invalid={!!errors.accountId}
          >
            {#each fromOptions as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
          </select>
        </Field>

        {#if hasTo}
          <Field
            label={toLabel}
            for="mv-to"
            error={errors.toAccountId}
            hint={kind === 'card_advance'
              ? 'El avance sube la deuda de la tarjeta; no cuenta como ingreso.'
              : undefined}
          >
            <select
              id="mv-to"
              class="input"
              bind:value={toAccountId}
              aria-invalid={!!errors.toAccountId}
            >
              {#each toOptions as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
            </select>
          </Field>
          {#if (kind === 'card_payment' || kind === 'debt_payment') && toAccountId}
            <p class="hint" data-testid="current-debt">
              Deuda actual: <Money value={debtOf(toAccountId)} size="small" />. El pago no cuenta
              como gasto{kind === 'debt_payment' ? '; solo los intereses' : ''}.
            </p>
          {/if}
        {/if}

        {#if kind === 'card_purchase'}
          <Field
            label="Cuotas"
            for="mv-installments"
            error={errors.installments}
            hint="La deuda completa se registra hoy; las cuotas solo reparten el pago."
          >
            <select id="mv-installments" class="input" bind:value={installments}>
              {#each installmentOptions as n (n)}
                <option value={n}>{n === 1 ? '1 cuota (sin diferir)' : `${n} cuotas`}</option>
              {/each}
            </select>
          </Field>
        {/if}

        {#if kind === 'debt_payment'}
          <Field
            label="Intereses incluidos en el pago"
            for="mv-interest"
            error={errors.interest}
            optional
          >
            <MoneyInput
              id="mv-interest"
              value={interest}
              onchange={(v) => (interest = v)}
              testid="interest-input"
            />
          </Field>
          {#if (interest ?? 0) > 0}
            <Field
              label="Categoría de los intereses"
              for="mv-interest-cat"
              error={errors.categoryId}
            >
              <select id="mv-interest-cat" class="input" bind:value={categoryId}>
                {#each expenseCategories as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
              </select>
            </Field>
          {/if}
          <label class="check">
            <input type="checkbox" bind:checked={extraPayment} />
            Es un abono extraordinario (fuera de la cuota)
          </label>
        {/if}

        {#if kind === 'expense'}
          <Field label="Medio de pago" for="mv-method" optional>
            <ChipGroup
              id="mv-method"
              label="Medio de pago"
              options={methodOptions}
              value={paymentMethod}
              onchange={(v) => (paymentMethod = v)}
              clearable
            />
          </Field>
        {/if}

        <Field
          label="Fecha"
          for="mv-date"
          error={errors.date}
          hint={date > appStatus.today
            ? 'Fecha futura: no afectará el saldo hasta ese día.'
            : undefined}
        >
          <input
            id="mv-date"
            class="input"
            type="date"
            bind:value={date}
            min={MIN_DATE}
            max={maxDate(appStatus.today)}
            required
            aria-invalid={!!errors.date}
          />
        </Field>

        <Field label="Descripción" for="mv-description" error={errors.description} optional>
          <input
            id="mv-description"
            class="input"
            type="text"
            bind:value={description}
            maxlength="80"
            autocomplete="off"
            placeholder={categories.find((c) => c.id === categoryId)?.name ??
              MOVEMENT_KIND_LABELS[kind]}
          />
        </Field>

        {#if showNotes}
          <Field label="Observaciones" for="mv-notes" error={errors.notes} optional>
            <textarea id="mv-notes" class="input" bind:value={notes} maxlength="500"></textarea>
          </Field>
        {:else}
          <button type="button" class="link" onclick={() => (showNotes = true)}>
            + Agregar observaciones
          </button>
        {/if}

        {#if canRepeat}
          <Field
            label="Repetir"
            for="mv-repeat"
            error={errors.frequency}
            optional
            hint={repeat
              ? 'Las próximas fechas quedan programadas: no cambian tus saldos hasta registrarlas.'
              : undefined}
          >
            <select id="mv-repeat" class="input" bind:value={repeat} data-testid="repeat-select">
              <option value="">No se repite</option>
              {#each REPEAT_OPTIONS as f (f)}<option value={f}>{FREQUENCY_TEXT[f]}</option>{/each}
            </select>
          </Field>
          {#if repeat}
            <label class="check">
              <input type="checkbox" bind:checked={repeatAuto} />
              Registrar las próximas solo, sin pedir confirmación
            </label>
          {/if}
        {/if}

        {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}

        <div class="form-actions">
          <Button
            type="submit"
            full
            disabled={saving || (kind === 'transfer' && money.length < 2)}
            data-testid="save-movement"
          >
            {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Guardar'}
          </Button>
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
  .link {
    align-self: flex-start;
    min-height: var(--touch);
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--info);
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  .hint {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px;
    margin-top: calc(-1 * var(--space-2));
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .check {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--touch);
    font-size: var(--fs-secondary);
  }
  .check input {
    width: 22px;
    height: 22px;
    accent-color: var(--positive);
  }
</style>
