<script lang="ts">
  import { untrack } from 'svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { db } from '$data/db';
  import { createAccount, updateAccount } from '$data/repositories/accounts';
  import { ACCOUNT_PRESETS } from '$domain/accounts/accounts';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { MoneyAccountKind } from '$domain/types';
  import type { Cents } from '$domain/money/money';

  let preset = $state('savings');
  let name = $state('');
  let institution = $state('');
  let openingBalance = $state<Cents | null>(0);
  let openingDate = $state(appStatus.today);
  let isLiquid = $state(true);
  let kind = $state<MoneyAccountKind>('savings');
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let formKey = $state(0);

  const editingId = $derived(ui.account?.id);
  const open = $derived(ui.account !== null);

  // Solo depende de qué hoja se abrió; el resto se lee sin seguimiento para no reiniciar el formulario.
  $effect(() => {
    const current = ui.account;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function prepare(current: { id?: string }) {
    errors = {};
    void (async () => {
      if (current.id) {
        const a = await db.accounts.get(current.id);
        if (!a) {
          ui.account = null;
          return;
        }
        name = a.name;
        kind = a.kind as MoneyAccountKind;
        institution = a.institution ?? '';
        preset =
          ACCOUNT_PRESETS.find(
            (p) => p.kind === a.kind && (p.institution ?? '') === (a.institution ?? ''),
          )?.id ??
          ACCOUNT_PRESETS.find((p) => p.kind === a.kind && !p.institution)?.id ??
          'other';
        openingBalance = a.openingBalance;
        openingDate = a.openingDate;
        isLiquid = a.isLiquid;
      } else {
        preset = 'savings';
        kind = 'savings';
        name = '';
        institution = '';
        openingBalance = 0;
        openingDate = appStatus.today;
        isLiquid = true;
      }
      formKey++;
    })();
  }

  function choosePreset(id: string) {
    const p = ACCOUNT_PRESETS.find((x) => x.id === id);
    if (!p) return;
    preset = id;
    kind = p.kind;
    if (p.institution) {
      institution = p.institution;
      if (!name.trim()) name = p.label;
    }
    isLiquid = p.isLiquid;
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    errors = {};
    if (openingBalance === null) {
      errors = { openingBalance: 'Escribe el saldo inicial (puede ser 0).' };
      return;
    }
    saving = true;
    const input = {
      name,
      kind,
      ...(institution.trim() ? { institution } : {}),
      openingBalance,
      openingDate,
      isLiquid,
    };
    try {
      if (editingId) {
        await updateAccount(editingId, input);
        toasts.show('success', 'Cuenta actualizada.');
      } else {
        await createAccount(input);
        toasts.show('success', 'Cuenta creada.');
      }
      ui.account = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else {
        console.error(error);
        toasts.show('error', 'No se pudo guardar la cuenta. Tus datos no cambiaron.');
      }
    } finally {
      saving = false;
    }
  }
</script>

<Sheet
  {open}
  title={editingId ? 'Editar cuenta' : 'Nueva cuenta'}
  onclose={() => (ui.account = null)}
  testid="account-form"
>
  {#key formKey}
    <form class="form" onsubmit={save} novalidate>
      <Field label="Tipo" for="ac-type" error={errors.kind}>
        <select
          id="ac-type"
          class="input"
          value={preset}
          onchange={(e) => choosePreset(e.currentTarget.value)}
        >
          {#each ACCOUNT_PRESETS as p (p.id)}<option value={p.id}>{p.label}</option>{/each}
        </select>
      </Field>

      <Field label="Nombre" for="ac-name" error={errors.name}>
        <input
          id="ac-name"
          class="input"
          type="text"
          bind:value={name}
          maxlength="40"
          autocomplete="off"
          placeholder="Por ejemplo: Bancolombia nómina"
          aria-invalid={!!errors.name}
        />
      </Field>

      <Field label="Entidad" for="ac-institution" error={errors.institution} optional>
        <input
          id="ac-institution"
          class="input"
          type="text"
          bind:value={institution}
          maxlength="40"
          autocomplete="off"
          placeholder="Banco o billetera"
        />
      </Field>

      <Field
        label="Saldo inicial"
        for="ac-balance"
        error={errors.openingBalance}
        hint="Lo que tenía la cuenta en la fecha inicial. Desde ahí se suman los movimientos."
      >
        <MoneyInput
          id="ac-balance"
          value={openingBalance}
          onchange={(v) => (openingBalance = v)}
          allowNegative
          invalid={!!errors.openingBalance}
          testid="opening-balance"
        />
      </Field>

      <Field label="Fecha del saldo inicial" for="ac-date" error={errors.openingDate}>
        <input
          id="ac-date"
          class="input"
          type="date"
          bind:value={openingDate}
          max={appStatus.today}
          aria-invalid={!!errors.openingDate}
        />
      </Field>

      <label class="switch-row">
        <span>
          <span class="row-title">Cuenta como dinero disponible</span>
          <span class="help">
            Desactívalo para ahorros que no quieres gastar (por ejemplo, un CDT).
          </span>
        </span>
        <input type="checkbox" role="switch" bind:checked={isLiquid} />
      </label>

      {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
      <div class="form-actions">
        <Button type="submit" full disabled={saving} data-testid="save-account">
          {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Crear cuenta'}
        </Button>
      </div>
    </form>
  {/key}
</Sheet>

<style>
  .switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    cursor: pointer;
  }
  .row-title {
    display: block;
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  .help {
    display: block;
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  input[role='switch'] {
    appearance: none;
    flex: none;
    position: relative;
    width: 51px;
    height: 31px;
    margin: 0;
    border-radius: var(--radius-pill);
    background: var(--border);
    transition: background-color var(--dur-fast) var(--ease);
  }
  input[role='switch']::after {
    content: '';
    position: absolute;
    top: 2px;
    left: 2px;
    width: 27px;
    height: 27px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
    transition: transform var(--dur-fast) var(--ease);
  }
  input[role='switch']:checked {
    background: var(--positive);
  }
  input[role='switch']:checked::after {
    transform: translateX(20px);
  }
</style>
