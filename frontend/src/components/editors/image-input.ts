/**
 * Legge un'immagine scelta dal dispositivo, rifiuta formati non sicuri (es. SVG) e la
 * ridimensiona (lato lungo max 1200 px), così lo schema salvato in IndexedDB resta leggero.
 */
const MAX_SIDE = 1200;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export async function readImageFile(file: File): Promise<string> {
  const lowerName = file.name.toLowerCase();
  if (file.type === 'image/svg+xml' || lowerName.endsWith('.svg') || (file.type && !ALLOWED_TYPES.has(file.type))) {
    throw new Error('Formato immagine non supportato. Usa PNG, JPG, WebP o GIF.');
  }
  const original = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Non riesco a leggere l’immagine.'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Il file non è un’immagine valida.'));
    el.src = original;
  });
  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error('Il file non è un’immagine valida.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return original;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return file.type === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85);
}
