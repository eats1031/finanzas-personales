/**
 * Entrega un archivo generado en el dispositivo. En iPhone usa la hoja de compartir del sistema
 * (Guardar en Archivos, AirDrop…); si no se puede, una descarga normal. Nada sale a internet.
 */
export type DeliverOutcome = 'shared' | 'downloaded' | 'cancelled';

export async function deliverFile(
  file: File,
  options: { preferShare: boolean; title: string },
): Promise<DeliverOutcome> {
  if (
    options.preferShare &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({ files: [file], title: options.title });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Si compartir falla por otra razón, se intenta la descarga normal.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
