<script lang="ts">
  import {
    ArrowDownToLine,
    ArrowLeft,
    ArrowUpFromLine,
    CircleCheck,
    CirclePause,
    CirclePlay,
    CircleX,
    Pencil,
    PiggyBank,
    Trash2,
  } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Money from '$ui/components/Money.svelte';
  import Button from '$ui/components/Button.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import ProgressBar from '$ui/components/ProgressBar.svelte';
  import { ledgerQuery } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { toasts } from '$stores/toasts.svelte';
  import { GOAL_STATUS_LABELS, goalProgress } from '$domain/goals/goals';
  import { dayLabel, formatDateCO } from '$domain/dates/dates';
  import { deleteContribution, deleteGoal, setGoalStatus } from '$data/repositories/goals';
  import { ValidationError } from '$domain/validation/errors';
  import type { Goal } from '$domain/types';
  import { href } from '$app/routes';
  import { router } from '$app/router.svelte';

  let { id }: { id: string } = $props();
  const ledger = ledgerQuery();
  let confirmDelete = $state(false);
  let confirmContribution = $state<string | null>(null);

  const goal = $derived($ledger?.goals.find((g) => g.id === id));
  const progress = $derived(
    goal ? goalProgress(goal, $ledger?.goalContributions ?? [], appStatus.today) : undefined,
  );
  const account = $derived($ledger?.accounts.find((a) => a.id === goal?.accountId));
  const contributions = $derived(
    ($ledger?.goalContributions ?? [])
      .filter((c) => c.goalId === id)
      .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1)),
  );
  const accountName = (accountId: string | undefined) =>
    $ledger?.accounts.find((a) => a.id === accountId)?.name ?? '';
  const transferText = (transactionId: string | undefined) => {
    if (!transactionId || !$ledger) return '';
    const postings = $ledger.postings.filter((p) => p.transactionId === transactionId);
    const from = postings.find((p) => p.amount < 0)?.accountId;
    const to = postings.find((p) => p.amount > 0)?.accountId;
    return `${accountName(from)} → ${accountName(to)}`;
  };

  async function run(action: () => Promise<void>, ok: string) {
    try {
      await action();
      toasts.show('success', ok);
      return true;
    } catch (error) {
      toasts.show(
        'error',
        error instanceof ValidationError
          ? error.message
          : 'No se pudo completar. Tus datos no cambiaron.',
      );
      return false;
    }
  }

  const status = (s: Goal['status'], ok: string) => run(() => setGoalStatus(id, s), ok);

  async function remove() {
    if (!confirmDelete) {
      confirmDelete = true;
      return;
    }
    if (await run(() => deleteGoal(id), 'Meta eliminada.')) router.go('/planificar/metas');
  }

  async function removeContribution(cId: string) {
    if (confirmContribution !== cId) {
      confirmContribution = cId;
      return;
    }
    confirmContribution = null;
    await run(() => deleteContribution(cId), 'Movimiento de la meta eliminado.');
  }
</script>

<header class="top">
  <IconButton label="Volver a metas" href={href('/planificar/metas')}>
    <ArrowLeft size={22} />
  </IconButton>
</header>

