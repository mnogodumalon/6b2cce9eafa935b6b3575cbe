/**
 * useRueckgabeErfassenFlow — the plumbing of the flow « Rückgabe erfassen », generated from the plan.
 *
 * Writes `rueckgaben`: asks `foto`, `buchung`, `zustand`, `schaeden`, `nachzahlung`, `rueckgabedatum`.
Changes `buchungen`: the record to change is picked (`flow.pick('buchungen')`), the form is prefilled with its values; ; sets `status` itself.
Changes `geraete`: the record to change is picked (`flow.pick('geraete')`), the form is prefilled with its values; asks `zustand`.
 * The hook OWNS: the form(s) with exactly these fields and the plan's required
 * ingredients, one record search per picked field (columns and filter from
 * the plan), and the submit plan with its fixed and derived values. A page
 * that only calls `flow.submit.run()` cannot write a field the plan does not
 * know — there is no way to spell it.
 *
 * YOU decide what a person notices, through the options:
 *   steps     which wizard step asks which field (default: one step per pick,
 *             then one for the typed fields, then "Prüfen" = step 5)
 *   items     how a search hit is displayed per pick (title, subtitle, status …)
 *   initial   prefills for typed fields
 *   messages  the sentence for an empty required field, per field
 *
 *   const flow = useRueckgabeErfassenFlow({
 *     steps: { buchungen: 1, geraete: 2, buchung: 3, foto: 4, zustand: 4, schaeden: 4, nachzahlung: 4, rueckgabedatum: 4 },
 *     items: { buchung: r => ({ id: r.id, title: fieldText(r, 'name') }) },
 *   });
 *   <IntentWizardShell forms={flow.forms} draftKey={flow.draftKey} …>
 *     <EntitySelectStep {...flow.picks.buchung.select} {...flow.pick('buchung')} />
 *     // the record this flow changes: <EntitySelectStep {...flow.picks.buchungen.select} {...flow.pick('buchungen')} />
 *     // the record this flow changes: <EntitySelectStep {...flow.picks.geraete.select} {...flow.pick('geraete')} />
 *     <Bound form={flow.forms.rueckgaben} name="foto" />
 *     <Bound form={flow.forms.rueckgaben} name="zustand" />
 *     <Bound form={flow.forms.rueckgaben} name="schaeden" />
 *     <Bound form={flow.forms.rueckgaben} name="nachzahlung" />
 *     <Bound form={flow.forms.rueckgaben} name="rueckgabedatum" />
 *     <Bound form={flow.forms.geraete} name="zustand" />
 *     <StepNav onNext={() => flow.validateStep(n)} />
 *     {!flow.submit.done && <SummaryStep forms={flow.formList} submit={flow.submit} />}
 *     {flow.submit.result && <SuccessStep result={flow.submit.result} forms={flow.formList} submit={flow.submit} undo={flow.undo} />}
 *   </IntentWizardShell>
 */
import { replaceRoute, routeHash } from '@/lib/host';
import { useEffect, useRef, useState } from 'react';
import { JOURNEY_RESET_EVENT, readJourneyExtra, writeJourneyExtra } from '@/lib/journey/draft';
import { DOOR_PARENTS, nounOne } from '@/config/plan';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import {
  useStepForm, useJourneySubmit, useRecordSearch,
  fieldText, fieldLookup, fieldLookups, fieldNumber, fieldDate, fieldRef,
  todayIso, nowIso, isEmptyValue, policyFixedValue, withPickPolicy, usePolicyVersion, refFilter, combineFilters,  type StepForm, type JourneyRecord, type RefContext, type SelectItemLike, type FormValues, type PlanStep, type PlanContext, type SummaryItem,} from '@/lib/journey';
import { servicePort } from '@/services/journeyPort';
import { readOnly } from '@/lib/journey/port';
import { requestWizardStep } from '@/lib/journey/useStepForm';
import { reportReadFailure } from '@/lib/journey/readFailures';
import { pickHint, whereSentence, type PickWhere } from '@/lib/journey/policy';
import { labelOf, optionsOf, type EntityKey } from '@/lib/journey/rules';
import { entityLabel } from '@/lib/journey/rules';

