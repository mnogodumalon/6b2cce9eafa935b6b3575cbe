/**
 * useWartungEintragenFlow — the plumbing of the flow « Wartung eintragen », generated from the plan.
 *
 * Writes `wartungen`: asks `art`, `datum`, `geraet`, `kosten`, `naechster_termin`.
Changes `geraete` (only when the person fills it): the record to change is picked (`flow.pick('geraete')`), the form is prefilled with its values; asks `zustand`.
 * The hook OWNS: the form(s) with exactly these fields and the plan's required
 * ingredients, one record search per picked field (columns and filter from
 * the plan), and the submit plan with its fixed and derived values. A page
 * that only calls `flow.submit.run()` cannot write a field the plan does not
 * know — there is no way to spell it.
 *
 * YOU decide what a person notices, through the options:
 *   steps     which wizard step asks which field (default: one step per pick,
 *             then one for the typed fields, then "Prüfen" = step 4)
 *   items     how a search hit is displayed per pick (title, subtitle, status …)
 *   initial   prefills for typed fields
 *   messages  the sentence for an empty required field, per field
 *
 *   const flow = useWartungEintragenFlow({
 *     steps: { geraete: 1, geraet: 2, art: 3, datum: 3, kosten: 3, naechster_termin: 3, zustand: 3 },
 *     items: { geraet: r => ({ id: r.id, title: fieldText(r, 'bezeichnung') }) },
 *   });
 *   <IntentWizardShell forms={flow.forms} draftKey={flow.draftKey} …>
 *     <EntitySelectStep {...flow.picks.geraet.select} {...flow.pick('geraet')} />
 *     // the record this flow changes: <EntitySelectStep {...flow.picks.geraete.select} {...flow.pick('geraete')} />
 *     <Bound form={flow.forms.wartungen} name="art" />
 *     <Bound form={flow.forms.wartungen} name="datum" />
 *     <Bound form={flow.forms.wartungen} name="kosten" />
 *     <Bound form={flow.forms.wartungen} name="naechster_termin" />
 *     <Bound form={flow.forms.geraete} name="zustand" />
 *     <StepNav onNext={() => flow.validateStep(n)} />
 *     {!flow.submit.done && <SummaryStep forms={flow.formList} submit={flow.submit} />}
 *     {flow.submit.result && <SuccessStep result={flow.submit.result} forms={flow.formList} submit={flow.submit} />}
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
  todayIso, nowIso, isEmptyValue, policyFixedValue, withPickPolicy, usePolicyVersion,  type StepForm, type JourneyRecord, type RefContext, type SelectItemLike, type FormValues, type PlanStep, type PlanContext,} from '@/lib/journey';
import { servicePort } from '@/services/journeyPort';
import { readOnly } from '@/lib/journey/port';
import { requestWizardStep } from '@/lib/journey/useStepForm';
import { reportReadFailure } from '@/lib/journey/readFailures';
import { pickHint, whereSentence, type PickWhere } from '@/lib/journey/policy';
import { labelOf, optionsOf, type EntityKey } from '@/lib/journey/rules';
import { entityLabel } from '@/lib/journey/rules';

export type WartungEintragenFieldKey = 'art' | 'datum' | 'geraet' | 'geraete' | 'kosten' | 'naechster_termin' | 'zustand';

export interface WartungEintragenForms {
  wartungen: StepForm<'wartungen'>;
  geraete: StepForm<'geraete'>;
}

// Alias so the option generics stay readable.
type Key = WartungEintragenFieldKey;

export interface WartungEintragenFlowOptions {
  /** field → wizard step that asks it; drives „Ändern“ links and answer chips. */
  steps?: Partial<Record<Key, number>>;
  initial?: Partial<Record<Key, unknown>>;
  messages?: Partial<Record<Key, string>>;
  /** How a search hit reads — the card's title/subtitle/status per pick. */
  items?: {
    geraet?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
    geraete?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
  };
  /** A page-side narrowing per pick, on top of the plan's filter (J-3): the
   *  questions of the picked event, the open ones — `r => fieldRef(r, 'veranstaltung') === eventId`.
   *  It may read the page's state: the loaded records are narrowed again on every render. */
  where?: {
    geraet?: (record: JourneyRecord) => boolean;
    geraete?: (record: JourneyRecord) => boolean;
  };
  /** The plan's checks BEFORE the write (custom-block spec, step 2: they had no way into the send — the page may
   *  not call useJourneySubmit next to its hook): fresh reads, the sentence that refuses, or null. */
  check?: (ctx: PlanContext) => Promise<string | null | undefined> | string | null | undefined;
}

const DEFAULT_STEPS: Record<string, number> = {"art": 3, "datum": 3, "geraet": 2, "geraete": 1, "kosten": 3, "naechster_termin": 3, "zustand": 3};
/** The door a page of this flow reads through — one stable object, no write on it. */
const flowReadPort = readOnly(servicePort);

export const WARTUNGEINTRAGEN_REVIEW_STEP = 4;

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

