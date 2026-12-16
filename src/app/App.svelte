<script lang="ts">
  import { RefreshCw, WifiOff } from '@lucide/svelte';
  import { router } from './router.svelte';
  import TabBar from './TabBar.svelte';
  import Sidebar from './Sidebar.svelte';
  import NotFoundPage from './NotFoundPage.svelte';
  import DashboardPage from '$features/dashboard/DashboardPage.svelte';
  import MovementsPage from '$features/movements/MovementsPage.svelte';
  import QuickAddSheet from '$features/movements/QuickAddSheet.svelte';
  import AccountsHubPage from '$features/accounts/AccountsHubPage.svelte';
  import PlanningHubPage from '$features/planning/PlanningHubPage.svelte';
  import SettingsPage from '$features/settings/SettingsPage.svelte';
  import CategoriesPage from '$features/settings/CategoriesPage.svelte';
  import CategoryFormSheet from '$features/settings/CategoryFormSheet.svelte';
  import AccountDetailPage from '$features/accounts/AccountDetailPage.svelte';
  import AccountFormSheet from '$features/accounts/AccountFormSheet.svelte';
  import AdjustBalanceSheet from '$features/accounts/AdjustBalanceSheet.svelte';
  import CardDetailPage from '$features/cards/CardDetailPage.svelte';
  import CardFormSheet from '$features/cards/CardFormSheet.svelte';
  import DebtDetailPage from '$features/debts/DebtDetailPage.svelte';
  import DebtFormSheet from '$features/debts/DebtFormSheet.svelte';
  import BudgetFormSheet from '$features/budgets/BudgetFormSheet.svelte';
  import GoalDetailPage from '$features/goals/GoalDetailPage.svelte';
  import GoalFormSheet from '$features/goals/GoalFormSheet.svelte';
  import ContributionSheet from '$features/goals/ContributionSheet.svelte';
  import RecurrenceFormSheet from '$features/recurrences/RecurrenceFormSheet.svelte';
  import ConfirmOccurrenceSheet from '$features/recurrences/ConfirmOccurrenceSheet.svelte';
  import SubscriptionFormSheet from '$features/subscriptions/SubscriptionFormSheet.svelte';
  import ResetDataSheet from '$features/settings/ResetDataSheet.svelte';
  import { processAutoRecurrences } from '$data/repositories/recurrences';
  import { toasts } from '$stores/toasts.svelte';
  import MovementFormSheet from '$features/movements/MovementFormSheet.svelte';
  import MovementDetailSheet from '$features/movements/MovementDetailSheet.svelte';
  import { ui } from '$stores/ui.svelte';
  import ToastHost from '$ui/components/ToastHost.svelte';
  import Banner from '$ui/components/Banner.svelte';
  import Button from '$ui/components/Button.svelte';
  import { appStatus } from '$stores/app-status.svelte';
  import { PREVIEW_PHASE } from './release';

  const route = $derived(router.route);
  const preview = __APP_CHANNEL__ === 'preview';

  // Programados con registro automático: al abrir la app y cuando cambia el día.
  $effect(() => {
    if (appStatus.db.state !== 'ready') return;
    const today = appStatus.today;
    void processAutoRecurrences(undefined, today)
      .then(({ created, failed }) => {
        if (created) {
          toasts.show(
            'success',
            created === 1
              ? 'Se registró 1 movimiento programado.'
              : `Se registraron ${created} movimientos programados.`,
          );
        }
        if (failed.length) {
          toasts.show(
            'error',
            'Un programado automático no se pudo registrar: revísalo en Planificar › Calendario.',
          );
        }
      })
      .catch((error: unknown) => console.error(error));
  });
</script>