export type RueckgabeErfassenFieldKey = 'buchung' | 'buchungen' | 'foto' | 'geraete' | 'nachzahlung' | 'rueckgabedatum' | 'schaeden' | 'zustand';

export interface RueckgabeErfassenForms {
  rueckgaben: StepForm<'rueckgaben'>;
  buchungen: StepForm<'buchungen'>;
  geraete: StepForm<'geraete'>;
}

// Alias so the option generics stay readable.
type Key = RueckgabeErfassenFieldKey;

export interface RueckgabeErfassenFlowOptions {
  /** field → wizard step that asks it; drives „Ändern“ links and answer chips. */
  steps?: Partial<Record<Key, number>>;
  initial?: Partial<Record<Key, unknown>>;
  messages?: Partial<Record<Key, string>>;
  /** How a search hit reads — the card's title/subtitle/status per pick. */
  items?: {
    buchung?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
    buchungen?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
    geraete?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
  };
  /** A page-side narrowing per pick, on top of the plan's filter (J-3): the
   *  questions of the picked event, the open ones — `r => fieldRef(r, 'veranstaltung') === eventId`.
   *  It may read the page's state: the loaded records are narrowed again on every render. */
  where?: {
    buchung?: (record: JourneyRecord) => boolean;
    buchungen?: (record: JourneyRecord) => boolean;
    geraete?: (record: JourneyRecord) => boolean;
  };
  /** The plan's checks BEFORE the write (custom-block spec, step 2: they had no way into the send — the page may
   *  not call useJourneySubmit next to its hook): fresh reads, the sentence that refuses, or null. */
  check?: (ctx: PlanContext) => Promise<string | null | undefined> | string | null | undefined;
}

const DEFAULT_STEPS: Record<string, number> = {"buchung": 3, "buchungen": 1, "foto": 4, "geraete": 2, "nachzahlung": 4, "rueckgabedatum": 4, "schaeden": 4, "zustand": 4};
/** The door a page of this flow reads through — one stable object, no write on it. */
const flowReadPort = readOnly(servicePort);

