import { lookupLabel } from '@/i18n';

// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
/** A raw record URL (applookup reference). NEVER render this directly
 *  in JSX — it is a URL, not a display value. Show the enriched `*Name`
 *  field or resolve it via the entity map instead. Assignable to/from
 *  string everywhere; the `& {}` keeps the alias NAME visible in tsc
 *  error messages (a plain primitive alias gets normalized away). */
export type RecordUrl = string & {};
export type GeoLocation = { lat: number; long: number; info?: string };
/** A geo value as the REST API takes it on WRITE: `info` is required there
 *  (400 illegal_field_value "must contain the key 'info'" without it). A point
 *  nobody named — the device's position, a map click — is named by its
 *  coordinates. Every write path calls this (service, public client); anything
 *  that is not a point passes through untouched. */
export function geoForWire(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const g = v as { lat?: unknown; long?: unknown; info?: unknown };
  if (typeof g.lat !== 'number' || typeof g.long !== 'number') return v;
  if (typeof g.info === 'string' && g.info.trim()) return v;
  return { ...g, info: `${g.lat.toFixed(5)}, ${g.long.toFixed(5)}` };
}

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Geraete {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    bezeichnung?: string;
    kategorie?: LookupValue;
    seriennummer?: string;
    foto?: string;
    tagespreis?: number;
    kaution?: number;
    zustand?: LookupValue;
    standort?: GeoLocation; // { lat, long, info }
  };
}

export interface Kunden {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    firma?: string;
    ansprechpartner_vorname?: string;
    ansprechpartner_nachname?: string;
    email?: string;
    telefon?: string;
    strasse?: string;
    hausnummer?: string;
    plz?: string;
    ort?: string;
  };
}

export interface Buchungen {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    kunde?: RecordUrl; // applookup -> URL zu 'Kunden' Record
    geraet?: RecordUrl; // applookup -> URL zu 'Geraete' Record
    von?: string; // Format: YYYY-MM-DD oder ISO String
    bis?: string; // Format: YYYY-MM-DD oder ISO String
    status?: LookupValue;
    gesamtpreis?: number;
    lieferung?: boolean;
  };
}

export interface Rueckgaben {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    buchung?: RecordUrl; // applookup -> URL zu 'Buchungen' Record
    rueckgabedatum?: string; // Format: YYYY-MM-DD oder ISO String
    zustand?: LookupValue;
    schaeden?: string;
    foto?: string;
    nachzahlung?: number;
  };
}

export interface Wartungen {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    geraet?: RecordUrl; // applookup -> URL zu 'Geraete' Record
    datum?: string; // Format: YYYY-MM-DD oder ISO String
    art?: string;
    kosten?: number;
    naechster_termin?: string; // Format: YYYY-MM-DD oder ISO String
  };
}

export const APP_IDS = {
  GERAETE: '6b2cce81a0641dd36090d8a2',
  KUNDEN: '6b2cce840ba34e050bc0c89b',
  BUCHUNGEN: '6b2cce852addeb98bffd3926',
  RUECKGABEN: '6b2cce85af84a71ec13fc6e6',
  WARTUNGEN: '6b2cce8643bc8d4e4b9f38a2',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'geraete': {
    kategorie: [{ key: "bagger", get label() { return lookupLabel('geraete', 'kategorie', "bagger") ?? "Bagger"; } }, { key: "ruettler", get label() { return lookupLabel('geraete', 'kategorie', "ruettler") ?? "Rüttler"; } }, { key: "geruest", get label() { return lookupLabel('geraete', 'kategorie', "geruest") ?? "Gerüst"; } }, { key: "werkzeug", get label() { return lookupLabel('geraete', 'kategorie', "werkzeug") ?? "Werkzeug"; } }],
    zustand: [{ key: "einsatzbereit", get label() { return lookupLabel('geraete', 'zustand', "einsatzbereit") ?? "Einsatzbereit"; } }, { key: "in_wartung", get label() { return lookupLabel('geraete', 'zustand', "in_wartung") ?? "In Wartung"; } }, { key: "defekt", get label() { return lookupLabel('geraete', 'zustand', "defekt") ?? "Defekt"; } }],
  },
  'buchungen': {
    status: [{ key: "angefragt", get label() { return lookupLabel('buchungen', 'status', "angefragt") ?? "Angefragt"; } }, { key: "bestaetigt", get label() { return lookupLabel('buchungen', 'status', "bestaetigt") ?? "Bestätigt"; } }, { key: "abgeholt", get label() { return lookupLabel('buchungen', 'status', "abgeholt") ?? "Abgeholt"; } }, { key: "zurueckgegeben", get label() { return lookupLabel('buchungen', 'status', "zurueckgegeben") ?? "Zurückgegeben"; } }, { key: "storniert", get label() { return lookupLabel('buchungen', 'status', "storniert") ?? "Storniert"; } }],
  },
  'rueckgaben': {
    zustand: [{ key: "einsatzbereit", get label() { return lookupLabel('rueckgaben', 'zustand', "einsatzbereit") ?? "Einsatzbereit"; } }, { key: "in_wartung", get label() { return lookupLabel('rueckgaben', 'zustand', "in_wartung") ?? "In Wartung"; } }, { key: "defekt", get label() { return lookupLabel('rueckgaben', 'zustand', "defekt") ?? "Defekt"; } }],
  },
};

// Optimistic LookupValue writes: never re-type a label — resolve the schema
// option instead (its label is a locale-aware getter; falls back to the key).
// WRONG: status: { key: 'offen', label: 'Offen' }   (frozen in one language)
// RIGHT: status: lookupOption('<appKey>', 'status', 'offen')
export function lookupOption(app: string, field: string, key: string): LookupValue {
  return LOOKUP_OPTIONS[app]?.[field]?.find(o => o.key === key) ?? { key, label: key };
}

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'geraete': {
    'bezeichnung': 'string/text',
    'kategorie': 'lookup/select',
    'seriennummer': 'string/text',
    'foto': 'file',
    'tagespreis': 'number',
    'kaution': 'number',
    'zustand': 'lookup/radio',
    'standort': 'geo',
  },
  'kunden': {
    'firma': 'string/text',
    'ansprechpartner_vorname': 'string/text',
    'ansprechpartner_nachname': 'string/text',
    'email': 'string/email',
    'telefon': 'string/tel',
    'strasse': 'string/text',
    'hausnummer': 'string/text',
    'plz': 'string/text',
    'ort': 'string/text',
  },
  'buchungen': {
    'kunde': 'applookup/select',
    'geraet': 'applookup/select',
    'von': 'date/date',
    'bis': 'date/date',
    'status': 'lookup/select',
    'gesamtpreis': 'number',
    'lieferung': 'bool',
  },
  'rueckgaben': {
    'buchung': 'applookup/select',
    'rueckgabedatum': 'date/date',
    'zustand': 'lookup/select',
    'schaeden': 'string/textarea',
    'foto': 'file',
    'nachzahlung': 'number',
  },
  'wartungen': {
    'geraet': 'applookup/select',
    'datum': 'date/date',
    'art': 'string/text',
    'kosten': 'number',
    'naechster_termin': 'date/date',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateGeraete = StripLookup<Geraete['fields']>;
export type CreateKunden = StripLookup<Kunden['fields']>;
export type CreateBuchungen = StripLookup<Buchungen['fields']>;
export type CreateRueckgaben = StripLookup<Rueckgaben['fields']>;
export type CreateWartungen = StripLookup<Wartungen['fields']>;