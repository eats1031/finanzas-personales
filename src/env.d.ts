/// <reference types="svelte" />
/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Versión de la app, tomada de package.json en la compilación. */
declare const __APP_VERSION__: string;
/** Canal de publicación: "preview" hasta la versión oficial de la Fase 8. */
declare const __APP_CHANNEL__: string;

interface Navigator {
  /** Propiedad no estándar de Safari en iOS: true cuando la app corre instalada. */
  readonly standalone?: boolean;
}
