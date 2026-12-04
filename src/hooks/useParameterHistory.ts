import { useCallback, useRef, useState } from 'react';

interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

export interface ParameterHistory<T> {
  state: T;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  /**
   * Apply a state update while recording a snapshot in undo history.
   * Pass a `coalesceKey` (e.g., slider parameter name) to merge rapid consecutive
   * changes to the same control within `coalesceMs` into a single undo step.
   */
  set: (
    updater: T | ((prev: T) => T),
    options?: {
      coalesceKey?: string;
      coalesceMs?: number;
      skipHistory?: boolean;
      isEqual?: (a: T, b: T) => boolean;
    }
  ) => void;
  undo: () => boolean;
  redo: () => boolean;
  clearHistory: () => void;
}

const DEFAULT_MAX_HISTORY = 80;
const DEFAULT_COALESCE_MS = 550;

export function useParameterHistory<T>(
  initialValue: T | (() => T),
  maxHistory = DEFAULT_MAX_HISTORY
): ParameterHistory<T> {
  const [history, setHistory] = useState<HistoryState<T>>(() => ({
    past: [],
    present: typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue,
    future: [],
  }));

  const lastEditRef = useRef<{ key: string | null; time: number }>({
    key: null,
    time: 0,
  });

  const countsRef = useRef<{ past: number; future: number }>({
    past: 0,
    future: 0,
  });
  countsRef.current = {
    past: history.past.length,
    future: history.future.length,
  };

  const set = useCallback(
    (
      updater: T | ((prev: T) => T),
      options?: {
        coalesceKey?: string;
        coalesceMs?: number;
        skipHistory?: boolean;
        isEqual?: (a: T, b: T) => boolean;
      }
    ) => {
      const now = Date.now();
      const coalesceKey = options?.coalesceKey ?? null;
      const coalesceMs = options?.coalesceMs ?? DEFAULT_COALESCE_MS;
      const skipHistory = options?.skipHistory ?? false;
      const isEqual = options?.isEqual;

      setHistory((curr) => {
        const nextPresent =
          typeof updater === 'function'
            ? (updater as (prev: T) => T)(curr.present)
            : updater;

        if (Object.is(nextPresent, curr.present) || (isEqual && isEqual(curr.present, nextPresent))) {
          return curr;
        }

        if (skipHistory) {
          lastEditRef.current = { key: null, time: 0 };
          return { ...curr, present: nextPresent };
        }

        const shouldCoalesce =
          coalesceKey !== null &&
          lastEditRef.current.key === coalesceKey &&
          now - lastEditRef.current.time <= coalesceMs &&
          curr.past.length > 0;

        lastEditRef.current = { key: coalesceKey, time: now };

        if (shouldCoalesce) {
          return {
            past: curr.past,
            present: nextPresent,
            future: [],
          };
        }

        const nextPast =
          curr.past.length >= maxHistory
            ? [...curr.past.slice(curr.past.length - maxHistory + 1), curr.present]
            : [...curr.past, curr.present];

        return {
          past: nextPast,
          present: nextPresent,
          future: [],
        };
      });
    },
    [maxHistory]
  );

  const undo = useCallback(() => {
    if (countsRef.current.past === 0) return false;
    lastEditRef.current = { key: null, time: 0 };
    setHistory((curr) => {
      if (curr.past.length === 0) return curr;
      const previous = curr.past[curr.past.length - 1];
      const nextPast = curr.past.slice(0, -1);
      const nextFuture = [curr.present, ...curr.future].slice(0, maxHistory);
      return {
        past: nextPast,
        present: previous,
        future: nextFuture,
      };
    });
    return true;
  }, [maxHistory]);

  const redo = useCallback(() => {
    if (countsRef.current.future === 0) return false;
    lastEditRef.current = { key: null, time: 0 };
    setHistory((curr) => {
      if (curr.future.length === 0) return curr;
      const next = curr.future[0];
      const nextFuture = curr.future.slice(1);
      const nextPast = [...curr.past, curr.present].slice(-maxHistory);
      return {
        past: nextPast,
        present: next,
        future: nextFuture,
      };
    });
    return true;
  }, [maxHistory]);

  const clearHistory = useCallback(() => {
    lastEditRef.current = { key: null, time: 0 };
    setHistory((curr) => ({
      past: [],
      present: curr.present,
      future: [],
    }));
  }, []);

  return {
    state: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undoCount: history.past.length,
    redoCount: history.future.length,
    set,
    undo,
    redo,
    clearHistory,
  };
}
