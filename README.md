# Finanzas Personales

Aplicación web progresiva (PWA) de finanzas personales, pensada primero para iPhone y también
usable desde el computador. Funciona sin conexión y **sin servidor**: todos los datos se guardan
solo en el dispositivo, en IndexedDB.

> **Estado:** vista previa · Fase 5. Ya permite cuentas, ingresos, gastos, transferencias,
> tarjetas de crédito, deudas, presupuestos, metas de ahorro, movimientos programados,
> suscripciones, calendario, reportes con gráficos, exportar a CSV y exportar una copia. Falta la
> restauración de copias (Fase 6). No registres datos reales hasta la versión oficial. Ver [docs/ROADMAP.md](docs/ROADMAP.md).

## Qué hace (cuando esté completa)

Ingresos, gastos, cuentas y billeteras (Nequi, Daviplata…), transferencias, tarjetas de crédito,
deudas y préstamos, presupuestos, metas de ahorro, suscripciones, calendario financiero,
estadísticas y copias de seguridad para cambiar de teléfono sin perder información.
Configurada para Colombia: pesos (COP), `DD/MM/AAAA`, zona America/Bogota.

## Privacidad

- Los datos financieros **nunca** salen del dispositivo ni se suben a GitHub.
- El repositorio solo contiene código. Un control de CI impide subir archivos de respaldo.
- La app no hace peticiones a terceros (ni fuentes, ni analítica).
- IndexedDB no está cifrado por sí solo: quien tenga tu dispositivo desbloqueado puede abrir la app.

## Uso en iPhone

1. Abre la URL en **Safari**.
2. Toca **Compartir → Agregar a pantalla de inicio**.
3. Usa siempre la app instalada: guarda sus datos aparte de Safari.

## Desarrollo

Requisitos: Node.js 22 o superior.

```bash
npm install
npm run dev          # servidor de desarrollo
npm run verify       # todo: control de datos, lint, tipos, pruebas, build y E2E
```

| Comando              | Qué hace                                              |
| -------------------- | ----------------------------------------------------- |
| `npm run build`      | Compila a `dist/` con la ruta `/finanzas-personales/` |
| `npm run preview`    | Sirve la compilación localmente                       |
| `npm run lint`       | ESLint y Prettier                                     |
| `npm run check`      | Verificación de tipos (svelte-check)                  |
| `npm run test`       | Pruebas unitarias y de integración (Vitest)           |
| `npm run test:e2e`   | Pruebas E2E (Playwright, Chromium y WebKit)           |
| `npm run guard:data` | Falla si hay respaldos o secretos en el repositorio   |

## Documentación

- [ROADMAP](docs/ROADMAP.md) · fases y progreso
- [ARCHITECTURE](docs/ARCHITECTURE.md) · arquitectura técnica
- [DATABASE](docs/DATABASE.md) · estructura de datos
- [BUSINESS_RULES](docs/BUSINESS_RULES.md) · reglas financieras
- [TESTING](docs/TESTING.md) · pruebas realizadas
- [BUGS](docs/BUGS.md) · errores y su estado
- [DEPLOYMENT](docs/DEPLOYMENT.md) · publicación
- [CHANGELOG](CHANGELOG.md) · cambios por versión

Uso personal. Todos los derechos reservados.
