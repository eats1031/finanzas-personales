<script lang="ts">
  import { ChevronRight, PiggyBank, Plus } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Button from '$ui/components/Button.svelte';
  import Money from '$ui/components/Money.svelte';
  import ProgressBar from '$ui/components/ProgressBar.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { GOAL_STATUS_LABELS, goalProgress, reservedForGoals } from '$domain/goals/goals';
  import { formatDateCO } from '$domain/dates/dates';
  import { href } from '$app/routes';

  const ledger = ledgerQuery();
  const ORDER = { active: 0, paused: 1, completed: 2, cancelled: 3 } as const;

  const rows = $derived(
    ($ledger?.goals ?? [])
      .map((goal) => ({
        goal,
        progress: goalProgress(goal, $ledger?.goalContributions ?? [], appStatus.today),
      }))
      .sort(
        (a, b) =>
          ORDER[a.goal.status] - ORDER[b.goal.status] ||
          a.goal.name.localeCompare(b.goal.name, 'es'),
      ),
  );
  const open = $derived(
    rows.filter((r) => r.goal.status === 'active' || r.goal.status === 'paused'),
  );
  const totalSaved = $derived(open.reduce((s, r) => s + r.progress.saved, 0));
  const reserved = $derived(
    $ledger ? reservedForGoals($ledger.goals, $ledger.goalContributions) : 0,
  );
</script>

{#if $ledger}
  {#if !rows.length}
    <Card>
      <EmptyState
        icon={PiggyBank}
        title="Sin metas de ahorro"
        text="Fondo de emergencia, viaje, estudios… con avance, aportes y fecha estimada."
      >
        <Button onclick={() => ui.newGoal()}>
          <Plus size={18} aria-hidden="true" /> Crear meta
        </Button>
      </EmptyState>
    </Card>
  {:else}
    <div class="stack">
      <Card tone="mint">
        <p class="label">Ahorrado en metas abiertas</p>
        <div data-testid="goals-total"><Money value={totalSaved} size="large" /></div>
        {#if reserved > 0}
          <p class="note">
            <Money value={reserved} size="small" /> está apartado en tus cuentas y no cuenta como dinero
            disponible.
          </p>
        {/if}
      </Card>

      {#each rows as { goal, progress } (goal.id)}
        <a class="goal" href={href(`/planificar/meta/${goal.id}`)} data-testid="goal-row">
          <div class="top">
            <span class="name">{goal.name}</span>
            {#if progress.reached && goal.status === 'active'}
              <span class="badge ok">Meta alcanzada</span>
            {:else if goal.status !== 'active'}
              <span class="badge">{GOAL_STATUS_LABELS[goal.status]}</span>
            {:else if progress.overdue}
              <span class="badge warn">Fecha vencida</span>
            {/if}
            <ChevronRight size={18} aria-hidden="true" />
          </div>
          <div class="amounts">
            <Money value={progress.saved} size="small" />
            <span class="of">
              de <Money value={goal.target} size="small" /> · {progress.percent} %
            </span>
          </div>
          <ProgressBar value={progress.percent} label="Avance de {goal.name}" kind="progress" />
          {#if goal.deadline && goal.status === 'active' && !progress.reached}
            <p class="meta">
              Para el {formatDateCO(goal.deadline)}{#if progress.monthlyNeeded}
                · ahorra <Money value={progress.monthlyNeeded} size="small" /> al mes{/if}
            </p>
          {/if}
        </a>
      {/each}

      <Button variant="secondary" full onclick={() => ui.newGoal()}>
        <Plus size={18} aria-hidden="true" /> Nueva meta
      </Button>
    </div>
  {/if}
{/if}

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .label,
  .note {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .note {
    margin-top: var(--space-2);
  }
  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border-radius: var(--radius-card);
    background: var(--surface);
    box-shadow: var(--shadow-sm);
    color: var(--text);
    text-decoration: none;
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--text-2);
  }
  .name {
    flex: 1;
    min-width: 0;
    font-weight: var(--fw-semibold);
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .badge {
    flex: none;
    font-size: 12px;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    color: var(--text-2);
  }
  .badge.ok {
    background: var(--mint-soft);
    color: var(--positive);
  }
  .badge.warn {
    background: var(--warning-soft);
    color: var(--warning);
  }
  .amounts {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  .of,
  .meta {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
</style>
