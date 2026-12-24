/**
 * Field rules — GENERATED from the app metadata. Do not edit.
 *
 * The mechanical truth about every field: what kind it is, whether the
 * platform's base view marks it required, which lookup keys exist, where an
 * applookup points, what the label is. `useStepForm` validates against these
 * rules and phrases its messages with the real labels; `toWirePayload` uses
 * them to shape the create payload; `SHAPES` tells a page which input FORM
 * fits the data (a date pair wants a calendar, not two fields) — it is a
 * signal, not a gate.
 */
import { appLabel, fieldLabel, lookupLabel } from '@/i18n';
import { formatDate, formatDateTime } from '@/lib/formatters';
import { policyLabel } from './policy';
import { LOOKUP_OPTIONS } from '@/types/app';

export type EntityKey = 'geraete' | 'kunden' | 'buchungen' | 'rueckgaben' | 'wartungen';

/** The text fields of each entity — what a search may run over (generated;
 *  `never` for an entity without text of its own, e.g. a link table). */
export interface StringFields {
  "geraete": "bezeichnung" | "seriennummer";
  "kunden": "firma" | "ansprechpartner_vorname" | "ansprechpartner_nachname" | "email" | "telefon" | "strasse" | "hausnummer" | "plz" | "ort";
  "buchungen": never;
  "rueckgaben": "schaeden";
  "wartungen": "art";
}
export type StringFieldKey<E extends EntityKey> = E extends keyof StringFields ? StringFields[E] : never;

/** The applookup fields of each entity (generated). A pick stored through
 *  `form.set` on one of these must carry its display name — at compile time
 *  (`StepForm.set`), because the review would otherwise show the id. */
export interface RecordFields {
  "geraete": never;
  "kunden": never;
  "buchungen": "kunde" | "geraet";
  "rueckgaben": "buchung";
  "wartungen": "geraet";
}
export type RecordFieldKey<E extends EntityKey> = E extends keyof RecordFields ? RecordFields[E] : never;

export type FieldKind =
  | 'text'
  | 'textarea'
  | 'email'
  | 'tel'
  | 'url'
  | 'number'
  | 'bool'
  | 'date'
  | 'datetime'
  | 'lookup'
  | 'multilookup'
  | 'record'
  | 'multirecord'
  | 'file'
  | 'geo';

export interface FieldRule {
  key: string;
  fulltype: string;
  kind: FieldKind;
  /** From the app's base view. A public page may override this per field. */
  required: boolean;
  /** Build-time label — `labelOf()` prefers the runtime i18n bundle. */
  label: string;
  /** Whether a journey may write it as a value. `file` is false: a file is UPLOADED
   *  (`form.file(key)` → FileField; the chosen file travels in the create as a data URL). */
  writable: boolean;
  maxLength?: number;
  /** lookup / multilookup: the ONLY valid write values. */
  options?: string[];
  /** record / multirecord: the target app (always) and its entity key (when inside this appgroup). */
  targetAppId?: string;
  targetEntity?: EntityKey;
  format?: 'currency';
  /** HTML autocomplete token derived from the field name (given-name, email, tel, …). */
  autoComplete?: string;
}

export interface EntityInfo {
  key: EntityKey;
  appId: string;
  label: string;
  /** PascalCase plural — `get<pascal>()` on the service. */
  pascal: string;
  /** The single-record suffix — `create<single>()` on the service. */
  single: string;
}

/** Input-form signals per entity: which data shape each field (pair) has.
 *  `range`  — two date fields that form a stay/period → AvailabilityRangePicker
 *  `choice` — a lookup with few options → ChoiceGroup pills instead of a select
 *  `record` — an applookup → EntitySelectStep with search, never a raw id field
 *  `stock`  — a quantity that has a stock/capacity counterpart → show it, warn on overshoot */
export type Shape =
  | { kind: 'range'; from: string; to: string; /** the names differ only in their from/to word: every form refuses an end before its start */ paired?: boolean }
  | { kind: 'choice'; field: string; count: number }
  | { kind: 'record'; field: string; targetEntity?: EntityKey }
  | { kind: 'stock'; field: string };

