import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { processBook } from '../lib/books';
import type { Book } from '../lib/types';
import { useAuth } from './AuthContext';

interface JobState {
  progress: number;
  stage: string;
}

interface ProcessingState {
  jobs: Record<string, JobState>;
  isRunning: (bookId: string) => boolean;
  start: (book: Book, file?: Blob) => Promise<void>;
  onFinished: (cb: () => void) => () => void;
}

const ProcessingContext = createContext<ProcessingState | null>(null);

/** Runs book processing in the background (kept alive while the user navigates inside the app). */
export function ProcessingProvider({ children }: { children: ReactNode }) {
  const { targetLanguage } = useAuth();
  const [jobs, setJobs] = useState<Record<string, JobState>>({});
  const running = useRef(new Set<string>());
  const listeners = useRef(new Set<() => void>());

  const start = useCallback(
    async (book: Book, file?: Blob) => {
      if (running.current.has(book.id)) return;
      running.current.add(book.id);
      setJobs((j) => ({ ...j, [book.id]: { progress: 0, stage: 'Подготовка' } }));
      try {
        await processBook(book, targetLanguage, (id, progress, stage) => setJobs((j) => ({ ...j, [id]: { progress, stage } })), file);
      } catch (e) {
        console.error('Processing failed', e);
      } finally {
        running.current.delete(book.id);
        setJobs((j) => {
          const next = { ...j };
          delete next[book.id];
          return next;
        });
        listeners.current.forEach((l) => l());
      }
    },
    [targetLanguage],
  );

  const onFinished = useCallback((cb: () => void) => {
    listeners.current.add(cb);
    return () => {
      listeners.current.delete(cb);
    };
  }, []);

  return (
    <ProcessingContext.Provider value={{ jobs, isRunning: (id) => running.current.has(id), start, onFinished }}>{children}</ProcessingContext.Provider>
  );
}

export function useProcessing(): ProcessingState {
  const ctx = useContext(ProcessingContext);
  if (!ctx) throw new Error('useProcessing must be used inside ProcessingProvider');
  return ctx;
}
