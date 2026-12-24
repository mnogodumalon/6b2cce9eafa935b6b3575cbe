// Auto-generated. Per-entity form-enhancements config for "Geräte".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["bezeichnung", {"row": ["kategorie", "zustand"], "cols": "1fr 1fr"}, {"row": ["tagespreis", "kaution"], "cols": "1fr 1fr"}, "seriennummer"],
  defaults: {
    'zustand': { kind: 'lookup', key: 'einsatzbereit', label: 'Einsatzbereit' },
  },
  computed: {},
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
