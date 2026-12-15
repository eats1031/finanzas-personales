<script lang="ts">
  let { size = 32 }: { size?: number } = $props();
</script>

<!-- Mismo diseño que el ícono de la app: tres barras ascendentes sobre fondo menta. -->
<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
  <rect width="64" height="64" rx="16" fill="#5CCFA2" />
  <rect x="14" y="34" width="9" height="16" rx="4.5" fill="#0E3B2C" />
  <rect x="27.5" y="26" width="9" height="24" rx="4.5" fill="#0E3B2C" />
  <rect x="41" y="14" width="9" height="36" rx="4.5" fill="#0E3B2C" />
</svg>
