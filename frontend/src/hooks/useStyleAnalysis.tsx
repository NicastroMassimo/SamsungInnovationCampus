/**
 * ANALISI DELLO STILE IN BACKGROUND
 * ---------------------------------
 * Permette di lanciare l'analisi AI direttamente da "Appunti e schemi caricati" (o dal pop-up)
 * e ricevere una notifica appena pronta, trovando subito il risultato in "Il mio stile".
 */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { analyzeStyle, type AnalyzeStyleResponse } from '../api/backend-client';
import { uploadedExamplesSignature, type StyleProfile } from '../domain/style-dna';

export interface AnalysisJob {
  profileId: string;
  profileName: string;
  status: 'analyzing' | 'done' | 'error';
  result?: AnalyzeStyleResponse;
  error?: string;
  /** Impronta delle coppie al momento dell'avvio dell'analisi. */
  analyzedSignature?: string;
  unread: boolean;
}

interface StyleAnalysisContextValue {
  job: AnalysisJob | null;
  startAnalysis: (profile: StyleProfile) => Promise<AnalyzeStyleResponse | undefined>;
  markRead: () => void;
  clearJob: () => void;
}

const StyleAnalysisContext = createContext<StyleAnalysisContextValue | null>(null);

export function StyleAnalysisProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<AnalysisJob | null>(null);

  const startAnalysis = useCallback(async (profile: StyleProfile) => {
    const sig = uploadedExamplesSignature(profile.uploadedExamples);
    setJob({ profileId: profile.id, profileName: profile.name, status: 'analyzing', analyzedSignature: sig, unread: true });
    try {
      const result = await analyzeStyle(profile);
      setJob({ profileId: profile.id, profileName: profile.name, status: 'done', result, analyzedSignature: sig, unread: true });
      return result;
    } catch (err) {
      setJob({ profileId: profile.id, profileName: profile.name, status: 'error', error: (err as Error).message, analyzedSignature: sig, unread: true });
      return undefined;
    }
  }, []);

  const markRead = useCallback(() => {
    setJob((prev) => (prev ? { ...prev, unread: false } : null));
  }, []);

  const clearJob = useCallback(() => setJob(null), []);

  return <StyleAnalysisContext.Provider value={{ job, startAnalysis, markRead, clearJob }}>{children}</StyleAnalysisContext.Provider>;
}

export function useStyleAnalysis(): StyleAnalysisContextValue {
  const ctx = useContext(StyleAnalysisContext);
  if (!ctx) {
    // Fallback sicuro per test unitari isolati senza provider
    return {
      job: null,
      startAnalysis: async (p) => analyzeStyle(p),
      markRead: () => undefined,
      clearJob: () => undefined,
    };
  }
  return ctx;
}