{#if $ledger && !goal}
  <Card>
    <EmptyState icon={PiggyBank} title="Esta meta no existe" text="Puede que se haya eliminado." />
  </Card>
{:else if goal && progress}
  <div class="stack">
    <div class="head">
      <p class="type">
        Meta de ahorro · {GOAL_STATUS_LABELS[goal.status]}{account ? ` · ${account.name}` : ''}
      </p>
      <h1>{goal.name}</h1>
      <p class="label">Ahorrado</p>
      <div data-testid="goal-saved"><Money value={progress.saved} size="hero" /></div>
    </div>

    <Card>
      <ProgressBar value={progress.percent} label="Avance de la meta" kind="progress" />
      <p class="progress-text" data-testid="goal-progress">
        {#if progress.reached}
          ¡Meta alcanzada! {progress.percent} % de <Money value={goal.target} size="small" />
        {:else}
          {progress.percent} % de <Money value={goal.target} size="small" />
        {/if}
      </p>
      <dl class="grid">
        <div>
          <dt>Falta</dt>
          <dd data-testid="goal-remaining"><Money value={progress.remaining} size="small" /></dd>
        </div>
        <div>
          <dt>Fecha límite</dt>
          <dd>{goal.deadline ? formatDateCO(goal.deadline) : 'Sin fecha'}</dd>
        </div>
        <div>
          <dt>Ahorro mensual necesario</dt>
          <dd>
            {#if progress.monthlyNeeded}<Money
                value={progress.monthlyNeeded}
                size="small"
              />{:else}—{/if}
          </dd>
        </div>
        <div>
          <dt>Tu ritmo mensual</dt>
          <dd>
            {#if progress.monthlyPace}<Money
                value={progress.monthlyPace}
                size="small"
              />{:else}—{/if}
          </dd>
        </div>
        <div>
          <dt>Llegarías el</dt>
          <dd>
            {progress.reached
              ? 'Ya llegaste'
              : progress.estimatedDate
                ? formatDateCO(progress.estimatedDate)
                : '—'}
          </dd>
        </div>
      </dl>
      {#if progress.overdue}
        <p class="note warn">La fecha límite ya pasó. Puedes editarla o seguir aportando.</p>
      {:else if progress.estimatedDate && goal.deadline && progress.estimatedDate > goal.deadline}
        <p class="note warn">A tu ritmo actual llegarías después de la fecha límite.</p>
      {/if}
      {#if !account && (goal.status === 'active' || goal.status === 'paused')}
        <p class="note">Lo ahorrado se aparta de tus cuentas y no cuenta como dinero disponible.</p>
      {/if}
      {#if goal.description}<p class="note">{goal.description}</p>{/if}
    </Card>

    {#if goal.status === 'active' || goal.status === 'paused'}
      <div class="actions">
        <Button onclick={() => ui.contribute(id, 'deposit')} data-testid="goal-deposit">
          <ArrowDownToLine size={18} aria-hidden="true" /> Aportar
        </Button>
        <Button
          variant="secondary"
          onclick={() => ui.contribute(id, 'withdrawal')}
          disabled={progress.saved <= 0}
          data-testid="goal-withdraw"
        >
          <ArrowUpFromLine size={18} aria-hidden="true" /> Retirar
        </Button>
      </div>
    {/if}

    <Card title="Aportes y retiros">
      {#if contributions.length}
        <ul class="list">
          {#each contributions as c (c.id)}
            <li data-testid="contribution-row">
              <div class="what">
                <span>{c.amount > 0 ? 'Aporte' : 'Retiro'}</span>
                <span class="sub">
                  {dayLabel(c.date, appStatus.today)}{c.transactionId
                    ? ` · ${transferText(c.transactionId)}`
                    : ' · apartado'}
                </span>
              </div>
              <Money value={c.amount} mode="flow" size="small" />
              <button
                type="button"
                class="del"
                aria-label={confirmContribution === c.id
                  ? 'Toca otra vez para eliminar'
                  : `Eliminar ${c.amount > 0 ? 'aporte' : 'retiro'}`}
                onclick={() => removeContribution(c.id)}
              >
                {#if confirmContribution === c.id}<span class="confirm">
                    ¿Eliminar?
                  </span>{:else}<Trash2 size={16} aria-hidden="true" />{/if}
              </button>
            </li>
          {/each}
        </ul>
        <p class="note">Eliminar un aporte con transferencia también elimina la transferencia.</p>
      {:else}
        <EmptyState
          icon={PiggyBank}
          title="Sin aportes todavía"
          text="Cada aporte o retiro aparecerá aquí."
        />
      {/if}
    </Card>

    <div class="manage">
      <Button variant="ghost" onclick={() => ui.editGoal(id)}>
        <Pencil size={18} aria-hidden="true" /> Editar meta
      </Button>
      {#if goal.status === 'active'}
        <Button variant="ghost" onclick={() => status('completed', 'Meta marcada como cumplida.')}>
          <CircleCheck size={18} aria-hidden="true" /> Marcar como cumplida
        </Button>
        <Button variant="ghost" onclick={() => status('paused', 'Meta en pausa.')}>
          <CirclePause size={18} aria-hidden="true" /> Pausar
        </Button>
        <Button variant="ghost" onclick={() => status('cancelled', 'Meta cancelada.')}>
          <CircleX size={18} aria-hidden="true" /> Cancelar meta
        </Button>
      {:else}
        <Button variant="ghost" onclick={() => status('active', 'Meta reactivada.')}>
          <CirclePlay size={18} aria-hidden="true" /> Reactivar
        </Button>
      {/if}
      <Button variant="destructive" onclick={remove}>
        <Trash2 size={18} aria-hidden="true" />
        {confirmDelete ? 'Toca otra vez para eliminar' : 'Eliminar meta'}
      </Button>
      {#if confirmDelete && contributions.some((c) => c.transactionId)}
        <p class="note">Las transferencias ya hechas se conservan en Movimientos.</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .top {
    margin: 0 0 var(--space-2) -10px;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .head h1 {
    font-size: var(--fs-title);
    font-weight: var(--fw-semibold);
    letter-spacing: -0.02em;
    line-height: var(--lh-tight);
    margin-bottom: var(--space-2);
  }
  .type,
  .label {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .progress-text {
    margin-top: var(--space-2);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .grid {
    margin: var(--space-4) 0 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3) var(--space-4);
  }
  .grid dt {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .grid dd {
    margin: 2px 0 0;
    font-size: var(--fs-secondary);
    font-weight: var(--fw-medium);
  }
  .note {
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
  .note.warn {
    color: var(--warning);
    font-weight: var(--fw-medium);
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .list li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) 0;
  }
  .list li + li {
    border-top: 1px solid var(--border);
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .del {
    flex: none;
    min-width: var(--touch);
    min-height: var(--touch);
    display: grid;
    place-items: center;
    border: 0;
    background: none;
    color: var(--text-2);
    border-radius: var(--radius-button);
  }
  .confirm {
    font-size: var(--fs-caption);
    color: var(--negative);
    font-weight: var(--fw-semibold);
  }
  .manage {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
  }
</style>
