<script lang="ts">
  import { untrack } from 'svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import MoneyInput from '$ui/components/MoneyInput.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { db } from '$data/db';
  import { createGoal, updateGoal } from '$data/repositories/goals';
  import { isLiability } from '$domain/types';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { Cents } from '$domain/money/money';

  const ledger = ledgerQuery();

  let name = $state('');
  let target = $state<Cents | null>(null);
  let deadline = $state('');
  let accountId = $state('');
  let description = $state('');
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let formKey = $state(0);

  const editingId = $derived(ui.goal?.id);
  const accounts = $derived(
    ($ledger?.accounts ?? []).filter((a) => a.status === 'active' && !isLiability(a.kind)),
  );
  const chosen = $derived(accounts.find((a) => a.id === accountId));

  $effect(() => {
    const current = ui.goal;
    if (!current) return;
    untrack(() => prepare(current));
  });

  function prepare(current: { id?: string }) {
    errors = {};
    void (async () => {
      const g = current.id ? await db.goals.get(current.id) : undefined;
      name = g?.name ?? '';
      target = g?.target ?? null;
      deadline = g?.deadline ?? '';
      accountId = g?.accountId ?? '';
      description = g?.description ?? '';
      formKey++;
    })();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (saving) return;
    errors = {};
    saving = true;
    const input = {
      name,
      target: target ?? Number.NaN,
      ...(deadline ? { deadline } : {}),
      ...(accountId ? { accountId } : {}),
      ...(description.trim() ? { description } : {}),
    };
    try {
      if (editingId) await updateGoal(editingId, input);
      else await createGoal(input);
      toasts.show('success', editingId ? 'Meta actualizada.' : 'Meta creada.');
      ui.goal = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else toasts.show('error', 'No se pudo guardar la meta.');
    } finally {
      saving = false;
    }
  }
</script>

<Sheet
  open={ui.goal !== null}
  title={editingId ? 'Editar meta' : 'Nueva meta de ahorro'}
  onclose={() => (ui.goal = null)}
  testid="goal-form"
>
  {#key formKey}
    <form class="form" onsubmit={save} novalidate>
      <Field label="Nombre" for="gl-name" error={errors.name}>
        <input
          id="gl-name"
          class="input"
          type="text"
          bind:value={name}
          maxlength="40"
          autocomplete="off"
          placeholder="Fondo de emergencia, viaje, estudios…"
          aria-invalid={!!errors.name}
        />
      </Field>
      <Field label="Valor objetivo" for="gl-target" error={errors.target}>
        <MoneyInput
          id="gl-target"
          value={target}
          onchange={(v) => (target = v)}
          size="large"
          invalid={!!errors.target}
          testid="goal-target"
        />
      </Field>
      <Field label="Fecha límite" for="gl-deadline" error={errors.deadline} optional>
        <input id="gl-deadline" class="input" type="date" bind:value={deadline} />
      </Field>
      <Field
        label="¿Dónde guardas este dinero?"
        for="gl-account"
        error={errors.accountId}
        hint={chosen
          ? chosen.isLiquid
            ? 'Esa cuenta cuenta como dinero disponible. Si es solo para la meta, márcala como no disponible en Cuentas.'
            : 'Los aportes pueden ser transferencias reales a esa cuenta.'
          : 'Sin cuenta propia, los aportes solo apartan dinero: se descuentan del dinero disponible.'}
      >
        <select id="gl-account" class="input" bind:value={accountId}>
          <option value="">En mis cuentas (solo apartar)</option>
          {#each accounts as a (a.id)}<option value={a.id}>
              En una cuenta propia: {a.name}
            </option>{/each}
        </select>
      </Field>
      <Field label="Descripción" for="gl-description" error={errors.description} optional>
        <textarea
          id="gl-description"
          class="input"
          rows="2"
          maxlength="200"
          bind:value={description}></textarea>
      </Field>
      {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
      <div class="form-actions">
        <Button type="submit" full disabled={saving} data-testid="save-goal">
          {saving ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Crear meta'}
        </Button>
      </div>
    </form>
  {/key}
</Sheet>
