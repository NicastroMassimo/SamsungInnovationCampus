/**
 * ERROR BOUNDARY GLOBALE
 * ----------------------
 * Impedisce che un errore imprevisto di rendering lasci lo studente su una schermata bianca.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[marIA] Errore imprevisto:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-6 text-ink">
        <div className="flex max-w-md flex-col gap-4 rounded-2xl border border-line bg-surface p-6 shadow-lg">
          <h1 className="text-2xl font-bold">Qualcosa è andato storto</h1>
          <p className="text-sm leading-relaxed text-ink-soft">
            I tuoi schemi e i tuoi stili restano al sicuro nel browser. Puoi tornare subito alla schermata principale o ricaricare la pagina.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/';
                this.setState({ error: null });
              }}
              className="min-h-10 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:opacity-90"
            >
              Torna alla home
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-10 rounded-xl border border-line bg-paper px-4 py-2 text-sm font-semibold hover:bg-surface-2"
            >
              Ricarica pagina
            </button>
          </div>
        </div>
      </div>
    );
  }
}
