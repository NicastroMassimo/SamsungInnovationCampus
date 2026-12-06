import { useEffect, useState } from 'react';
import { ChatPage } from './components/chat/ChatPage';
import { AppLayout } from './components/layout/AppLayout';
import { EditorPage } from './components/editor/EditorPage';
import { LibraryPage } from './components/library/LibraryPage';
import { OnboardingPage } from './components/onboarding/OnboardingPage';
import { PdfImporter } from './components/pdf/PdfImporter';
import { SettingsPage } from './components/settings/SettingsPage';
import { ExamplesPage } from './components/style/ExamplesPage';
import { StylePage } from './components/style/StylePage';
import { TrashPage } from './components/trash/TrashPage';
import { navigate, useHashRoute } from './hooks/useHashRoute';
import { useSettings } from './hooks/useSettings';
import { schemaRepository } from './repositories/schema-repository';
import { styleProfileRepository } from './repositories/style-repository';
import { isExistingUser } from './services/onboarding';

export default function App() {
  const route = useHashRoute();
  const { settings, loaded, updateSettings } = useSettings();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!loaded || ready) return;
    let active = true;
    void (async () => {
      try {
        const [schemas, profile] = await Promise.all([schemaRepository.list(), styleProfileRepository.getActiveReadOnly()]);
        if (!active) return;
        if (!settings.onboardingDone) {
          if (profile && isExistingUser(schemas.length, profile)) updateSettings({ onboardingDone: true });
          else navigate({ page: 'onboarding' });
        }
      } catch {
        /* se IndexedDB non risponde, mostriamo comunque il carosello se la presentazione non è ancora fatta */
        if (active && !settings.onboardingDone) navigate({ page: 'onboarding' });
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [loaded, ready, settings.onboardingDone, updateSettings]);

  if (!ready) return null;
  if (route.page === 'onboarding') return <OnboardingPage />;

  return (
    <AppLayout route={route}>
      {route.page === 'chat' && <ChatPage key={route.conversationId ?? 'nuova'} conversationId={route.conversationId} />}
      {route.page === 'library' && (
        <LibraryPage key={`${route.subjectId ?? 'tutte'}:${route.tab ?? 'schemi'}`} subjectId={route.subjectId} initialTab={route.tab} />
      )}
      {route.page === 'editor' && <EditorPage key={route.schemaId} schemaId={route.schemaId} />}
      {route.page === 'import' && <PdfImporter key={route.documentId ?? 'new'} documentId={route.documentId} />}
      {route.page === 'settings' && <SettingsPage />}
      {route.page === 'style' && <StylePage />}
      {route.page === 'examples' && <ExamplesPage />}
      {route.page === 'trash' && <TrashPage />}
    </AppLayout>
  );
}
