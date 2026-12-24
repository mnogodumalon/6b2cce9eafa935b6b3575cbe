// Auto-generated. Per-entity form-enhancements config for "Buchungen".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["kunde", "geraet", {"row": ["von", "bis"]}, "status", "gesamtpreis", "lieferung"],
  defaults: {
    'von': { kind: 'today' },
    'bis': { kind: 'todayOffset', days: 3 },
    'status': { kind: 'lookup', key: 'angefragt', label: 'Angefragt' },
  },
  computed: {
    '_buchung_dauer_tage': { kind: 'dateDiff', from: 'von', to: 'bis', unit: 'days' },
  },
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
