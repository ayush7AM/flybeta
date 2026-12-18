import { createContext, useCallback, useContext, useEffect, useId } from 'react';

/**
 * Shared plumbing between <LessonSteps> and the activities inside a lesson.
 *
 * Every activity (quick check, sort-it, pick-the-word, buckets) registers
 * itself with the step it sits in. The step's "Next" button stays locked
 * until every activity on that step has been solved (or revealed).
 *
 * Outside a <LessonSteps> (e.g. a preview) the hooks are harmless no-ops.
 */
export const StepIndexContext = createContext(null);
export const ActivityRegistryContext = createContext(null);

// Fixed ink for text sitting on fixed light backgrounds, so dark mode
// (where --color-ink turns light) never makes it unreadable.
export const INK = '#111111';

export function useActivity() {
  const step = useContext(StepIndexContext);
  const registry = useContext(ActivityRegistryContext);
  const id = useId();

  useEffect(() => {
    if (!registry || step === null) return undefined;
    registry.register(id, step);
    return () => registry.unregister(id);
  }, [registry, step, id]);

  return useCallback(
    (firstTry = false) => registry?.complete(id, firstTry),
    [registry, id],
  );
}

/** Split an attribute list like "a|b|c" into trimmed, non-empty items. */
export function splitList(value) {
  return String(value || '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Fisher–Yates shuffle that never returns the original order (when possible). */
export function shuffled(items) {
  if (items.length < 2) return [...items];
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    if (copy.some((item, i) => item !== items[i])) return copy;
  }
  return [...items].reverse();
}
