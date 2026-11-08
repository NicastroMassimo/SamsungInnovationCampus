import type { StudySchema } from '../../domain/study-schema';
import type { Recipe } from '../../services/schema-service';

/** Proprietà comuni alle 3 viste: lo stesso schema e la stessa funzione di modifica. */
export interface ViewProps {
  schema: StudySchema;
  apply: (recipe: Recipe, options?: { history?: boolean }) => void;
  /** Studio Attivo: le risposte alle domande-trigger sono nascoste finché non svelate. */
  activeStudyMode: boolean;
}