export const ENTITIES: Record<EntityKey, EntityInfo> = {
  "geraete": {
    "key": "geraete",
    "appId": "6b2cce81a0641dd36090d8a2",
    "label": "Geräte",
    "pascal": "Geraete",
    "single": "GeraeteEntry"
  },
  "kunden": {
    "key": "kunden",
    "appId": "6b2cce840ba34e050bc0c89b",
    "label": "Kunden",
    "pascal": "Kunden",
    "single": "KundenEntry"
  },
  "buchungen": {
    "key": "buchungen",
    "appId": "6b2cce852addeb98bffd3926",
    "label": "Buchungen",
    "pascal": "Buchungen",
    "single": "BuchungenEntry"
  },
  "rueckgaben": {
    "key": "rueckgaben",
    "appId": "6b2cce85af84a71ec13fc6e6",
    "label": "Rückgaben",
    "pascal": "Rueckgaben",
    "single": "RueckgabenEntry"
  },
  "wartungen": {
    "key": "wartungen",
    "appId": "6b2cce8643bc8d4e4b9f38a2",
    "label": "Wartungen",
    "pascal": "Wartungen",
    "single": "WartungenEntry"
  }
};

export const FIELD_RULES: Record<EntityKey, Record<string, FieldRule>> = {
  "geraete": {
    "bezeichnung": {
      "key": "bezeichnung",
      "fulltype": "string/text",
      "kind": "text",
      "required": true,
      "label": "Bezeichnung",
      "writable": true,
      "maxLength": 4000
    },
    "kategorie": {
      "key": "kategorie",
      "fulltype": "lookup/select",
      "kind": "lookup",
      "required": true,
      "label": "Kategorie",
      "writable": true,
      "options": [
        "bagger",
        "ruettler",
        "geruest",
        "werkzeug"
      ]
    },
    "seriennummer": {
      "key": "seriennummer",
      "fulltype": "string/text",
      "kind": "text",
      "required": false,
      "label": "Seriennummer",
      "writable": true,
      "maxLength": 4000
    },
    "foto": {
      "key": "foto",
      "fulltype": "file",
      "kind": "file",
      "required": false,
      "label": "Foto",
      "writable": false
    },
    "tagespreis": {
      "key": "tagespreis",
      "fulltype": "number",
      "kind": "number",
      "required": true,
      "label": "Tagespreis (€)",
      "writable": true,
      "format": "currency"
    },
    "kaution": {
      "key": "kaution",
      "fulltype": "number",
      "kind": "number",
      "required": false,
      "label": "Kaution (€)",
      "writable": true,
      "format": "currency"
    },
    "zustand": {
      "key": "zustand",
      "fulltype": "lookup/radio",
      "kind": "lookup",
      "required": true,
      "label": "Zustand",
      "writable": true,
      "options": [
        "einsatzbereit",
        "in_wartung",
        "defekt"
      ]
    },
    "standort": {
      "key": "standort",
      "fulltype": "geo",
      "kind": "geo",
      "required": false,
      "label": "Standort",
      "writable": true
    }
  },
  "kunden": {
    "firma": {
      "key": "firma",
      "fulltype": "string/text",
      "kind": "text",
      "required": true,
      "label": "Firma",
      "writable": true,
      "maxLength": 4000,
      "autoComplete": "organization"
    },
    "ansprechpartner_vorname": {
      "key": "ansprechpartner_vorname",
      "fulltype": "string/text",
      "kind": "text",
      "required": true,
      "label": "Vorname Ansprechpartner",
      "writable": true,
      "maxLength": 4000,
      "autoComplete": "given-name"
    },
    "ansprechpartner_nachname": {
      "key": "ansprechpartner_nachname",
      "fulltype": "string/text",
      "kind": "text",
      "required": true,
      "label": "Nachname Ansprechpartner",
      "writable": true,
      "maxLength": 4000,
      "autoComplete": "family-name"
    },
    "email": {
      "key": "email",
      "fulltype": "string/email",
      "kind": "email",
      "required": false,
      "label": "E-Mail",
      "writable": true,
      "autoComplete": "email"
    },
    "telefon": {
      "key": "telefon",
      "fulltype": "string/tel",
      "kind": "tel",
      "required": false,
      "label": "Telefon",
      "writable": true,
      "autoComplete": "tel"
    },
    "strasse": {
      "key": "strasse",
      "fulltype": "string/text",
      "kind": "text",
      "required": false,
      "label": "Straße",
      "writable": true,
      "maxLength": 4000,
      "autoComplete": "address-line1"
    },
    "hausnummer": {
      "key": "hausnummer",
      "fulltype": "string/text",
      "kind": "text",
      "required": false,
      "label": "Hausnummer",
      "writable": true,
      "maxLength": 4000
    },
    "plz": {
      "key": "plz",
      "fulltype": "string/text",
      "kind": "text",
      "required": false,
      "label": "Postleitzahl",
      "writable": true,
      "maxLength": 4000,
      "autoComplete": "postal-code"
    },
    "ort": {
      "key": "ort",
      "fulltype": "string/text",
      "kind": "text",
      "required": false,
      "label": "Ort",
      "writable": true,
      "maxLength": 4000,
      "autoComplete": "address-level2"
    }
  },
  "buchungen": {
    "kunde": {
      "key": "kunde",
      "fulltype": "applookup/select",
      "kind": "record",
      "required": true,
      "label": "Kunde",
      "writable": true,
      "targetAppId": "6b2cce840ba34e050bc0c89b",
      "targetEntity": "kunden"
    },
    "geraet": {
      "key": "geraet",
      "fulltype": "applookup/select",
      "kind": "record",
      "required": true,
      "label": "Gerät",
      "writable": true,
      "targetAppId": "6b2cce81a0641dd36090d8a2",
      "targetEntity": "geraete"
    },
    "von": {
      "key": "von",
      "fulltype": "date/date",
      "kind": "date",
      "required": true,
      "label": "Von",
      "writable": true
    },
    "bis": {
      "key": "bis",
      "fulltype": "date/date",
      "kind": "date",
      "required": true,
      "label": "Bis",
      "writable": true
    },
    "status": {
      "key": "status",
      "fulltype": "lookup/select",
      "kind": "lookup",
      "required": true,
      "label": "Status",
      "writable": true,
      "options": [
        "angefragt",
        "bestaetigt",
        "abgeholt",
        "zurueckgegeben",
        "storniert"
      ]
    },
    "gesamtpreis": {
      "key": "gesamtpreis",
      "fulltype": "number",
      "kind": "number",
      "required": false,
      "label": "Gesamtpreis (€)",
      "writable": true,
      "format": "currency"
    },
    "lieferung": {
      "key": "lieferung",
      "fulltype": "bool",
      "kind": "bool",
      "required": false,
      "label": "Lieferung",
      "writable": true
    }
  },
  "rueckgaben": {
    "buchung": {
      "key": "buchung",
      "fulltype": "applookup/select",
      "kind": "record",
      "required": true,
      "label": "Buchung",
      "writable": true,
      "targetAppId": "6b2cce852addeb98bffd3926",
      "targetEntity": "buchungen"
    },
    "rueckgabedatum": {
      "key": "rueckgabedatum",
      "fulltype": "date/date",
      "kind": "date",
      "required": true,
      "label": "Rückgabedatum",
      "writable": true
    },
    "zustand": {
      "key": "zustand",
      "fulltype": "lookup/select",
      "kind": "lookup",
      "required": true,
      "label": "Zustand",
      "writable": true,
      "options": [
        "einsatzbereit",
        "in_wartung",
        "defekt"
      ]
    },
    "schaeden": {
      "key": "schaeden",
      "fulltype": "string/textarea",
      "kind": "textarea",
      "required": false,
      "label": "Schäden",
      "writable": true
    },
    "foto": {
      "key": "foto",
      "fulltype": "file",
      "kind": "file",
      "required": false,
      "label": "Foto",
      "writable": false
    },
    "nachzahlung": {
      "key": "nachzahlung",
      "fulltype": "number",
      "kind": "number",
      "required": false,
      "label": "Nachzahlung (€)",
      "writable": true,
      "format": "currency"
    }
  },
  "wartungen": {
    "geraet": {
      "key": "geraet",
      "fulltype": "applookup/select",
      "kind": "record",
      "required": true,
      "label": "Gerät",
      "writable": true,
      "targetAppId": "6b2cce81a0641dd36090d8a2",
      "targetEntity": "geraete"
    },
    "datum": {
      "key": "datum",
      "fulltype": "date/date",
      "kind": "date",
      "required": true,
      "label": "Datum",
      "writable": true
    },
    "art": {
      "key": "art",
      "fulltype": "string/text",
      "kind": "text",
      "required": true,
      "label": "Art der Wartung",
      "writable": true,
      "maxLength": 4000
    },
    "kosten": {
      "key": "kosten",
      "fulltype": "number",
      "kind": "number",
      "required": false,
      "label": "Kosten (€)",
      "writable": true,
      "format": "currency"
    },
    "naechster_termin": {
      "key": "naechster_termin",
      "fulltype": "date/date",
      "kind": "date",
      "required": false,
      "label": "Nächster Termin",
      "writable": true
    }
  }
};

