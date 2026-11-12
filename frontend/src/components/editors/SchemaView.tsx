/**
 * Sceglie l'editor giusto per il tipo di schema: testo, tela o tabella.
 * Con `readOnly` diventa un'anteprima (usata nella scelta dello stile).
 */
import { getSchemaType } from '../../domain/catalog';
import type { StudySchema } from '../../domain/study-schema';
import type { Recipe } from '../../services/schema-ops';
import { CanvasEditor, type CanvasExporter } from './CanvasEditor';
import { TableEditor } from './TableEditor';
import { TextEditor } from './TextEditor';

interface Props {
  schema: StudySchema;
  apply?: (recipe: Recipe, options?: { history?: boolean }) => void;
  readOnly?: boolean;
  focusedId?: string | null;
  onFocusChange?: (id: string | null) => void;
  onExporterReady?: (exporter: CanvasExporter | null) => void;
  canvasHeight?: number | string;
}

export function SchemaView({ canvasHeight, ...props }: Props) {
  const editor = getSchemaType(props.schema.schemaType).editor;
  if (editor === 'canvas') return <CanvasEditor {...props} height={canvasHeight ?? (props.readOnly ? 360 : '72vh')} />;
  if (editor === 'table') return <TableEditor schema={props.schema} apply={props.apply} readOnly={props.readOnly} />;
  return <TextEditor schema={props.schema} apply={props.apply} readOnly={props.readOnly} focusedId={props.focusedId} onFocusChange={props.onFocusChange} />;
}
