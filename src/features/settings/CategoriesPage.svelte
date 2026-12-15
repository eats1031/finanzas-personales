<script lang="ts">
  import { ArrowLeft, ChevronRight, Plus } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
  import SegmentedControl from '$ui/components/SegmentedControl.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import Button from '$ui/components/Button.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { ui } from '$stores/ui.svelte';
  import { NATURE_LABELS } from '$domain/categories/categories';
  import { href } from '$app/routes';

  const ledger = ledgerQuery();
  let type = $state<'income' | 'expense'>('expense');

  const usage = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const p of $ledger?.postings ?? []) {
      if (p.categoryId) counts[p.categoryId] = (counts[p.categoryId] ?? 0) + 1;
    }
    return counts;
  });
  const list = $derived(($ledger?.categories ?? []).filter((c) => c.type === type));
  const active = $derived(list.filter((c) => !c.archived));
  const archived = $derived(list.filter((c) => c.archived));
</script>

<header class="top">
  <IconButton label="Volver a configuración" href={href('/ajustes')}>
    <ArrowLeft size={22} />
  </IconButton>
</header>
<PageHeader title="Categorías" />

<div class="stack">
  <SegmentedControl
    options={[
      { value: 'expense', label: 'Gastos' },
      { value: 'income', label: 'Ingresos' },
    ]}
    value={type}
    label="Tipo de categoría"
    onchange={(v) => (type = v as 'income' | 'expense')}
  />

  <Card padded={false}>
    <ul class="list" data-testid="category-list">
      {#each active as c (c.id)}
        <li>
          <button type="button" class="row" onclick={() => ui.editCategory(c.id, type)}>
            <span class="text">
              <span class="name">{c.name}</span>
              <span class="sub">
                {c.nature ? NATURE_LABELS[c.nature] : 'Sin clasificar'} · {usage[c.id] ?? 0} movimiento(s)
              </span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </li>
      {/each}
    </ul>
  </Card>

  <Button variant="secondary" full onclick={() => ui.newCategory(type)}>
    <Plus size={18} aria-hidden="true" /> Nueva categoría de {type === 'income'
      ? 'ingreso'
      : 'gasto'}
  </Button>

  {#if archived.length}
    <Card title="Archivadas" padded={false}>
      <ul class="list">
        {#each archived as c (c.id)}
          <li>
            <button type="button" class="row muted" onclick={() => ui.editCategory(c.id, type)}>
              <span class="text"><span class="name">{c.name}</span></span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
        {/each}
      </ul>
    </Card>
  {/if}
</div>

<style>
  .top {
    margin: 0 0 var(--space-1) -10px;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0 var(--space-5);
  }
  .list li + li {
    border-top: 1px solid var(--border);
  }
  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 56px;
    border: 0;
    background: transparent;
    color: var(--text);
    text-align: left;
  }
  .row > :global(svg) {
    color: var(--text-2);
  }
  .muted {
    opacity: 0.7;
  }
  .text {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
</style>