export const SHAPES: Record<EntityKey, Shape[]> = {
  "geraete": [
    {
      "kind": "choice",
      "field": "kategorie",
      "count": 4
    },
    {
      "kind": "choice",
      "field": "zustand",
      "count": 3
    }
  ],
  "kunden": [],
  "buchungen": [
    {
      "kind": "range",
      "from": "von",
      "to": "bis",
      "paired": true
    },
    {
      "kind": "choice",
      "field": "status",
      "count": 5
    },
    {
      "kind": "record",
      "field": "kunde",
      "targetEntity": "kunden"
    },
    {
      "kind": "record",
      "field": "geraet",
      "targetEntity": "geraete"
    }
  ],
  "rueckgaben": [
    {
      "kind": "choice",
      "field": "zustand",
      "count": 3
    },
    {
      "kind": "record",
      "field": "buchung",
      "targetEntity": "buchungen"
    }
  ],
  "wartungen": [
    {
      "kind": "record",
      "field": "geraet",
      "targetEntity": "geraete"
    }
  ]
};

/** The fields a record of this entity is recognised by (a person: first and
 *  last name; else its title-like text field) — the same choice the dashboard's
 *  enrichment makes for `<key>Name`. `useRecordSearch` resolves an applookup to
 *  this name (`ctx.ref('gast')` in `toItem`). */
