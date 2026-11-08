import { useEffect } from 'react';
import { AppLayout } from './components/layout/AppLayout';
import { EditorPage } from './components/editor/EditorPage';
import { LibraryPage } from './components/library/LibraryPage';
import { PdfImporter } from './components/pdf/PdfImporter';
import { SettingsPage } from './components/settings/SettingsPage';
import { StyleProfilePage } from './components/style-trainer/StyleProfilePage';
import { useHashRoute } from './hooks/useHashRoute';
import { styleProfileRepository } from './repositories/style-repository';

export default function App() {
  const route = useHashRoute();

  // Primo avvio: crea il profilo "Stile Maria" se non esiste ancora.
  useEffect(() => {
    void styleProfileRepository.ensureDefaults();
  }, []);

  return (
    <AppLayout route={route}>
      {route.page === 'library' && <LibraryPage />}
      {route.page === 'editor' && <EditorPage key={route.schemaId} schemaId={route.schemaId} />}
      {route.page === 'import' && <PdfImporter key={route.documentId ?? 'new'} documentId={route.documentId} />}
      {route.page === 'settings' && <SettingsPage />}
      {route.page === 'style' && <StyleProfilePage />}
    </AppLayout>
  );
}
