/**
 * Passaggio temporaneo di un PDF allegato dalla Chat a "Selezione avanzata PDF",
 * così lo studente non deve ricaricare lo stesso file dal computer una seconda volta.
 */
let pendingPdfFile: File | null = null;

export function setPendingPdf(file: File | null) {
  pendingPdfFile = file;
}

export function consumePendingPdf(): File | null {
  const file = pendingPdfFile;
  pendingPdfFile = null;
  return file;
}
