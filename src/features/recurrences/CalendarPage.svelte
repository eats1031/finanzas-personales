<script lang="ts">
  import { CalendarDays, ChevronLeft, ChevronRight, Plus, Repeat } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import Button from '$ui/components/Button.svelte';
  import IconButton from '$ui/components/IconButton.svelte';
  import Money from '$ui/components/Money.svelte';
  import MovementList from '$features/movements/MovementList.svelte';
  import EventList from '$features/planning/EventList.svelte';
  import PendingList from './PendingList.svelte';
  import { calendarInput, pendingConfirmations } from '$features/planning/planning-view';
  import { ledgerQuery } from '$stores/ledger';
  import { appStatus } from '$stores/app-status.svelte';
  import { ui } from '$stores/ui.svelte';
  import { calendarEvents, type CalendarEvent } from '$domain/planning/calendar';
  import { frequencyText, recurrenceState, recurrenceTitle } from '$domain/recurrences/recurrences';
  import { buildMovementItems, filterMovements } from '$domain/movements/view';
  import {
    addMonths,
    dayLabel,
    formatDateCO,
    monthLabel,
    monthRange,
    weekday,
    addDays,
  } from '$domain/dates/dates';

  const ledger = ledgerQuery();
  let offset = $state(0);
  let selected = $state(appStatus.today);

  const anchor = $derived(addMonths(`${appStatus.today.slice(0, 8)}01`, offset, 1));
  const range = $derived(monthRange(anchor));
  const events = $derived(
    $ledger
      ? calendarEvents(
          calendarInput($ledger, appStatus.today),
          range.start,
          range.end,
          appStatus.today,
        )
      : [],
  );
  /** Eventos por día (objeto simple: se recalcula entero cuando cambian los eventos). */
  const byDay = $derived(
    events.reduce<Record<string, CalendarEvent[]>>((acc, e) => {
      (acc[e.date] ??= []).push(e);
      return acc;
    }, {}),
  );
  const movements = $derived($ledger ? buildMovementItems($ledger, appStatus.today) : []);
  const movedDays = $derived(new Set(movements.map((m) => m.date)));
  const cells = $derived.by(() => {
    const lead = (weekday(range.start) + 6) % 7;
    const days: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = range.start; d <= range.end; d = addDays(d, 1)) days.push(d);
    return days;
  });
  const dayEvents = $derived(byDay[selected] ?? []);
  const dayMovements = $derived(filterMovements(movements, { start: selected, end: selected }));
  const pending = $derived($ledger ? pendingConfirmations($ledger, appStatus.today) : []);
  const subscriptionIds = $derived(
    new Set(($ledger?.subscriptions ?? []).map((s) => s.recurrenceId)),
  );
  const scheduled = $derived(
    ($ledger?.recurrences ?? [])
      .filter((r) => !subscriptionIds.has(r.id))
      .sort((a, b) => (a.nextDate < b.nextDate ? -1 : 1)),
  );
  const STATE_TEXT = { active: '', paused: 'En pausa', finished: 'Terminado' } as const;

  function move(step: number) {
    offset += step;
    const next = addMonths(`${appStatus.today.slice(0, 8)}01`, offset, 1);
    selected = offset === 0 ? appStatus.today : next;
  }

  function dots(day: string) {
    const list = byDay[day] ?? [];
    return {
      in: list.some((e) => e.flow === 'in'),
      out: list.some((e) => e.flow === 'out'),
      info: list.some((e) => e.flow === 'none'),
      overdue: list.some((e) => e.overdue),
      moved: movedDays.has(day),
      count: list.length,
    };
  }
</script>

