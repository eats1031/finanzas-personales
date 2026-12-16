# Hoja de ruta

Cada fase se desarrolla en su propia rama (`fase-N-…`), llega a `main` por Pull Request y solo se
fusiona con la aprobación expresa del dueño del proyecto.

Estados: **Aprobada** (por el dueño) · **Pendiente de aprobación** · **En desarrollo** ·
**Pendiente** · **Bloqueada**.

| Fase | Nombre                          | Estado                  | Criterio de cierre                        |
| ---- | ------------------------------- | ----------------------- | ----------------------------------------- |
| 0    | Planificación                   | Aprobada (14/12/2026)   | Aprobación del diagnóstico                |
| 1    | Repositorio y fundamentos       | Aprobada (14/12/2026)   | Compila, CI en verde, instalable          |
| 2    | Núcleo financiero               | Pendiente de aprobación | Saldos reconstruibles y probados          |
| 3    | Tarjetas, deudas y presupuestos | Pendiente               | Ningún gasto duplicado                    |
| 4    | Ahorro y planificación          | Pendiente               | Lo programado no altera saldos            |
| 5    | Estadísticas y reportes         | Pendiente               | Las cifras cuadran con los movimientos    |
| 6    | Copias de seguridad y migración | Pendiente               | Exportar, borrar y restaurar sin pérdidas |
| 7    | Pruebas integrales              | Pendiente               | Sin errores críticos abiertos             |
| 8    | Despliegue oficial              | Pendiente               | URL pública y documentación final         |

## Decisiones aprobadas en la Fase 0

- Repositorio público (cuenta GitHub Free); creado por el dueño, vacío.
- Svelte 5 + TypeScript.
- Navegación de cuatro pestañas (Inicio, Movimientos, Cuentas, Planificar) + botón central.
- Definiciones de "dinero disponible" de `BUSINESS_RULES.md`.
- Vista previa publicada desde la Fase 1 y exportación básica en la Fase 2.
- Paleta de colores aprobada.

## Fase 1 · contenido

PRs #1 y #2 fusionados en `main` el 14/12/2026. Aprobada por el dueño tras su prueba en el iPhone (14/12/2026), con el ajuste B-6 de la franja de vista previa.

- [x] Estructura, compilación, lint, tipos y pruebas
- [x] Sistema de diseño y paleta
- [x] Navegación
- [x] Dashboard inicial
- [x] IndexedDB (esquema v1)
- [x] PWA: manifest, íconos, Service Worker
- [x] Documentación inicial
- [x] CI y despliegue de vista previa

## Fase 2 · contenido

- [x] Cuentas y billeteras (crear, editar, archivar, eliminar, detalle con historial)
- [x] Ingresos, gastos y transferencias
- [x] Ajuste de saldo identificable
- [x] Categorías personalizables
- [x] Historial con búsqueda, períodos y filtros
- [x] Editar, duplicar y eliminar movimientos
- [x] Validaciones con mensajes por campo
- [x] Dashboard vivo y movimientos recientes
- [x] Exportación básica de la copia de seguridad (adelantada desde la Fase 6)
- [x] Verificación de integridad
