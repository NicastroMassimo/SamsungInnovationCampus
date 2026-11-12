import { useEffect } from 'react';
import { AppLayout } from './components/layout/AppLayout';
import { EditorPage } from './components/editor/EditorPage';
import { LibraryPage } from './components/library/LibraryPage';
import { PdfImporter } from './components/pdf/PdfImporter';
import { SettingsPage } from './components/settings/SettingsPage';
import { StylePage } from './components/style/StylePage';
import { useHashRoute } from './hooks/useHashRoute';
import { styleProfileRepository } from './repositories/style-repository';

export default function App() {
  const route = useHashRoute();

  // Primo avvio: crea un profilo di stile vuoto se non ce n'è nessuno.
  useEffect(() => {
    void styleProfileRepository.getActive();
  }, []);

  return (
    <AppLayout route={route}>
      {route.page === 'library' && <LibraryPage />}
      {route.page === 'editor' && <EditorPage key={route.schemaId} schemaId={route.schemaId} />}
      {route.page === 'import' && <PdfImporter key={route.documentId ?? 'new'} documentId={route.documentId} />}
      {route.page === 'settings' && <SettingsPage />}
      {route.page === 'style' && <StylePage />}
    </AppLayout>
  );
}