{#if appStatus.db.state === 'error'}
  <main class="fatal" data-testid="db-error">
    <Banner tone="error" title="No se pudieron abrir tus datos">
      <p>{appStatus.db.message}</p>
      <p class="detail">Detalle técnico: {appStatus.db.detail}</p>
    </Banner>
    <Button onclick={() => location.reload()}><RefreshCw size={18} /> Reintentar</Button>
  </main>
{:else}
  <Sidebar {route} onadd={() => (ui.quickAdd = true)} />

  <div class="shell">
    <main class="content" data-testid="page-{route.name}">
      {#if preview || !appStatus.online}
        <!-- Avisos dentro del contenido, separados del borde superior: en iOS la franja
             bajo la barra de estado se ve difuminada. -->
        <div class="notices">
          {#if preview}
            <p class="notice preview" data-testid="preview-banner">
              Vista previa · Fase {PREVIEW_PHASE} · No registres datos reales todavía
            </p>
          {/if}
          {#if !appStatus.online}
            <p class="notice offline" role="status">
              <WifiOff size={14} aria-hidden="true" /> Sin conexión: la app sigue funcionando
            </p>
          {/if}
        </div>
      {/if}
      {#if appStatus.db.state === 'loading'}
        <p class="loading" aria-live="polite">Abriendo tus datos…</p>
      {:else if route.name === 'inicio'}
        <DashboardPage />
      {:else if route.name === 'movimientos'}
        <MovementsPage />
      {:else if route.name === 'cuentas'}
        <AccountsHubPage section={route.section ?? 'cuentas'} />
      {:else if route.name === 'planificar'}
        <PlanningHubPage section={route.section ?? 'presupuestos'} />
      {:else if route.name === 'reportes'}
        <!-- Se carga aparte (Fase 6): el archivo principal queda más liviano. Funciona sin
             conexión porque el Service Worker precarga todos los archivos. -->
        {#await import('$features/reports/ReportsPage.svelte') then { default: ReportsPage }}
          <ReportsPage />
        {/await}
      {:else if route.name === 'cuenta' && route.param}
        {#key route.param}<AccountDetailPage id={route.param} />{/key}
      {:else if route.name === 'tarjeta' && route.param}
        {#key route.param}<CardDetailPage id={route.param} />{/key}
      {:else if route.name === 'deuda' && route.param}
        {#key route.param}<DebtDetailPage id={route.param} />{/key}
      {:else if route.name === 'meta' && route.param}
        {#key route.param}<GoalDetailPage id={route.param} />{/key}
      {:else if route.name === 'ajustes' && route.section === 'categorias'}
        <CategoriesPage />
      {:else if route.name === 'ajustes'}
        <SettingsPage />
      {:else}
        <NotFoundPage />
      {/if}
    </main>

    {#if appStatus.updateAvailable}
      <div class="update-bar" role="status" data-testid="update-banner">
        <span>Hay una nueva versión disponible.</span>
        <Button size="sm" onclick={() => appStatus.applyUpdate()}>Actualizar</Button>
      </div>
    {/if}
  </div>

  <TabBar {route} onadd={() => (ui.quickAdd = true)} />
  {#if appStatus.db.state === 'ready'}
    <QuickAddSheet />
    <MovementFormSheet />
    <MovementDetailSheet />
    <AccountFormSheet />
    <AdjustBalanceSheet />
    <CategoryFormSheet />
    <CardFormSheet />
    <DebtFormSheet />
    <BudgetFormSheet />
    <GoalFormSheet />
    <ContributionSheet />
    <RecurrenceFormSheet />
    <ConfirmOccurrenceSheet />
    <SubscriptionFormSheet />
    {#if ui.restore}
      {#await import('$features/settings/RestoreSheet.svelte') then { default: RestoreSheet }}
        <RestoreSheet />
      {/await}
    {/if}
    <ResetDataSheet />
  {/if}
  <ToastHost />
{/if}

<style>
  .shell {
    min-height: 100dvh;
    padding-top: var(--safe-top);
    padding-left: var(--safe-left);
    padding-right: var(--safe-right);
  }
  @media (min-width: 960px) {
    .shell {
      margin-left: var(--sidebar-width);
    }
  }
  .content {
    max-width: var(--content-max);
    margin: 0 auto;
    padding: var(--space-4) var(--gutter)
      calc(var(--tabbar-height) + var(--safe-bottom) + var(--space-8));
  }
  @media (min-width: 960px) {
    .content {
      padding: var(--space-8) var(--space-8) var(--space-10);
    }
  }
  .notices {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-bottom: var(--space-2);
  }
  .notice {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    padding: 6px var(--space-3);
    border-radius: var(--radius-field);
    font-size: 12px;
    font-weight: var(--fw-medium);
    line-height: 1.35;
    text-align: center;
  }
  .preview {
    background: var(--warning-soft);
    color: var(--warning);
  }
  .offline {
    background: var(--sky-soft);
    color: var(--info);
  }
  .loading {
    padding: var(--space-10) 0;
    text-align: center;
    color: var(--text-2);
  }
  .update-bar {
    position: fixed;
    left: var(--gutter);
    right: var(--gutter);
    bottom: calc(var(--tabbar-height) + var(--safe-bottom) + var(--space-3));
    z-index: 45;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    max-width: 480px;
    margin: 0 auto;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-button);
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: var(--shadow-float);
    font-size: var(--fs-caption);
  }
  @media (min-width: 960px) {
    .update-bar {
      bottom: var(--space-6);
      left: calc(var(--sidebar-width) + var(--gutter));
    }
  }
  .fatal {
    max-width: 480px;
    margin: 0 auto;
    padding: calc(var(--safe-top) + var(--space-10)) var(--gutter);
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
  .detail {
    margin-top: var(--space-2);
    font-size: 12px;
    opacity: 0.8;
    word-break: break-word;
  }
</style>