export const RUECKGABEERFASSEN_REVIEW_STEP = 5;
// a label of the plan in the page's language
function labelIn(m: Record<string, string>): string {
  const l = (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'de';
  return m[l.slice(0, 2)] ?? m.de ?? Object.values(m)[0] ?? '';
}
// the counter-action (plan: undo) — what puts the changed record back
const UNDO_SETS: Record<string, unknown> = {"status": "abgeholt"};

function fromPick<T>(pick: { recordOf(id: string): JourneyRecord | undefined }, form: StepForm, field: string, read: (r: JourneyRecord) => T): T | undefined {
  const id = form.get(field);
  const rec = typeof id === 'string' && id ? pick.recordOf(id) : undefined;
  return rec ? read(rec) : undefined;
}
// local calendar day — the ISO-string of a Date is UTC and flips the date in the evening (J-7)
function isoDaysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Returns T, not Partial<T>: a Record's index signature is already "maybe
// absent", and Partial<Record<string, string>> does not assign to the
// Record<string, string> useStepForm wants (tsc, live 23.09.2026 — eight
// errors, one per hook, caught only in the sandbox build).
function only<T extends Record<string, unknown>>(obj: T | undefined, keys: string[]): T | undefined {
  if (!obj) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out as T;
}

function hasValues(form: StepForm, keys: readonly string[] = form.keys): boolean {
  return keys.some(k => !isEmptyValue(form.values[k]));
}
// The picked record as `?record=<id>` in the address — a reload or a shared
// address opens the flow on the same record (J-8). replaceState: no navigation.
function mirrorRecordParam(id: string | null): void {
  try {
    const [base, query = ''] = routeHash().split('?');
    const q = new URLSearchParams(query);
    if (id) q.set('record', id); else q.delete('record');
    const qs = q.toString();
    replaceRoute(`${base.slice(1)}${qs ? `?${qs}` : ''}`);
  } catch {
    /* ignore */
  }
}

export function useRueckgabeErfassenFlow(options: RueckgabeErfassenFlowOptions = {}) {
  const steps = { ...DEFAULT_STEPS, ...(options.steps ?? {}) } as Record<string, number>;
  const [buchungenTargetId, setBuchungenTargetId] = useState<string | null>(null);
  const [geraeteTargetId, setGeraeteTargetId] = useState<string | null>(null);
  const rueckgaben = useStepForm('rueckgaben', {
    fields: ["foto", "buchung", "zustand", "schaeden", "nachzahlung", "rueckgabedatum"],
    steps: only(steps, ["foto", "buchung", "zustand", "schaeden", "nachzahlung", "rueckgabedatum"]) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, ["foto", "buchung", "zustand", "schaeden", "nachzahlung", "rueckgabedatum"]),
    messages: only(options.messages as Record<string, string> | undefined, ["foto", "buchung", "zustand", "schaeden", "nachzahlung", "rueckgabedatum"]),
  });
  const buchungen = useStepForm('buchungen', {
    fields: [],
    steps: only(steps, []) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, []),
    messages: only(options.messages as Record<string, string> | undefined, []),
  });
  const geraete = useStepForm('geraete', {
    fields: ["zustand"],
    steps: only(steps, ["zustand"]) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, ["zustand"]),
    messages: only(options.messages as Record<string, string> | undefined, ["zustand"]),
  });
  const forms: RueckgabeErfassenForms = { rueckgaben, buchungen, geraete };
  // the editor of a list is not a record of its own: the review and the success
  // page read the entries (PlanStep.review), never the half-filled editor
  const formList: StepForm[] = [rueckgaben, buchungen, geraete];
  // The owner's rules after the build (intent-policies.json): a fixed value
  // for a field this flow sets itself, a narrower or wider pick — read at
  // render time, so a change works on the running application.
  usePolicyVersion();
  // a pick that belongs to another pick's record (A9): server filter + its client twin
  const dependsOn = (dep: unknown, field: string) => (typeof dep === 'string' && /^[a-f0-9]{24}$/i.test(dep) ? refFilter(field, dep) : undefined);
  const dependsWhere = (r: JourneyRecord, field: string, dep: unknown) => typeof dep !== 'string' || dep === '' || fieldRef(r, field) === dep;
  const searches = {
    buchung: useRecordSearch(servicePort, 'buchungen', withPickPolicy('buchung', {
      searchFields: [] as never,
      // only the buchungen of the geraete picked before
      filter: combineFilters("r.v_status == 'abgeholt'", dependsOn(geraeteTargetId, 'geraet')),
      where: (r: JourneyRecord) => ((fieldLookup(r, "status")?.key ?? null) === "abgeholt") && dependsWhere(r, 'geraet', geraeteTargetId) && (options.where?.buchung?.(r) ?? true),
      toItem: options.items?.buchung as never,
      claim: 'rueckgaben.buchung',
    })),
    buchungen: useRecordSearch(servicePort, 'buchungen', withPickPolicy('buchungen', {
      searchFields: [] as never,
      // only the buchungen of the geraete picked before
      filter: combineFilters("r.v_status == 'abgeholt'", dependsOn(geraeteTargetId, 'geraet')),
      where: (r: JourneyRecord) => ((fieldLookup(r, "status")?.key ?? null) === "abgeholt") && dependsWhere(r, 'geraet', geraeteTargetId) && (options.where?.buchungen?.(r) ?? true),
      toItem: options.items?.buchungen as never,
      includeTaken: true,
    })),
    geraete: useRecordSearch(servicePort, 'geraete', withPickPolicy('geraete', {
      searchFields: ["bezeichnung"] as never,
      where: options.where?.geraete,
      toItem: options.items?.geraete as never,
      includeTaken: true,
    })),
  };
  // Whether a pick offers „Neu anlegen“ is the plan's call: off for the record
  // this flow changes, for multi picks, for a catalogue entity and for an
  // entity with its own flow. The page spreads `.select` and writes no `create=`.
  // what the person sees under the search field: the rule that narrows the
  // pick (the owner's, else the plan's) — and the link that changes it
  const hintFor = (key: string, entity: EntityKey, planned: PickWhere | null) => pickHint(key, planned,
    w => whereSentence(w, f => labelOf(entity, f), (f, v) => optionsOf(entity, f).find(o => o.key === String(v))?.label ?? String(v)),
    `#/verwaltung/anwendung?line=intent:rueckgabe-erfassen:read:${entity}`);
  // a fixed value the flow sets itself, as a review row with the link that changes it
  const setting = (entity: EntityKey, field: string, value: unknown): SummaryItem => ({
    key: `setting:${entity}.${field}`, label: labelOf(entity, field),
    value: optionsOf(entity, field).find(o => o.key === String(value))?.label ?? String(value ?? ''),
    href: `#/verwaltung/anwendung?line=intent:rueckgabe-erfassen:write:${entity}.${field}`,
  });
  const picks = {
    buchung: { ...searches.buchung, select: { ...searches.buchung.select, create: false as boolean, hint: hintFor('buchung', 'buchungen', {"conditions": [{"field": "status", "op": "eq", "value": "abgeholt"}], "mode": "all"} as PickWhere | null) } },
    buchungen: { ...searches.buchungen, select: { ...searches.buchungen.select, create: false as boolean, hint: hintFor('buchungen', 'buchungen', {"conditions": [{"field": "status", "op": "eq", "value": "abgeholt"}], "mode": "all"} as PickWhere | null) } },
    geraete: { ...searches.geraete, select: { ...searches.geraete.select, create: false as boolean, hint: hintFor('geraete', 'geraete', null as PickWhere | null) } },
  };

  const plan: PlanStep[] = [
    {
      key: 'rueckgaben', entity: 'rueckgaben', form: rueckgaben, label: nounOne('rueckgaben', entityLabel('rueckgaben')), primary: true,
      // the planner's assumptions that first act here — shown once with „Passt“ / „ändern“
      notices: () => [{"assumed": "automatisch", "id": "wartung-bei-rueckgabe", "question": "Entsteht bei R\u00fcckgabe in Wartung automatisch ein Wartungseintrag?"}],
    },
    {
      key: 'buchungen', entity: 'buchungen', form: buchungen, label: nounOne('buchungen', entityLabel('buchungen')),
      updates: () => buchungenTargetId ?? undefined,
      // the review names the record this step changes; "Ändern" leads back to its pick
      target: () => buchungenTargetId
        ? { key: 'target:buchungen', label: nounOne('buchungen', entityLabel('buchungen')), value: picks.buchungen.labelOf(buchungenTargetId) ?? buchungenTargetId, step: steps.buchungen }
        : undefined,
      values: (): FormValues => ({
        status: policyFixedValue('buchungen', 'status') ?? "zurueckgegeben",
      }),

      // the review shows what this step sets itself — changeable on „Deine Anwendung“, not here
      settings: () => [setting('buchungen', 'status', policyFixedValue('buchungen', 'status') ?? "zurueckgegeben")],
    },
    {
      key: 'geraete', entity: 'geraete', form: geraete, label: nounOne('geraete', entityLabel('geraete')),
      updates: () => geraeteTargetId ?? undefined,
      // the review names the record this step changes; "Ändern" leads back to its pick
      target: () => geraeteTargetId
        ? { key: 'target:geraete', label: nounOne('geraete', entityLabel('geraete')), value: picks.geraete.labelOf(geraeteTargetId) ?? geraeteTargetId, step: steps.geraete }
        : undefined,    },
  ];

  const submit = useJourneySubmit(servicePort, plan, { draftKey: 'rueckgabe-erfassen', ...(options.check ? { check: options.check } : {}), onSuccess: (r) => {
    // EF-51: a created or changed parent record keeps its pair of doors in step (made, closed, reopened)
    for (const [k, rec] of Object.entries(r.records)) {
      const ent = plan.find(s => s.key === k)?.entity;
      if (ent && Object.values(DOOR_PARENTS).some(d => d.entity === ent)) void syncDoorsAfterWrite(ent, rec.id, rec.fields);
    }
  } });

  // A typed field the plan prefills from the picked record (`user:from_pick`),
  // still the person's to change: filled once, only while empty (PV-12)
  const prefillFrom = (pickKey: string, rec: JourneyRecord) => {
    void pickKey; void rec;
  };

  // Opened with `?<field>=<value>` for a field this flow asks — a dashboard
  // link that pre-picks the event, a form that hands the question on (J-2):
  // a typed field takes the value while it is empty (a draft wins), a pick
  // loads the record, takes it into the pick and selects it WITH its name.
  // `initial` with a bare record id gets its name the same way.
  const [linkedParams] = useState(() => new URLSearchParams(routeHash().split('?')[1] ?? ''));
  useEffect(() => {
    let on = true;
    const coerce = (form: StepForm, key: string, raw: string): unknown => {
      const kind = form.rules[key]?.kind;
      if (kind === 'number') { const n = Number(raw); return Number.isFinite(n) ? n : raw; }
      if (kind === 'bool') return raw === 'true' || raw === '1' || raw === 'ja';
      return raw;
    };
    { const v = linkedParams.get('foto'); if (v !== null && isEmptyValue(rueckgaben.get('foto'))) (rueckgaben.set as (k: string, v: unknown) => void)('foto', coerce(rueckgaben, 'foto', v)); }
    { const v = linkedParams.get('zustand'); if (v !== null && isEmptyValue(rueckgaben.get('zustand'))) (rueckgaben.set as (k: string, v: unknown) => void)('zustand', coerce(rueckgaben, 'zustand', v)); }
    { const v = linkedParams.get('schaeden'); if (v !== null && isEmptyValue(rueckgaben.get('schaeden'))) (rueckgaben.set as (k: string, v: unknown) => void)('schaeden', coerce(rueckgaben, 'schaeden', v)); }
    { const v = linkedParams.get('nachzahlung'); if (v !== null && isEmptyValue(rueckgaben.get('nachzahlung'))) (rueckgaben.set as (k: string, v: unknown) => void)('nachzahlung', coerce(rueckgaben, 'nachzahlung', v)); }
    { const v = linkedParams.get('rueckgabedatum'); if (v !== null && isEmptyValue(rueckgaben.get('rueckgabedatum'))) (rueckgaben.set as (k: string, v: unknown) => void)('rueckgabedatum', coerce(rueckgaben, 'rueckgabedatum', v)); }
    { const v = linkedParams.get('zustand'); if (v !== null && isEmptyValue(geraete.get('zustand'))) (geraete.set as (k: string, v: unknown) => void)('zustand', coerce(geraete, 'zustand', v)); }
    {
      const cur = forms.rueckgaben.get('buchung');
      const fromLink = linkedParams.get('buchung');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.rueckgaben.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('buchungen', id).then(rec => {
        if (!on || !rec) return;
        picks.buchung.adopt(rec);
        const name = picks.buchung.labelOf(rec.id) ?? rec.id;
        (forms.rueckgaben.set as (k: string, v: unknown, l?: string) => void)('buchung', rec.id, name);
        prefillFrom('buchung', rec);
      }).catch(() => undefined);
    }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, []);

  /** The record(s) this flow CHANGES: picked through {...flow.picks.<entity>.select} {...flow.pick('<entity>')};
   *  picking prefills the form with the record's current values, and the plan step updates that record. */
  const targets = {
    buchungen: {
      selectedId: buchungenTargetId,
      onSelect: (id: string) => {
        setBuchungenTargetId(id);
        const rec = picks.buchungen.recordOf(id);
        if (rec) buchungen.reset({ });
        // survives a reload: in the draft's side data, and as `?record=` in the address (J-8)
        writeJourneyExtra('rueckgabe-erfassen', 'target:buchungen', id);
        mirrorRecordParam(id);
      },
      get record(): JourneyRecord | undefined { return buchungenTargetId ? picks.buchungen.recordOf(buchungenTargetId) : undefined; },
    },
    geraete: {
      selectedId: geraeteTargetId,
      onSelect: (id: string) => {
        setGeraeteTargetId(id);
        const rec = picks.geraete.recordOf(id);
        if (rec) geraete.reset({ zustand: fieldLookup(rec, "zustand")?.key, });
        // survives a reload: in the draft's side data, and (J-8)
        writeJourneyExtra('rueckgabe-erfassen', 'target:geraete', id);
      },
      get record(): JourneyRecord | undefined { return geraeteTargetId ? picks.geraete.recordOf(geraeteTargetId) : undefined; },
    },
  };
  // Opened for one record — `#/intents/rueckgabe-erfassen?record=<id>`, the dashboard's
  // flowActionFor(): that record is the one to change. Loaded, taken into the
  // pick and selected — when this flow may change it at all (the pick's rule).
  // After a reload the pick comes back the same way: from the address, else
  // from the draft's side data (J-8).
  const [linkedId] = useState(() => new URLSearchParams(routeHash().split('?')[1] ?? '').get('record')
    ?? readJourneyExtra<string>('rueckgabe-erfassen', 'target:buchungen'));
  useEffect(() => {
    if (!linkedId) return;
    let on = true;
    void servicePort.get('buchungen', linkedId).then(rec => {
      if (!on || !rec || !((r: JourneyRecord) => (fieldLookup(r, "status")?.key ?? null) === "abgeholt")(rec)) return;
      reportReadFailure('rueckgabe-erfassen:linked', null);
      picks.buchungen.adopt(rec);
      targets.buchungen.onSelect(rec.id);
      // the link named the record — start after the steps that pick it, without the start screen
      const after = Math.max(...Object.keys(targets).map(k => steps[k] ?? 1)) + 1;
      if (new URLSearchParams(routeHash().split('?')[1] ?? '').get('record') === linkedId) requestWizardStep(after);
    }).catch(() => { if (on) reportReadFailure('rueckgabe-erfassen:linked', 'buchungen'); });
    return () => { on = false; reportReadFailure('rueckgabe-erfassen:linked', null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, [linkedId]);
  // EVERY record this flow changes comes back with a resumed draft, not only the first: the plan
  // step of `geraete` had no id after a reload, and the run stopped behind two writes (24.12.2026)
  const [savedGeraeteId] = useState(() => readJourneyExtra<string>('rueckgabe-erfassen', 'target:geraete'));
  useEffect(() => {
    if (!savedGeraeteId) return;
    let on = true;
    void servicePort.get('geraete', savedGeraeteId).then(rec => {
      if (!on || !rec) return;
      reportReadFailure('rueckgabe-erfassen:target:geraete', null);
      picks.geraete.adopt(rec);
      setGeraeteTargetId(rec.id);
    }).catch(() => { if (on) reportReadFailure('rueckgabe-erfassen:target:geraete', 'geraete'); });
    return () => { on = false; reportReadFailure('rueckgabe-erfassen:target:geraete', null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount
  }, [savedGeraeteId]);
  /** Props for a single-record pick step: {...flow.picks.x.select} {...flow.pick('x')} */
  const pick = (field: RueckgabeErfassenFieldKey) => {
    if (field in targets) {
      const t = targets[field as keyof typeof targets];
      return { selectedId: t.selectedId, onSelect: t.onSelect };
    }
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined; recordOf?(id: string): JourneyRecord | undefined }>)[field];
    return {
      selectedId: (typeof owner.get(field) === 'string' ? (owner.get(field) as string) : null) || null,
      // `field as never` collapsed the conditional SetArgs<E, never> to never and
      // no argument was assignable any more (tsc, live 23.09.2026); widen `set`
      // itself instead — the label stays a required third argument.
      onSelect: (id: string) => {
        (owner.set as (k: string, v: unknown, l?: string) => void)(field, id, search?.labelOf(id));
        const rec = search?.recordOf?.(id);
        if (rec) prefillFrom(field, rec);
      },
    };
  };
  /** Props for a multi-record pick step: {...flow.picks.x.select} {...flow.pickMany('x')} */
  const pickMany = (field: RueckgabeErfassenFieldKey) => {
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined }>)[field];
    return owner.records(field, id => search?.labelOf(id));
  };
  /** Validate every field the wizard asks in step `n` — for StepNav.onNext. */
  const validateStep = (n: number): boolean =>
    formList.every(f => f.validate(f.keys.filter(k => steps[k] === n)))    && Object.entries(targets).every(([k, t]) => steps[k] !== n || !!t.selectedId);
  // What this hook keeps of ONE journey besides the forms: the records it changes, the list entries.
  // It ends with the journey — on `reset()`, on „Verwerfen“ in the shell, on „Weitere anlegen“ on the
  // success card (the runner tells: JOURNEY_RESET_EVENT). Left behind, the next run changed the record
  // of the last one (24.12.2026).
  const forgetOwn = () => { setBuchungenTargetId(null); writeJourneyExtra('rueckgabe-erfassen', 'target:buchungen', null); setGeraeteTargetId(null); writeJourneyExtra('rueckgabe-erfassen', 'target:geraete', null); mirrorRecordParam(null); };
  const forgetOwnRef = useRef(forgetOwn);
  forgetOwnRef.current = forgetOwn;
  useEffect(() => {
    const heard = (e: Event) => { if ((e as CustomEvent<string | null>).detail === 'rueckgabe-erfassen') forgetOwnRef.current(); };
    window.addEventListener(JOURNEY_RESET_EVENT, heard);
    return () => window.removeEventListener(JOURNEY_RESET_EVENT, heard);
  }, []);
  const reset = () => { formList.forEach(f => f.reset()); submit.reset(); };

  /** The counter-action of the changed record — `undo={flow.undo}` on <SuccessStep> (PV-15). */
  const flowUndo = buchungenTargetId
    ? { label: labelIn({"de": "R\u00fcckgabe zur\u00fccknehmen", "en": "Undo return"}), run: async () => {
        const id = buchungenTargetId;
        await servicePort.update('buchungen', id, UNDO_SETS);
        // the way back is a write like any other: the record's doors follow (a reopened record
        // takes submissions again, EF-58) and the overview re-reads
        if (Object.values(DOOR_PARENTS).some(d => d.entity === 'buchungen')) await syncDoorsAfterWrite('buchungen', id, UNDO_SETS);
        window.dispatchEvent(new CustomEvent('assistant:data-changed'));
      } }
    : undefined;
  return {
    slug: 'rueckgabe-erfassen' as const,
    draftKey: 'rueckgabe-erfassen' as const,    undo: flowUndo,    entity: 'rueckgaben' as const,
    form: rueckgaben,
    forms, formList, picks, submit, steps, targets,    reviewStep: RUECKGABEERFASSEN_REVIEW_STEP,
    pick, pickMany, validateStep, reset,    // the door the hook reads through — for what it does not own: availability
    // (useOccupancy(flow.port, …)), a count (useRecordCount(flow.port, …)). A page
    // importing servicePort next to the hook fails gate 3 (fewo 05.10.2026: the
    // gate taught useOccupancy(servicePort, …) and forbade servicePort at once)
    // READ ONLY (list, count, get): the hook's submit plan is the one way this flow
    // writes — `flow.port.create` / `.update` do not exist, in the type or at runtime.
    port: flowReadPort,
  };
}

export type RueckgabeErfassenFlow = ReturnType<typeof useRueckgabeErfassenFlow>;
