import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ChatProvider } from './hooks/useChat';
import { SettingsProvider } from './hooks/useSettings';
import { StyleAnalysisProvider } from './hooks/useStyleAnalysis';
import './index.css';

// Service worker PWA: rende l'app installabile e utilizzabile offline.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <SettingsProvider>
        <StyleAnalysisProvider>
          <ChatProvider>
            <App />
          </ChatProvider>
        </StyleAnalysisProvider>
      </SettingsProvider>
    </ErrorBoundary>
  </StrictMode>,
);
