/**
 * RICONOSCIMENTO AUTOMATICO DELLA MATERIA
 * ---------------------------------------
 * Confronta titolo, nome file e testo con le materie già create dallo studente
 * (e con i titoli degli schemi già salvati dentro quelle materie).
 * Funziona in locale, all'istante e senza chiamate all'AI; la scelta resta sempre modificabile.
 */
import type { Subject } from '../domain/subject';
import type { SchemaRecord } from '../repositories/db';

const STOP_WORDS = new Set([
  'della', 'delle', 'degli', 'dello', 'nella', 'nelle', 'negli', 'nello', 'sulla', 'sulle',
  'con', 'per', 'tra', 'fra', 'come', 'sono', 'essere', 'stato', 'stata', 'questo', 'questa',
  'questi', 'queste', 'quello', 'quella', 'anche', 'dopo', 'prima', 'molto', 'tutto', 'tutti',
  'lezione', 'capitolo', 'appunti', 'schema', 'schemi', 'parte', 'pagina', 'pagine', 'pdf',
]);

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function tokenize(text: string): string[] {
  return normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

/**
 * Restituisce l'id della materia più probabile tra quelle esistenti, oppure `undefined`
 * se non c'è una corrispondenza chiara (così non tira a indovinare).
 */
export function suggestSubject(
  input: { title?: string; fileName?: string; text?: string },
  subjects: Subject[],
  existingSchemas: Pick<SchemaRecord, 'title' | 'subjectId'>[] = [],
): string | undefined {
  if (subjects.length === 0) return undefined;
  const header = normalize(`${input.title ?? ''} ${input.fileName ?? ''}`);
  const sampleText = normalize((input.text ?? '').slice(0, 2500));
  const combined = `${header} ${sampleText}`.trim();
  if (combined.length < 3) return undefined;

  const headerTokens = new Set(tokenize(header));
  const textTokens = new Set(tokenize(sampleText));

  let bestId: string | undefined;
  let bestScore = 0;

  for (const subject of subjects) {
    let score = 0;
    const subNorm = normalize(subject.name).trim();
    if (!subNorm) continue;

    // Corrispondenza diretta del nome completo della materia (peso alto nel titolo/nome file)
    if (header.includes(subNorm)) score += 10;
    else if (sampleText.includes(subNorm)) score += 5;

    // Singole parole significative del nome della materia
    const subTokens = tokenize(subject.name);
    for (const tok of subTokens) {
      if (headerTokens.has(tok)) score += 5;
      else if (textTokens.has(tok)) score += 2;
      else if (tok.length >= 5) {
        // Prefisso comune (es. "biolog" -> "biologia" / "biologico")
        const stem = tok.slice(0, 5);
        for (const ht of headerTokens) if (ht.startsWith(stem)) score += 3;
        for (const tt of textTokens) if (tt.startsWith(stem)) score += 1;
      }
    }

    // Parole ricorrenti nei titoli degli schemi già salvati in questa materia
    const schemaTokens = new Set<string>();
    for (const s of existingSchemas) {
      if (s.subjectId === subject.id) {
        for (const tok of tokenize(s.title)) schemaTokens.add(tok);
      }
    }
    for (const tok of schemaTokens) {
      if (headerTokens.has(tok)) score += 3;
      else if (textTokens.has(tok)) score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestId = subject.id;
    }
  }

  return bestScore >= 3 ? bestId : undefined;
}
