<script lang="ts">
  import { untrack } from 'svelte';
  import { Wallet } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import ChipGroup from '$ui/components/ChipGroup.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import Button from '$ui/components/Button.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import {
    createMovement,
    lastUsedFor,
    loadMovementInput,
    updateMovement,
  } from '$data/repositories/movements';
  import {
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

  const ledger = ledgerQuery();

  let kind = $state<MovementKind>('expense');
  let amount = $state<Cents | null>(null);
  let date = $state(appStatus.today);
  let description = $state('');
  let notes = $state('');
  let showNotes = $state(false);
  let accountId = $state('');
  let toAccountId = $state('');
  let categoryId = $state('');
  let paymentMethod = $state<string>('');
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let ready = $state(false);
  let formKey = $state(0);

  const sheet = $derived(ui.movement);
  const editing = $derived(sheet?.mode === 'edit');
  const open = $derived(sheet !== null);

  const accounts = $derived(
    ($ledger?.accounts ?? []).filter((a) => a.status === 'active' && !isLiability(a.kind)),
  );
  const categories = $derived(
    kind === 'income' || kind === 'expense'
      ? selectableCategories($ledger?.categories ?? [], kind)
      : [],
  );

  const title = $derived(
    !sheet
      ? ''
      : sheet.mode === 'edit'
        ? `Editar ${MOVEMENT_KIND_LABELS[kind].toLowerCase()}`
        : sheet.mode === 'duplicate'
          ? 'Duplicar movimiento'
          : `Registrar ${MOVEMENT_KIND_LABELS[kind].toLowerCase()}`,
  );

  // Prepara el formulario cada vez que se abre.
  $effect(() => {
    const current = sheet;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function prepare(current: NonNullable<typeof sheet>) {
    ready = false;
    errors = {};
    void (async () => {
      let input: Partial<MovementInput>;
      if (current.mode === 'create') {
        input = { kind: current.kind, ...(await lastUsedFor(current.kind)) };
        if (current.accountId) input.accountId = current.accountId;
      } else {
        const loaded = await loadMovementInput(current.id);
        if (!loaded) {
          toasts.show('error', 'Ese movimiento ya no existe.');
          ui.movement = null;
          return;
        }
        input = current.mode === 'duplicate' ? { ...loaded, date: appStatus.today } : loaded;
      }
      kind = input.kind ?? 'expense';
      amount = current.mode === 'create' ? null : (input.amount ?? null);
      date = input.date ?? appStatus.today;
      description = current.mode === 'create' ? '' : (input.description ?? '');
      notes = input.notes ?? '';
      showNotes = !!input.notes;
      accountId = input.accountId ?? '';
      toAccountId = input.toAccountId ?? '';
      categoryId = input.categoryId ?? '';
      paymentMethod = input.paymentMethod ?? '';
      formKey++;
      ready = true;
    })();
  }

  // Si la cuenta propuesta ya no existe o está archivada, se elige la primera activa.
  $effect(() => {
    if (!ready || !accounts.length) return;
    if (!accounts.some((a) => a.id === accountId)) accountId = accounts[0]!.id;
    if (kind === 'transfer' && (!toAccountId || toAccountId === accountId)) {
      toAccountId = accounts.find((a) => a.id !== accountId)?.id ?? '';
    }
  });

  function changeKind(next: string) {
    kind = next as MovementKind;
    categoryId = '';
    errors = {};
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!sheet || saving) return;
    saving = true;
    errors = {};
    const input: MovementInput = {
      kind,
      date,
      amount: amount ?? Number.NaN,
      description,
      accountId,
      ...(notes.trim() ? { notes } : {}),
      ...(kind === 'transfer' ? { toAccountId } : {}),
      ...(kind === 'income' || kind === 'expense' ? { categoryId } : {}),
      ...(kind === 'expense' && paymentMethod
        ? { paymentMethod: paymentMethod as PaymentMethod }
        : {}),
    };
    if (amount === null) {
      errors = { amount: 'Escribe el valor.' };
      saving = false;
      return;
    }
    try {
      if (sheet.mode === 'edit') {
        await updateMovement(sheet.id, input);
        toasts.show('success', 'Cambios guardados.');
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

  const kindOptions = [
    { value: 'expense', label: 'Gasto' },
    { value: 'income', label: 'Ingreso' },
    { value: 'transfer', label: 'Transferencia' },
  ];
  const methodOptions = Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label }));
</script>

<Sheet {open} {title} onclose={() => (ui.movement = null)} testid="movement-form">
  {#if !ready}
    <p class="loading">Cargando…</p>
  {:else if !accounts.length}
    <EmptyState
      icon={Wallet}
      title="Primero crea una cuenta"
      text="Los movimientos salen o entran de una cuenta: ahorros, efectivo, Nequi…"
    >
      <Button onclick={() => ui.newAccount()}>Crear cuenta</Button>
    </EmptyState>
  {:else}
    {#key formKey}
      <form class="form" onsubmit={save} novalidate>
        {#if kind !== 'adjustment'}
          <SegmentedControl
            options={kindOptions}
            value={kind}
            label="Tipo de movimiento"
            onchange={changeKind}
          />
        {/if}

        <Field label="Valor" for="mv-amount" error={errors.amount}>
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

        {#if kind === 'income' || kind === 'expense'}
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

        {#if kind === 'transfer' && accounts.length < 2}
          <p class="form-error" role="alert">
            Necesitas al menos dos cuentas activas para transferir.
          </p>
        {/if}

        {#if kind === 'transfer'}
          <Field label="Desde" for="mv-account" error={errors.accountId}>
            <select
              id="mv-account"
              class="input"
              bind:value={accountId}
              aria-invalid={!!errors.accountId}
            >
              {#each accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
            </select>
          </Field>
          <Field label="Hacia" for="mv-to" error={errors.toAccountId}>
            <select
              id="mv-to"
              class="input"
              bind:value={toAccountId}
              aria-invalid={!!errors.toAccountId}
            >
              {#each accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
            </select>
          </Field>
        {:else}
          <Field
            label={kind === 'income' ? 'Cuenta de destino' : 'Cuenta'}
            for="mv-account"
            error={errors.accountId}
          >
            <select
              id="mv-account"
              class="input"
              bind:value={accountId}
              aria-invalid={!!errors.accountId}
            >
              {#each accounts as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
            </select>
          </Field>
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
            placeholder={kind === 'transfer'
              ? 'Transferencia'
              : kind === 'adjustment'
                ? 'Ajuste de saldo'
                : (categories.find((c) => c.id === categoryId)?.name ?? 'Por ejemplo: Mercado')}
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

        {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}

        <div class="form-actions">
          <Button
            type="submit"
            full
            disabled={saving || (kind === 'transfer' && accounts.length < 2)}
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
</style>
