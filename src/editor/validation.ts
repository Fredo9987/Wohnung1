import { useMemo } from 'react';
import { validate, type ValidationResult } from '../checks/validate';
import { activeItems, useStore } from '../store/useStore';

let cache: { key: unknown[]; result: ValidationResult } | null = null;

/** Gemeinsam genutztes, gecachtes Prüfergebnis der aktiven Variante. */
export function useValidation(): ValidationResult {
  const apt = useStore((s) => s.project.apartment);
  const items = useStore(activeItems);
  const settings = useStore((s) => s.project.settings);
  const dragging = useStore((s) => s.dragging);
  return useMemo(() => {
    const key = [apt, items, settings, dragging];
    if (cache && cache.key.every((k, i) => k === key[i])) return cache.result;
    const result = validate(apt, items, settings, { walkability: !dragging });
    cache = { key, result };
    return result;
  }, [apt, items, settings, dragging]);
}
