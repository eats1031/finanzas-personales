<script lang="ts">
  import { untrack } from 'svelte';
  import { Archive, ArchiveRestore, Trash2 } from '@lucide/svelte';
  import Sheet from '$ui/components/Sheet.svelte';
  import Field from '$ui/components/Field.svelte';
  import ChipGroup from '$ui/components/ChipGroup.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { db } from '$data/db';
  import {
    createCategory,
    deleteCategory,
    setCategoryArchived,
    updateCategory,
  } from '$data/repositories/categories';
  import { NATURE_LABELS } from '$domain/categories/categories';
  import { ValidationError, type FieldErrors } from '$domain/validation/errors';
  import type { CategoryNature } from '$domain/types';

  let name = $state('');
  let nature = $state('');
  let archived = $state(false);
  let errors = $state<FieldErrors>({});
  let saving = $state(false);
  let confirmDelete = $state(false);
  let formKey = $state(0);

  const current = $derived(ui.category);
  const editingId = $derived(current?.id);

  $effect(() => {
    const c = ui.category;
    if (!c) return;
    untrack(() => prepare(c));
  });

  function prepare(c: { id?: string }) {
    errors = {};
    confirmDelete = false;
    void (async () => {
      const existing = c.id ? await db.categories.get(c.id) : undefined;
      name = existing?.name ?? '';
      nature = existing?.nature ?? '';
      archived = existing?.archived ?? false;
      formKey++;
    })();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!current || saving) return;
    saving = true;
    errors = {};
    const input = {
      name,
      type: current.type,
      ...(nature ? { nature: nature as CategoryNature } : {}),
    };
    try {
      if (editingId) await updateCategory(editingId, input);
      else await createCategory(input);
      toasts.show('success', editingId ? 'Categoría actualizada.' : 'Categoría creada.');
      ui.category = null;
    } catch (error) {
      if (error instanceof ValidationError) errors = error.fields;
      else toasts.show('error', 'No se pudo guardar. Tus datos no cambiaron.');
    } finally {
      saving = false;
    }
  }

  async function act(action: () => Promise<void>, ok: string) {
    try {
      await action();
      toasts.show('success', ok);
      ui.category = null;
    } catch (error) {
      errors = error instanceof ValidationError ? error.fields : { form: 'No se pudo completar.' };
    }
  }
</script>

<Sheet
  open={current !== null}
  title={editingId
    ? 'Editar categoría'
    : `Nueva categoría de ${current?.type === 'income' ? 'ingreso' : 'gasto'}`}
  onclose={() => (ui.category = null)}
  testid="category-form"
>
  {#key formKey}
    <form class="form" onsubmit={save} novalidate>
      <Field label="Nombre" for="cat-name" error={errors.name}>
        <input
          id="cat-name"
          class="input"
          type="text"
          bind:value={name}
          maxlength="30"
          autocomplete="off"
          aria-invalid={!!errors.name}
        />
      </Field>
      <Field
        label="Clasificación"
        for="cat-nature"
        optional
        hint="Sirve para comparar gastos fijos y variables en los reportes."
      >
        <ChipGroup
          id="cat-nature"
          label="Clasificación"
          options={Object.entries(NATURE_LABELS).map(([value, label]) => ({ value, label }))}
          value={nature}
          onchange={(v) => (nature = v)}
          clearable
        />
      </Field>
      {#if errors.form}<p class="form-error" role="alert">{errors.form}</p>{/if}
      <div class="form-actions">
        <Button type="submit" full disabled={saving} data-testid="save-category">
          {editingId ? 'Guardar cambios' : 'Crear categoría'}
        </Button>
        {#if editingId}
          {#if archived}
            <Button
              variant="ghost"
              full
              onclick={() =>
                act(() => setCategoryArchived(editingId, false), 'Categoría reactivada.')}
            >
              <ArchiveRestore size={18} aria-hidden="true" /> Reactivar
            </Button>
          {:else}
            <Button
              variant="ghost"
              full
              onclick={() =>
                act(() => setCategoryArchived(editingId, true), 'Categoría archivada.')}
            >
              <Archive size={18} aria-hidden="true" /> Archivar (se oculta en los formularios)
            </Button>
          {/if}
          <Button
            variant="destructive"
            full
            onclick={() =>
              confirmDelete
                ? act(() => deleteCategory(editingId), 'Categoría eliminada.')
                : (confirmDelete = true)}
          >
            <Trash2 size={18} aria-hidden="true" />
            {confirmDelete ? 'Toca otra vez para eliminar' : 'Eliminar'}
          </Button>
        {/if}
      </div>
    </form>
  {/key}
</Sheet>
