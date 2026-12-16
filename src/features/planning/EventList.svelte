<script lang="ts">
  import Money from '$ui/components/Money.svelte';
  import { ui } from '$stores/ui.svelte';
  import { shortDate } from '$domain/dates/dates';
  import type { CalendarEvent } from '$domain/planning/calendar';
  import type { Recurrence } from '$domain/types';
  import { href } from '$app/routes';

  interface Props {
    events: CalendarEvent[];
    recurrences: readonly Recurrence[];
    showDate?: boolean;
    testid?: string;
  }
  let { events, recurrences, showDate = true, testid = 'event-list' }: Props = $props();

  const TAGS: Record<CalendarEvent['kind'], string> = {
    scheduled: 'Programado',
    subscription: 'Suscripción',
    card_statement: 'Corte',
    card_due: 'Pago tarjeta',
    debt_due: 'Cuota',
    goal_deadline: 'Meta',
  };

  function linkOf(e: CalendarEvent): string | null {
    if ((e.kind === 'card_statement' || e.kind === 'card_due') && e.accountId)
      return href(`/cuentas/tarjeta/${e.accountId}`);
    if (e.kind === 'debt_due' && e.accountId) return href(`/cuentas/deuda/${e.accountId}`);
    if (e.kind === 'goal_deadline' && e.goalId) return href(`/planificar/meta/${e.goalId}`);
    return null;
  }

  function open(e: CalendarEvent) {
    if (!e.recurrenceId) return;
    const rec = recurrences.find((r) => r.id === e.recurrenceId);
    // La fecha pendiente que toca se confirma; las demás abren el programado para editarlo.
    if (rec && rec.nextDate === e.date) ui.confirmOccurrence(rec.id, e.date);
    else if (e.subscriptionId) ui.editSubscription(e.subscriptionId);
    else ui.editRecurrence(e.recurrenceId);
  }

  /** Sale: negativo (rojo); entra: positivo (verde); sin efecto en el disponible: valor simple. */
  const value = (e: CalendarEvent) =>
    e.amount === null ? null : e.flow === 'out' ? -e.amount : e.amount;
</script>

<ul class="list" data-testid={testid}>
  {#each events as e, i (`${e.kind}-${e.recurrenceId ?? e.accountId ?? e.goalId}-${e.date}-${i}`)}
    {@const link = linkOf(e)}
    {@const v = value(e)}
    <li>
      {#snippet body()}
        {#if showDate}<span class="when">{shortDate(e.date)}</span>{/if}
        <span class="what">
          <span class="label">{e.label}</span>
          <span class="tags">
            <span class="tag {e.kind}">{TAGS[e.kind]}</span>
            {#if e.overdue}<span class="tag overdue">Por confirmar</span>{/if}
          </span>
        </span>
        {#if v !== null}
          <Money value={v} mode={e.flow === 'none' ? 'plain' : 'flow'} size="small" />
        {/if}
      {/snippet}
      {#if link}
        <a class="row" href={link}>{@render body()}</a>
      {:else if e.recurrenceId}
        <button type="button" class="row" onclick={() => open(e)}>{@render body()}</button>
      {:else}
        <div class="row">{@render body()}</div>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  .row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: var(--touch);
    padding: var(--space-2) 0;
    border: 0;
    background: none;
    color: var(--text);
    text-align: left;
    text-decoration: none;
    font: inherit;
    font-size: var(--fs-secondary);
  }
  .when {
    flex: none;
    width: 52px;
    font-size: var(--fs-caption);
    font-weight: var(--fw-semibold);
    color: var(--text-2);
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  /* Hasta dos líneas: un nombre como "Pago Visa Davivienda 9142" se lee completo junto al valor. */
  .label {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .tags {
    display: flex;
    gap: var(--space-1);
    flex-wrap: wrap;
  }
  .tag {
    font-size: 11px;
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    color: var(--text-2);
  }
  .tag.card_statement,
  .tag.goal_deadline {
    background: var(--sky-soft);
    color: var(--info);
  }
  .tag.overdue {
    background: var(--warning-soft);
    color: var(--warning);
    font-weight: var(--fw-semibold);
  }
</style>
