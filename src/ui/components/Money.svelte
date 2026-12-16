<script lang="ts">
  import { ArrowDownRight, ArrowUpRight } from '@lucide/svelte';
  import { formatCOP, type Cents } from '$domain/money/money';
  import { preferences } from '$stores/preferences.svelte';

  interface Props {
    value: Cents;
    /** "flow": ingreso (+, verde, flecha arriba) o gasto (−, rojo, flecha abajo) según el signo. */
    mode?: 'plain' | 'flow';
    size?: 'hero' | 'large' | 'body' | 'small';
    /** Ignora el modo privacidad (por ejemplo, en un campo de formulario). */
    alwaysVisible?: boolean;
  }

  let { value, mode = 'plain', size = 'body', alwaysVisible = false }: Props = $props();

  const hidden = $derived(preferences.hideAmounts && !alwaysVisible);
  const tone = $derived(mode === 'flow' ? (value > 0 ? 'pos' : value < 0 ? 'neg' : '') : '');
  const text = $derived(formatCOP(value, { signPositive: mode === 'flow' }));
</script>

{#if hidden}
  <span class="money num {size}" aria-label="Valor oculto">$ ••••••</span>
{:else}
  <span class="money num {size} {tone}" style:--chars={text.length + (tone ? 1 : 0)}>
    {#if tone === 'pos'}<ArrowUpRight size="0.9em" aria-hidden="true" />{/if}
    {#if tone === 'neg'}<ArrowDownRight size="0.9em" aria-hidden="true" />{/if}
    {text}
  </span>
{/if}

<style>
  .money {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    white-space: nowrap;
    font-weight: var(--fw-semibold);
  }
  .hero {
    /* En pantallas angostas (o con zoom) una cifra muy larga se achica para no salirse
       (Fase 7): el ancho disponible repartido entre sus caracteres, nunca más que el tamaño
       normal. */
    font-size: min(var(--fs-hero), calc((100vw - 88px) / (var(--chars, 12) * 0.62)));
    line-height: var(--lh-tight);
    letter-spacing: -0.02em;
  }
  .large {
    font-size: var(--fs-section);
    line-height: var(--lh-tight);
  }
  .body {
    font-size: var(--fs-body);
  }
  .small {
    font-size: var(--fs-secondary);
  }
  .pos {
    color: var(--positive);
  }
  .neg {
    color: var(--negative);
  }
</style>
