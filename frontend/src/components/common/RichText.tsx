/**
 * Mostra un testo che può contenere **grassetto** (stile Markdown minimo).
 * Il grassetto evidenzia i concetti chiave, come consigliato dalla BDA.
 */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? (
          <strong key={i} className="font-semibold">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

/** Rimuove i marcatori ** (es. per anteprime testuali). */
export const stripBold = (text: string) => text.replace(/\*\*/g, '');