export const DISPLAY_FIELDS: Record<EntityKey, string[]> = {
  "geraete": [
    "bezeichnung"
  ],
  "kunden": [
    "firma"
  ],
  "buchungen": [
    "status"
  ],
  "rueckgaben": [
    "schaeden"
  ],
  "wartungen": [
    "art"
  ]
};

/** The display name of a record: its display fields joined, else the first
 *  non-empty text value, else ''. */
/** A display-field value as text: strings as they are, a lookup `{ key, label }`
 *  (either door hydrates lookups to objects) by its label — an entity whose
 *  only title-like field is a lookup/select otherwise had no name at all. */
/** A date reads as a date (a target whose only readable fields are `beginn`/`ende` — Doodle KB 6),
 *  a number as a number; a record URL or a bare id is never a name (0.0.389). */
export function displayPart(v: unknown): string {
  if (typeof v === 'string') {
    const s = v.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return formatDate(s);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return formatDateTime(s);
    if (/^https?:\/\//.test(s) || /^[0-9a-f]{24}$/i.test(s)) return '';
    return s;
  }
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (v && typeof v === 'object' && 'label' in v) {
    const l = (v as { label?: unknown }).label;
    return l === null || l === undefined ? '' : String(l).trim();
  }
  return '';
}

export function displayNameOf(entity: EntityKey, fields: Record<string, unknown>): string {
  const parts = (DISPLAY_FIELDS[entity] ?? [])
    .map(k => displayPart(fields[k]))
    .filter(v => v !== '');
  if (parts.length > 0) return parts.join(' ');
  for (const [k, rule] of Object.entries(FIELD_RULES[entity] ?? {})) {
    if (rule.kind !== 'text' && rule.kind !== 'email') continue;
    const v = fields[k];
    if (typeof v === 'string' && v.trim() !== '') return v.trim();
  }
  return '';
}

export function ruleOf(entity: EntityKey, key: string): FieldRule | undefined {
  return FIELD_RULES[entity]?.[key];
}

/** The field label as the user sees it — the owner's policy label first (a
 *  public page's "Felder anpassen"), runtime bundle second, generated label last. */
export function labelOf(entity: EntityKey, key: string): string {
  const own = policyLabel(entity, key);
  if (own) return own;
  const fromBundle = fieldLabel(entity, key);
  if (fromBundle !== key) return fromBundle;
  return ruleOf(entity, key)?.label ?? key;
}

export function entityLabel(entity: EntityKey): string {
  const fromBundle = appLabel(entity);
  if (fromBundle !== entity) return fromBundle;
  return ENTITIES[entity]?.label ?? entity;
}

/** Lookup options with runtime labels — the only legitimate source of `{key,label}` pairs. */
export function optionsOf(entity: EntityKey, key: string): Array<{ key: string; label: string }> {
  const generated = (LOOKUP_OPTIONS as Record<string, Record<string, Array<{ key: string; label: string }>>>)[entity]?.[key];
  if (generated && generated.length) return generated.map(o => ({ key: o.key, label: o.label }));
  const keys = ruleOf(entity, key)?.options ?? [];
  return keys.map(k => ({ key: k, label: lookupLabel(entity, key, k) ?? k }));
}

/** „Nicht ausgefüllt“ for a required field, by its kind: a checkbox that is
 *  `false` is NOT filled — the person did not consent (live 03.11.2026: a
 *  consent page validated with the box unticked and the grant took it). Every
 *  other kind is isEmptyValue. */
export function isUnfilled(entity: EntityKey, key: string, v: unknown): boolean {
  if (ruleOf(entity, key)?.kind === 'bool') return v !== true;
  return isEmptyValue(v);
}

export function isEmptyValue(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object' && 'from' in (v as object) && 'to' in (v as object)) {
    const r = v as { from: unknown; to: unknown };
    return isEmptyValue(r.from) && isEmptyValue(r.to);
  }
  return false;
}