export function useWartungEintragenFlow(options: WartungEintragenFlowOptions = {}) {
  const steps = { ...DEFAULT_STEPS, ...(options.steps ?? {}) } as Record<string, number>;
  const [geraeteTargetId, setGeraeteTargetId] = useState<string | null>(null);
  const wartungen = useStepForm('wartungen', {
    fields: ["art", "datum", "geraet", "kosten", "naechster_termin"],
    steps: only(steps, ["art", "datum", "geraet", "kosten", "naechster_termin"]) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, ["art", "datum", "geraet", "kosten", "naechster_termin"]),
    messages: only(options.messages as Record<string, string> | undefined, ["art", "datum", "geraet", "kosten", "naechster_termin"]),
  });
  const geraete = useStepForm('geraete', {
    fields: ["zustand"],
    steps: only(steps, ["zustand"]) as Record<string, number>,
    // created only when the person TYPES something (a pick this form carries does not begin it):
    // empty, it asks for nothing and has no answers
    optional: ["zustand"],
    initial: only(options.initial as FormValues | undefined, ["zustand"]),
    messages: only(options.messages as Record<string, string> | undefined, ["zustand"]),
  });
  const forms: WartungEintragenForms = { wartungen, geraete };
  // the editor of a list is not a record of its own: the review and the success
  // page read the entries (PlanStep.review), never the half-filled editor
  const formList: StepForm[] = [wartungen, geraete];
  // The owner's rules after the build (intent-policies.json): a fixed value
  // for a field this flow sets itself, a narrower or wider pick — read at
  // render time, so a change works on the running application.
  usePolicyVersion();
  const searches = {
    geraet: useRecordSearch(servicePort, 'geraete', withPickPolicy('geraet', {
      searchFields: ["bezeichnung"] as never,
      where: options.where?.geraet,
      toItem: options.items?.geraet as never,
      claim: 'wartungen.geraet',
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
    `#/verwaltung/anwendung?line=intent:wartung-eintragen:read:${entity}`);
  // the numbers a choice is made with: how many `buchungen` point at each card, per `status`
  const [tally_geraet, setTally_geraet] = useState<Record<string, Record<string, number>>>({});
  useEffect(() => {
    let alive = true;
    servicePort.list('buchungen').then(rows => {
      const out: Record<string, Record<string, number>> = {};
      for (const r of rows) {
        const id = fieldRef(r, 'geraet');
        const k = fieldLookup(r, 'status')?.key;
        if (!id || !k) continue;
        (out[id] ??= {})[k] = (out[id][k] ?? 0) + 1;
      }
      if (alive) setTally_geraet(out);
    }).catch(() => { /* the cards stay without numbers — the pick itself still works */ });
    return () => { alive = false; };
  }, []);
  const withTally_geraet = <T extends { id: string; stats?: { label: string; value: string | number }[] }>(items: T[]): T[] => items.map(it => ({
    ...it,
    stats: [...optionsOf('buchungen', 'status').slice(0, 3).map(o => ({ label: o.label, value: tally_geraet[it.id]?.[o.key] ?? 0 })), ...(it.stats ?? [])],
  }));
  const picks = {
    geraet: { ...searches.geraet, select: { ...searches.geraet.select, items: withTally_geraet(searches.geraet.select.items), create: true as boolean, hint: hintFor('geraet', 'geraete', null as PickWhere | null) } },
    geraete: { ...searches.geraete, select: { ...searches.geraete.select, create: false as boolean, hint: hintFor('geraete', 'geraete', null as PickWhere | null) } },
  };

  const geraeteFilled = hasValues(geraete, ["zustand"]);
  const plan: PlanStep[] = [
    {
      key: 'wartungen', entity: 'wartungen', form: wartungen, label: nounOne('wartungen', entityLabel('wartungen')), primary: true,    },
    ...(geraeteFilled ? [{
      key: 'geraete', entity: 'geraete', form: geraete, label: nounOne('geraete', entityLabel('geraete')),
      updates: () => geraeteTargetId ?? undefined,
      // the review names the record this step changes; "Ändern" leads back to its pick
      target: () => geraeteTargetId
        ? { key: 'target:geraete', label: nounOne('geraete', entityLabel('geraete')), value: picks.geraete.labelOf(geraeteTargetId) ?? geraeteTargetId, step: steps.geraete }
        : undefined,    } as PlanStep] : []),
  ];

  const submit = useJourneySubmit(servicePort, plan, { draftKey: 'wartung-eintragen', ...(options.check ? { check: options.check } : {}), onSuccess: (r) => {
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
    { const v = linkedParams.get('art'); if (v !== null && isEmptyValue(wartungen.get('art'))) (wartungen.set as (k: string, v: unknown) => void)('art', coerce(wartungen, 'art', v)); }
    { const v = linkedParams.get('datum'); if (v !== null && isEmptyValue(wartungen.get('datum'))) (wartungen.set as (k: string, v: unknown) => void)('datum', coerce(wartungen, 'datum', v)); }
    { const v = linkedParams.get('kosten'); if (v !== null && isEmptyValue(wartungen.get('kosten'))) (wartungen.set as (k: string, v: unknown) => void)('kosten', coerce(wartungen, 'kosten', v)); }
    { const v = linkedParams.get('naechster_termin'); if (v !== null && isEmptyValue(wartungen.get('naechster_termin'))) (wartungen.set as (k: string, v: unknown) => void)('naechster_termin', coerce(wartungen, 'naechster_termin', v)); }
    { const v = linkedParams.get('zustand'); if (v !== null && isEmptyValue(geraete.get('zustand'))) (geraete.set as (k: string, v: unknown) => void)('zustand', coerce(geraete, 'zustand', v)); }
    {
      const cur = forms.wartungen.get('geraet');
      const fromLink = linkedParams.get('geraet');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.wartungen.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('geraete', id).then(rec => {
        if (!on || !rec) return;
        picks.geraet.adopt(rec);
        const name = picks.geraet.labelOf(rec.id) ?? rec.id;
        (forms.wartungen.set as (k: string, v: unknown, l?: string) => void)('geraet', rec.id, name);
        prefillFrom('geraet', rec);
      }).catch(() => undefined);
    }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, []);

  /** The record(s) this flow CHANGES: picked through {...flow.picks.<entity>.select} {...flow.pick('<entity>')};
   *  picking prefills the form with the record's current values, and the plan step updates that record. */
  const targets = {
    geraete: {
      selectedId: geraeteTargetId,
      onSelect: (id: string) => {
        setGeraeteTargetId(id);
        const rec = picks.geraete.recordOf(id);
        if (rec) geraete.reset({ zustand: fieldLookup(rec, "zustand")?.key, });
        // survives a reload: in the draft's side data, and as `?record=` in the address (J-8)
        writeJourneyExtra('wartung-eintragen', 'target:geraete', id);
        mirrorRecordParam(id);
      },
      get record(): JourneyRecord | undefined { return geraeteTargetId ? picks.geraete.recordOf(geraeteTargetId) : undefined; },
    },
  };
  // Opened for one record — `#/intents/wartung-eintragen?record=<id>`, the dashboard's
  // flowActionFor(): that record is the one to change. Loaded, taken into the
  // pick and selected — when this flow may change it at all (the pick's rule).
  // After a reload the pick comes back the same way: from the address, else
  // from the draft's side data (J-8).
  const [linkedId] = useState(() => new URLSearchParams(routeHash().split('?')[1] ?? '').get('record')
    ?? readJourneyExtra<string>('wartung-eintragen', 'target:geraete'));
  useEffect(() => {
    if (!linkedId) return;
    let on = true;
    void servicePort.get('geraete', linkedId).then(rec => {
      if (!on || !rec) return;
      reportReadFailure('wartung-eintragen:linked', null);
      picks.geraete.adopt(rec);
      targets.geraete.onSelect(rec.id);
      // the link named the record — start after the steps that pick it, without the start screen
      const after = Math.max(...Object.keys(targets).map(k => steps[k] ?? 1)) + 1;
      if (new URLSearchParams(routeHash().split('?')[1] ?? '').get('record') === linkedId) requestWizardStep(after);
    }).catch(() => { if (on) reportReadFailure('wartung-eintragen:linked', 'geraete'); });
    return () => { on = false; reportReadFailure('wartung-eintragen:linked', null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, [linkedId]);
  /** Props for a single-record pick step: {...flow.picks.x.select} {...flow.pick('x')} */
  const pick = (field: WartungEintragenFieldKey) => {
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
  const pickMany = (field: WartungEintragenFieldKey) => {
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
  const forgetOwn = () => { setGeraeteTargetId(null); writeJourneyExtra('wartung-eintragen', 'target:geraete', null); mirrorRecordParam(null); };
  const forgetOwnRef = useRef(forgetOwn);
  forgetOwnRef.current = forgetOwn;
  useEffect(() => {
    const heard = (e: Event) => { if ((e as CustomEvent<string | null>).detail === 'wartung-eintragen') forgetOwnRef.current(); };
    window.addEventListener(JOURNEY_RESET_EVENT, heard);
    return () => window.removeEventListener(JOURNEY_RESET_EVENT, heard);
  }, []);
  const reset = () => { formList.forEach(f => f.reset()); submit.reset(); };

  return {
    slug: 'wartung-eintragen' as const,
    draftKey: 'wartung-eintragen' as const,    entity: 'wartungen' as const,
    form: wartungen,
    forms, formList, picks, submit, steps, targets,    reviewStep: WARTUNGEINTRAGEN_REVIEW_STEP,
    pick, pickMany, validateStep, reset,    // the door the hook reads through — for what it does not own: availability
    // (useOccupancy(flow.port, …)), a count (useRecordCount(flow.port, …)). A page
    // importing servicePort next to the hook fails gate 3 (fewo 05.10.2026: the
    // gate taught useOccupancy(servicePort, …) and forbade servicePort at once)
    // READ ONLY (list, count, get): the hook's submit plan is the one way this flow
    // writes — `flow.port.create` / `.update` do not exist, in the type or at runtime.
    port: flowReadPort,
  };
}

export type WartungEintragenFlow = ReturnType<typeof useWartungEintragenFlow>;