{#if $ledger}
  <div class="stack">
    {#if pending.length}
      <Card title="Por confirmar" testid="pending">
        <p class="note">
          Estos programados ya pasaron su fecha. No cambian tus saldos hasta que los registres.
        </p>
        <PendingList items={pending} />
      </Card>
    {/if}

    <Card padded={false} testid="calendar">
      <div class="month">
        <IconButton label="Mes anterior" onclick={() => move(-1)} data-testid="calendar-prev">
          <ChevronLeft size={22} />
        </IconButton>
        <h2 data-testid="calendar-month">{monthLabel(anchor)}</h2>
        <IconButton label="Mes siguiente" onclick={() => move(1)} data-testid="calendar-next">
          <ChevronRight size={22} />
        </IconButton>
      </div>
      <div class="grid" role="group" aria-label="Días de {monthLabel(anchor)}">
        <div class="row head" aria-hidden="true">
          {#each ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as d, i (i)}<span>{d}</span>{/each}
        </div>
        <div class="days">
          {#each cells as day, i (day ?? `blank-${i}`)}
            {#if day}
              {@const d = dots(day)}
              <button
                type="button"
                class="day"
                class:today={day === appStatus.today}
                class:selected={day === selected}
                class:past={day < appStatus.today}
                aria-pressed={day === selected}
                aria-label="{formatDateCO(day)}{d.count ? `, ${d.count} evento(s)` : ''}{d.overdue
                  ? ', por confirmar'
                  : ''}"
                data-date={day}
                onclick={() => (selected = day)}
              >
                <span class="n">{Number(day.slice(8))}</span>
                <span class="dots" aria-hidden="true">
                  {#if d.overdue}<i class="overdue"></i>{/if}
                  {#if d.in}<i class="in"></i>{/if}
                  {#if d.out}<i class="out"></i>{/if}
                  {#if d.info}<i class="info"></i>{/if}
                  {#if d.moved && !d.count}<i class="moved"></i>{/if}
                </span>
              </button>
            {:else}
              <span class="blank" aria-hidden="true"></span>
            {/if}
          {/each}
        </div>
      </div>
      <p class="legend">
        <span><i class="in"></i> Entra</span>
        <span><i class="out"></i> Sale</span>
        <span><i class="info"></i> Corte o fecha</span>
        <span><i class="overdue"></i> Por confirmar</span>
        <span><i class="moved"></i> Con movimientos</span>
      </p>
    </Card>

    <Card title={dayLabel(selected, appStatus.today)} testid="calendar-day">
      {#if dayEvents.length}
        <EventList events={dayEvents} recurrences={$ledger.recurrences} showDate={false} />
      {/if}
      {#if dayMovements.length}
        <p class="sub-title">Registrado</p>
        <MovementList items={dayMovements} grouped={false} />
      {/if}
      {#if !dayEvents.length && !dayMovements.length}
        <p class="note">Nada programado ni registrado este día.</p>
      {/if}
    </Card>

    <Card title="Programados" testid="recurrences">
      {#snippet action()}
        <Button
          size="sm"
          variant="secondary"
          onclick={() => ui.newRecurrence()}
          data-testid="new-recurrence"
        >
          <Plus size={16} aria-hidden="true" /> Programar
        </Button>
      {/snippet}
      {#if scheduled.length}
        <ul class="list">
          {#each scheduled as r (r.id)}
            {@const state = recurrenceState(r)}
            <li>
              <button
                type="button"
                class="rec"
                onclick={() => ui.editRecurrence(r.id)}
                data-testid="recurrence-row"
              >
                <span class="what">
                  <span class="name">{recurrenceTitle(r)}</span>
                  <span class="sub">
                    {frequencyText(r)}{state === 'active'
                      ? ` · próxima ${formatDateCO(r.nextDate)}`
                      : ` · ${STATE_TEXT[state]}`}{r.autoConfirm ? ' · automático' : ''}
                  </span>
                </span>
                <Money value={r.template.amount} size="small" />
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <EmptyState
          icon={Repeat}
          title="Sin movimientos programados"
          text="Salario, arriendo, servicios, cuotas… se repiten solos y te avisamos para confirmarlos."
        />
      {/if}
    </Card>
  </div>
{:else}
  <Card><EmptyState icon={CalendarDays} title="Cargando calendario…" /></Card>
{/if}

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .note {
    font-size: var(--fs-caption);
    color: var(--text-2);
    margin-bottom: var(--space-2);
  }
  .month {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--space-2) var(--space-2) 0;
  }
  .month h2 {
    font-size: var(--fs-section);
    font-weight: var(--fw-semibold);
  }
  .grid {
    padding: var(--space-2) var(--space-3) 0;
  }
  .row.head,
  .days {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 2px;
  }
  .row.head span {
    text-align: center;
    font-size: 12px;
    font-weight: var(--fw-semibold);
    color: var(--text-2);
    padding: var(--space-1) 0;
  }
  .day {
    position: relative;
    min-height: 46px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    border: 0;
    border-radius: 12px;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: var(--fs-secondary);
  }
  .day.past .n {
    color: var(--text-2);
  }
  .day.today .n {
    color: var(--positive);
    font-weight: var(--fw-semibold);
  }
  .day.selected {
    background: var(--mint-soft);
  }
  .day.selected .n {
    font-weight: var(--fw-semibold);
  }
  .dots {
    display: flex;
    gap: 3px;
    height: 6px;
  }
  i {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }
  i.in {
    background: var(--positive);
  }
  i.out {
    background: var(--negative);
  }
  i.info {
    background: var(--info);
  }
  i.overdue {
    background: var(--warning);
  }
  i.moved {
    background: var(--text-2);
    opacity: 0.5;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
    padding: var(--space-3) var(--space-4) var(--space-4);
    font-size: 12px;
    color: var(--text-2);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .sub-title {
    margin-top: var(--space-3);
    font-size: var(--fs-caption);
    font-weight: var(--fw-semibold);
    color: var(--text-2);
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .list li + li {
    border-top: 1px solid var(--border);
  }
  .rec {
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
    font: inherit;
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font-size: var(--fs-caption);
    color: var(--text-2);
  }
</style>
