<script lang="ts">
  import { untrack } from 'svelte';
  import { ShieldCheck } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { db } from '$data/db';
  import { createCard, updateCard } from '$data/repositories/cards';
  import { formatBp, parsePercentToBp } from '$domain/cards/cards';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Cents } from '$domain/money/money';

  let name = $state('');
  let institution = $state('');
  let creditLimit = $state<Cents | null>(null);
  let currentDebt = $state<Cents | null>(0);
  let openingDate = $state(appStatus.today);
  let statementDay = $state(15);
  let dueDay = $state(5);
  let last4 = $state('');
  let rate = $state('');
  let handlingFee = $state<Cents | null>(null);
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let formKey = $state(0);

  const editingId = $derived(ui.card?.id);
  const days = Array.from({ length: 31 }, (_, i) => i + 1);

  $effect(() => {
    const current = ui.card;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function prepare(current: { id?: string }) {
    errors = {};
    void (async () => {
      const account = current.id ? await db.accounts.get(current.id) : undefined;
      const details = current.id ? await db.cardDetails.get(current.id) : undefined;
      name = account?.name ?? '';
      institution = account?.institution ?? '';
      creditLimit = details?.creditLimit ?? null;
      currentDebt = account ? -account.openingBalance : 0;
      openingDate = account?.openingDate ?? appStatus.today;
      statementDay = details?.statementDay ?? 15;
      dueDay = details?.dueDay ?? 5;
      last4 = details?.last4 ?? '';
      rate = details?.rateBp !== undefined ? formatBp(details.rateBp).replace(' %', '') : '';
      handlingFee = details?.handlingFee ?? null;
      formKey++;
    })();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    errors = {};
    const rateBp = parsePercentToBp(rate);
    if (rateBp !== null && Number.isNaN(rateBp)) {
      errors = { rateBp: 'Escribe la tasa como un número, por ejemplo 25,5.' };
      return;
    }
    saving = true;
    const input = {
      name,
      ...(institution.trim() ? { institution } : {}),
      creditLimit: creditLimit ?? Number.NaN,
      currentDebt: currentDebt ?? Number.NaN,
      openingDate,
      statementDay: Number(statementDay),
      dueDay: Number(dueDay),
      ...(last4.trim() ? { last4 } : {}),
      ...(rateBp !== null ? { rateBp } : {}),
      ...(handlingFee ? { handlingFee } : {}),
    };
    try {
      if (editingId) await updateCard(editingId, input);
      else await createCard(input);
      toasts.show('success', editingId ? 'Tarjeta actualizada.' : 'Tarjeta agregada.');
      ui.card = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else {
        console.error(error);
        toasts.show('error', 'No se pudo guardar la tarjeta. Tus datos no cambiaron.');
      }
    } finally {
      saving = false;
    }
  }
</script>

<Sheet
  open={ui.card !== null}
  title={editingId ? 'Editar tarjeta' : 'Nueva tarjeta de crédito'}
  onclose={() => (ui.card = null)}
  testid="card-form"
>
  {#key formKey}
    <form class="form" onsubmit={save} novalidate>
      <Field label="Nombre" for="cd-name" error={errors.name}>
        <input
          id="cd-name"
          class="input"
          type="text"
          bind:value={name}
          maxlength="40"
          autocomplete="off"
          placeholder="Por ejemplo: Visa Bancolombia"
          aria-invalid={!!errors.name}
        />
      </Field>
      <Field label="Entidad financiera" for="cd-institution" error={errors.institution} optional>
        <input
          id="cd-institution"
          class="input"
          type="text"
          bind:value={institution}
          maxlength="40"
          autocomplete="off"
        />
      </Field>
      <Field label="Cupo total" for="cd-limit" error={errors.creditLimit}>
        <MoneyInput
          id="cd-limit"
          value={creditLimit}
          onchange={(v) => (creditLimit = v)}
          invalid={!!errors.creditLimit}
          testid="credit-limit"
        />
      </Field>
      <Field
        label="Deuda actual"
        for="cd-debt"
        error={errors.currentDebt}
        hint="Lo que debes hoy en esta tarjeta (0 si está al día). Desde aquí se suman compras y pagos."
      >
        <MoneyInput
          id="cd-debt"
          value={currentDebt}
          onchange={(v) => (currentDebt = v)}
          invalid={!!errors.currentDebt}
          testid="current-debt-input"
        />
      </Field>
      <div class="two">
        <Field label="Día de corte" for="cd-statement" error={errors.statementDay}>
          <select id="cd-statement" class="input" bind:value={statementDay}>
            {#each days as d (d)}<option value={d}>{d}</option>{/each}
          </select>
        </Field>
        <Field label="Día límite de pago" for="cd-due" error={errors.dueDay}>
          <select id="cd-due" class="input" bind:value={dueDay}>
            {#each days as d (d)}<option value={d}>{d}</option>{/each}
          </select>
        </Field>
      </div>
      <Field label="Fecha de la deuda actual" for="cd-date" error={errors.openingDate}>
        <input
          id="cd-date"
          class="input"
          type="date"
          bind:value={openingDate}
          max={appStatus.today}
        />
      </Field>
      <Field
        label="Últimos 4 dígitos"
        for="cd-last4"
        error={errors.last4}
        optional
        hint="Solo para reconocerla. Nunca escribas el número completo ni el CVV."
      >
        <input
          id="cd-last4"
          class="input"
          type="text"
          inputmode="numeric"
          maxlength="4"
          autocomplete="off"
          bind:value={last4}
          aria-invalid={!!errors.last4}
        />
      </Field>
      <div class="two">
        <Field label="Tasa E.A. (%)" for="cd-rate" error={errors.rateBp} optional>
          <input
            id="cd-rate"
            class="input"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            bind:value={rate}
            placeholder="25,5"
          />
        </Field>
        <Field label="Cuota de manejo" for="cd-fee" error={errors.handlingFee} optional>
          <MoneyInput id="cd-fee" value={handlingFee} onchange={(v) => (handlingFee = v)} />
        </Field>
      </div>
      <p class="note">
        <ShieldCheck size={16} aria-hidden="true" /> La tasa y la cuota de manejo son informativas: los
        intereses y cargos se registran con el valor de tu extracto.
      </p>
      {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
      <div class="form-actions">
        <Button type="submit" full disabled={saving} data-testid="save-card">
          {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Agregar tarjeta'}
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
  .note {
    display: flex;
    gap: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .note :global(svg) {
    flex: none;
    margin-top: 2px;
  }
</style>
