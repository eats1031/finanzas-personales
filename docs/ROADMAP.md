# Hoja de ruta

Cada fase se desarrolla en su propia rama (`fase-N-…`), llega a `main` por Pull Request y solo se
fusiona con la aprobación expresa del dueño del proyecto.

Estados: **Aprobada** (por el dueño) · **Pendiente de aprobación** · **En desarrollo** ·
**Pendiente** · **Bloqueada**.

| Fase | Nombre                          | Estado                  | Criterio de cierre                        |
| ---- | ------------------------------- | ----------------------- | ----------------------------------------- |
| 0    | Planificación                   | Aprobada (14/12/2026)   | Aprobación del diagnóstico                |
| 1    | Repositorio y fundamentos       | Aprobada (14/12/2026)   | Compila, CI en verde, instalable          |
| 2    | Núcleo financiero               | Aprobada (15/12/2026)   | Saldos reconstruibles y probados          |
| 3    | Tarjetas, deudas y presupuestos | Aprobada (15/12/2026)   | Ningún gasto duplicado                    |
| 4    | Ahorro y planificación          | Aprobada (16/12/2026)   | Lo programado no altera saldos            |
| 5    | Estadísticas y reportes         | Aprobada (16/12/2026)   | Las cifras cuadran con los movimientos    |
| 6    | Copias de seguridad y migración | Aprobada (16/12/2026)   | Exportar, borrar y restaurar sin pérdidas |
| 7    | Pruebas integrales              | Aprobada (16/12/2026)   | Sin errores críticos abiertos             |
| 8    | Despliegue oficial              | Pendiente de aprobación | URL pública y documentación final         |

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

## Fase 3 · contenido

- [x] Tarjetas de crédito (crear, editar, archivar, detalle con cupo, uso, corte y pago)
- [x] Compras con tarjeta de una o varias cuotas, con plan de cuotas
- [x] Pago de tarjeta, intereses, cuota de manejo y avance en efectivo
- [x] Deudas y préstamos con desembolso opcional
- [x] Abonos con capital e intereses separados y abonos extraordinarios
- [x] Presupuestos mensuales, semanales y personalizados con alertas 50/75/90/100 %
- [x] Próximos pagos y presupuestos en el inicio
- [x] Ningún gasto duplicado al pagar una tarjeta (casos 6, 7 y 20)

## Fase 4 · contenido

- [x] Metas de ahorro: crear, editar, pausar, cumplir, cancelar y eliminar
- [x] Aportes y retiros (apartado o transferencia real a la cuenta de la meta)
- [x] Avance, ahorro mensual necesario, ritmo y fecha estimada
- [x] Movimientos programados con frecuencias semanal, cada 14 días, quincenal, mensual, anual o cada N días
- [x] Confirmar u omitir cada fecha; registro automático opcional sin duplicados
- [x] "Repetir" al registrar un ingreso, gasto, transferencia o pago
- [x] Suscripciones con costo mensual y anual; cancelar y reactivar
- [x] Calendario financiero mensual con detalle del día
- [x] Inicio: "Puedes gastar sin comprometerte", por confirmar, próximos pagos y metas
- [x] Lo programado no altera saldos (caso 13 y regla de cierre)

## Fase 5 · contenido

- [x] Reportes por mes, por año o por rango de fechas, comparados con el período anterior
- [x] Ingresos, gastos, ahorro y tasa de ahorro; gasto diario promedio y estimado al cierre
- [x] Gastos e ingresos por categoría (dona + lista), con acceso al historial filtrado
- [x] Gastos fijos, variables y ocasionales
- [x] Ingresos y gastos por mes (6 o 12 meses) y patrimonio neto al cierre de cada mes
- [x] Deudas en el período: pagos a tarjetas, capital abonado, intereses y cargos
- [x] Gastos por cuenta o tarjeta y mayores gastos
- [x] Exportar los movimientos del período a CSV (en el dispositivo)
- [x] Gráficos propios en SVG, sin librerías, con tabla de datos accesible
- [x] Las cifras cuadran con los movimientos (criterio de cierre)

## Fase 6 · contenido

Decisiones del dueño (16/12/2026): restaurar **solo reemplaza** todo (sin combinar) y el cifrado
es **opcional** en cada exportación.

- [x] Restaurar desde un archivo: validar, revisar lo que trae y confirmar antes de escribir
- [x] Validación completa: formato, versión, huella SHA-256, forma de cada registro, partida doble y referencias
- [x] Reemplazo en una sola transacción (todo o nada) con verificación posterior
- [x] Copia automática previa y "Deshacer la restauración"
- [x] Copias cifradas opcionales (AES-256-GCM, PBKDF2 600 000) con advertencia de contraseña irrecuperable
- [x] Borrar todos los datos con confirmación escrita
- [x] Migración entre teléfonos: guía en Ajustes y opción "Restaurar una copia" al abrir la app vacía
- [x] Migración de copias de versiones anteriores (marco listo; hoy solo existe la v1)
- [x] Exportar, borrar y restaurar sin pérdidas (criterio de cierre; casos 17–20)

## Fase 7 · contenido

- [x] Recorrido de punta a punta con los 20 casos obligatorios (Chromium y WebKit), sin errores en la consola
- [x] Bordes de fecha con el reloj fijo (medianoche de fin de año en Bogotá, día 31 en febrero)
- [x] Rendimiento con 4 años de datos (más de 12 000 movimientos): cálculos y pantallas
- [x] Una sola consulta compartida a la base y el historial por tandas (B-17, B-18)
- [x] Auditoría de objetivos táctiles (44 px) y pantalla de 320 px (B-20, B-21)
- [x] Uso completo con teclado y foco visible
- [x] Política de seguridad de contenido (CSP) y privacidad de URL y localStorage
- [x] Revisión de errores: ninguno abierto (criterio de cierre)

## Fase 8 · contenido

- [x] Versión 1.0.0 con el canal oficial: sin franja de vista previa
- [x] Publicación solo desde `main` (las ramas ya no sobrescriben la app oficial)
- [x] Aviso único "Bienvenido a la versión oficial" para borrar o conservar los datos de prueba
- [x] Guía de uso para el dueño y documentación final (README, DEPLOYMENT con el proceso de
      cambios, versiones y reversión)
- [ ] URL pública con la versión oficial: se cumple al fusionar el Pull Request de esta fase
- [ ] Etiqueta y versión `v1.0.0` en GitHub, después de fusionar (la crea el dueño en Releases o
      el asistente si se lo pide)
