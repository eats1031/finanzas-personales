<script lang="ts">
  import { Search } from '@lucide/svelte';
  import Card from '$ui/components/Card.svelte';
  import EmptyState from '$ui/components/EmptyState.svelte';
  import PageHeader from '$ui/components/PageHeader.svelte';
  import { href } from './routes';
</script>

<PageHeader title="Página no encontrada" />
<Card>
  <EmptyState
    icon={Search}
    title="Esta sección no existe"
    text="Puede que el enlace esté incompleto."
  >
    <a href={href('/')}>Volver al inicio</a>
  </EmptyState>
</Card>
