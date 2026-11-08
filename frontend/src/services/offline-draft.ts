/**
 * BOZZA OFFLINE (senza AI)
 * ------------------------
 * Finché il backend NLP/AI non è collegato, permette comunque di creare uno
 * schema dai paragrafi di un PDF e lavorarci a mano nelle 3 viste.
 *
 * È volutamente semplice: se lo studente ha evidenziato delle parole chiave
 * sul PDF tiene solo quelle; altrimenti barra le parole "vuote" più comuni
 * (articoli, preposizioni, congiunzioni, ausiliari) da una lista fissa.
 * L'analisi vera (spaCy + KeyBERT + LLM) la farà il backend.
 */
import type { CaviardageToken, Granularity, StudyBlock, StudySchema, TextVariants, ViewType } from '../domain/study-schema';
import { newId } from './schema-service';

/** Parole funzionali italiane frequenti (barrate in automatico). */
const FUNCTION_WORDS = new Set(
  (
    "il lo la i gli le un uno una l' un' " +
    'di a da in con su per tra fra del dello della dei degli delle al allo alla ai agli alle ' +
    'dal dallo dalla dai dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle ' +
    "dell' all' dall' nell' sull' " +
    'e ed o oppure ma però che cui quale quali anche come se ne ci si non più ' +
    'è sono era erano fu furono sia siano essere stato stata stati state ha hanno aveva avevano avere ' +
    'questo questa questi queste quello quella quelli quelle suo sua suoi sue loro'
  ).split(/\s+/),
);

/** Divide un paragrafo in parole e punteggiatura, separando le elisioni (l'arte -> l' + arte). */
export function tokenizeItalian(text: string): string[] {
  return text
    .replace(/([,.;:!?()«»"])/g, ' $1 ')
    .replace(/([A-Za-zÀ-ÿ]+['’])/g, '$1 ')
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Normalizza una parola per confrontarla con le parole chiave scelte sul PDF:
 * minuscolo, senza punteggiatura, senza elisione ("l'arte" -> "arte").
 */
export function normalizeWord(word: string): string {
  const lower = word.toLowerCase().replace(/’/g, "'");
  const afterElision = lower.includes("'") ? lower.slice(lower.lastIndexOf("'") + 1) : lower;
  return afterElision.replace(/[^\p{L}\p{N}]/gu, '');
}

function buildTokens(blockNo: number, paragraph: string, keywords?: Set<string>): CaviardageToken[] {
  const useKeywords = !!keywords && keywords.size > 0;
  return tokenizeItalian(paragraph).map((word, i) => {
    const isPunct = /^[,.;:!?()«»"]$/.test(word);
    const isFunction = FUNCTION_WORDS.has(word.toLowerCase().replace('’', "'"));
    // Se lo studente ha evidenziato parole chiave sul PDF, teniamo solo quelle
    const kept = useKeywords ? !isPunct && keywords.has(normalizeWord(word)) : !isPunct && !isFunction;
    return {
      id: `b${blockNo}_t${i + 1}`,
      text: word,
      kept,
      pos: isPunct ? 'PUNCT' : isFunction ? 'FUNC' : undefined,
      role: useKeywords && kept ? 'concept' : undefined,
    };
  });
}

/** Un paragrafo da schematizzare, con le eventuali parole chiave evidenziate dallo studente. */
export interface DraftParagraph {
  text: string;
  keywords?: string[];
}

const firstWords = (words: string[], n: number) => words.slice(0, n).join(' ');

export function createOfflineDraft(
  paragraphs: (string | DraftParagraph)[],
  options: {
    title: string;
    sourceDocumentId?: string;
    styleProfileId?: string;
    activeView?: ViewType;
    granularity?: Granularity;
  },
): StudySchema {
  const now = new Date().toISOString();
  const level = options.granularity ?? 'keyword';
  let y = 40;

  const blocks: StudyBlock[] = paragraphs.map((item, i) => {
    const n = i + 1;
    const { text: paragraph, keywords } = typeof item === 'string' ? { text: item, keywords: undefined } : item;
    const tokens = buildTokens(n, paragraph, keywords && new Set(keywords.map(normalizeWord).filter(Boolean)));
    const keptWords = tokens.filter((t) => t.kept).map((t) => t.text);
    const allWords = tokens.filter((t) => t.pos !== 'PUNCT').map((t) => t.text);

    // Ancora = prima parola tenuta; concetto = parole tenute successive.
    const anchor = keptWords[0] ?? '';
    const center: TextVariants = {
      keyword: firstWords(keptWords.slice(1), 4),
      phrase: firstWords(allWords, 10),
      full: paragraph,
    };
    const answer: TextVariants = { keyword: '', phrase: '', full: '' };
    const blockId = `block_${String(n).padStart(2, '0')}`;
    const nodeY = y;
    y += 200;

    return {
      id: blockId,
      order: n,
      sourceParagraph: paragraph,
      caviardageTokens: tokens,
      mariaRow: {
        leftAnchor: anchor,
        centerConcept: { activeLevel: level, variants: center },
        logicalOperator: '→',
        rightTarget: { isTriggerQuestion: false, questionText: '', answerVariants: answer, activeLevel: level, isRevealed: false },
        subRows: [],
      },
      graphRepresentation: {
        nodes: [
          {
            id: `${blockId}_n1`,
            kind: 'anchor',
            activeLevel: level,
            variants: { keyword: anchor, phrase: anchor, full: anchor },
            position: { x: 40, y: nodeY },
          },
          { id: `${blockId}_n2`, kind: 'concept', activeLevel: level, variants: center, position: { x: 420, y: nodeY } },
        ],
        edges: [{ id: `${blockId}_e1`, source: `${blockId}_n1`, target: `${blockId}_n2`, label: '' }],
      },
    };
  });

  return {
    id: newId('schema'),
    title: options.title,
    createdAt: now,
    updatedAt: now,
    sourceDocumentId: options.sourceDocumentId,
    styleProfileId: options.styleProfileId,
    activeView: options.activeView ?? 'caviardage',
    defaultGranularity: level,
    blocks,
  };
}
