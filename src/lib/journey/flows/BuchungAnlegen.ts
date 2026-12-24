/**
 * useBuchungAnlegenFlow — the plumbing of the flow « Buchung anlegen », generated from the plan.
 *
 * Writes `buchungen`: asks `bis`, `von`, `kunde`, `geraet`, `lieferung`; sets `status` itself.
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
 *   const flow = useBuchungAnlegenFlow({
 *     steps: { kunde: 1, geraet: 2, bis: 3, von: 3, lieferung: 3 },
 *     items: { kunde: r => ({ id: r.id, title: fieldText(r, 'firma') }) },
 *   });
 *   <IntentWizardShell forms={flow.forms} draftKey={flow.draftKey} …>
 *     <EntitySelectStep {...flow.picks.kunde.select} {...flow.pick('kunde')} />
 *     <EntitySelectStep {...flow.picks.geraet.select} {...flow.pick('geraet')} />
 *     <Bound form={flow.forms.buchungen} name="bis" />
 *     <Bound form={flow.forms.buchungen} name="von" />
 *     <Bound form={flow.forms.buchungen} name="lieferung" />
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
  todayIso, nowIso, isEmptyValue, policyFixedValue, withPickPolicy, usePolicyVersion,  type StepForm, type JourneyRecord, type RefContext, type SelectItemLike, type FormValues, type PlanStep, type PlanContext, type SummaryItem,} from '@/lib/journey';
import { servicePort } from '@/services/journeyPort';
import { readOnly } from '@/lib/journey/port';
import { pickHint, whereSentence, type PickWhere } from '@/lib/journey/policy';
import { labelOf, optionsOf, type EntityKey } from '@/lib/journey/rules';
import { entityLabel } from '@/lib/journey/rules';

export type BuchungAnlegenFieldKey = 'bis' | 'geraet' | 'kunde' | 'lieferung' | 'von';

export interface BuchungAnlegenForms {
  buchungen: StepForm<'buchungen'>;
}

// Alias so the option generics stay readable.
type Key = BuchungAnlegenFieldKey;

export interface BuchungAnlegenFlowOptions {
  /** field → wizard step that asks it; drives „Ändern“ links and answer chips. */
  steps?: Partial<Record<Key, number>>;
  initial?: Partial<Record<Key, unknown>>;
  messages?: Partial<Record<Key, string>>;
  /** How a search hit reads — the card's title/subtitle/status per pick. */
  items?: {
    kunde?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
    geraet?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
  };
  /** A page-side narrowing per pick, on top of the plan's filter (J-3): the
   *  questions of the picked event, the open ones — `r => fieldRef(r, 'veranstaltung') === eventId`.
   *  It may read the page's state: the loaded records are narrowed again on every render. */
  where?: {
    kunde?: (record: JourneyRecord) => boolean;
    geraet?: (record: JourneyRecord) => boolean;
  };
  /** The plan's checks BEFORE the write (custom-block spec, step 2: they had no way into the send — the page may
   *  not call useJourneySubmit next to its hook): fresh reads, the sentence that refuses, or null. */
  check?: (ctx: PlanContext) => Promise<string | null | undefined> | string | null | undefined;
}

const DEFAULT_STEPS: Record<string, number> = {"bis": 3, "geraet": 2, "kunde": 1, "lieferung": 3, "von": 3};
/** The door a page of this flow reads through — one stable object, no write on it. */
const flowReadPort = readOnly(servicePort);

export const BUCHUNGANLEGEN_REVIEW_STEP = 4;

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

export function useBuchungAnlegenFlow(options: BuchungAnlegenFlowOptions = {}) {
  const steps = { ...DEFAULT_STEPS, ...(options.steps ?? {}) } as Record<string, number>;
  const buchungen = useStepForm('buchungen', {
    fields: ["bis", "von", "kunde", "geraet", "lieferung"],
    steps: only(steps, ["bis", "von", "kunde", "geraet", "lieferung"]) as Record<string, number>,
    // the plan builds a value from these — required here, whatever the app's base view says
    required: { bis: true, geraet: true, von: true },
    initial: only(options.initial as FormValues | undefined, ["bis", "von", "kunde", "geraet", "lieferung"]),
    messages: only(options.messages as Record<string, string> | undefined, ["bis", "von", "kunde", "geraet", "lieferung"]),
  });
  const forms: BuchungAnlegenForms = { buchungen };
  // the editor of a list is not a record of its own: the review and the success
  // page read the entries (PlanStep.review), never the half-filled editor
  const formList: StepForm[] = [buchungen];
  // The owner's rules after the build (intent-policies.json): a fixed value
  // for a field this flow sets itself, a narrower or wider pick — read at
  // render time, so a change works on the running application.
  usePolicyVersion();
  const searches = {
    kunde: useRecordSearch(servicePort, 'kunden', withPickPolicy('kunde', {
      searchFields: ["firma"] as never,
      where: options.where?.kunde,
      toItem: options.items?.kunde as never,
      claim: 'buchungen.kunde',
    })),
    geraet: useRecordSearch(servicePort, 'geraete', withPickPolicy('geraet', {
      searchFields: ["bezeichnung"] as never,
      filter: "r.v_zustand == 'einsatzbereit'",
      where: (r: JourneyRecord) => ((fieldLookup(r, "zustand")?.key ?? null) === "einsatzbereit") && (options.where?.geraet?.(r) ?? true),
      toItem: options.items?.geraet as never,
      claim: 'buchungen.geraet',
    })),
  };
  // Whether a pick offers „Neu anlegen“ is the plan's call: off for the record
  // this flow changes, for multi picks, for a catalogue entity and for an
  // entity with its own flow. The page spreads `.select` and writes no `create=`.
  // what the person sees under the search field: the rule that narrows the
  // pick (the owner's, else the plan's) — and the link that changes it
  const hintFor = (key: string, entity: EntityKey, planned: PickWhere | null) => pickHint(key, planned,
    w => whereSentence(w, f => labelOf(entity, f), (f, v) => optionsOf(entity, f).find(o => o.key === String(v))?.label ?? String(v)),
    `#/verwaltung/anwendung?line=intent:buchung-anlegen:read:${entity}`);
  // a fixed value the flow sets itself, as a review row with the link that changes it
  const setting = (entity: EntityKey, field: string, value: unknown): SummaryItem => ({
    key: `setting:${entity}.${field}`, label: labelOf(entity, field),
    value: optionsOf(entity, field).find(o => o.key === String(value))?.label ?? String(value ?? ''),
    href: `#/verwaltung/anwendung?line=intent:buchung-anlegen:write:${entity}.${field}`,
  });
  const picks = {
    kunde: { ...searches.kunde, select: { ...searches.kunde.select, create: true as boolean, hint: hintFor('kunde', 'kunden', null as PickWhere | null) } },
    geraet: { ...searches.geraet, select: { ...searches.geraet.select, create: true as boolean, hint: hintFor('geraet', 'geraete', {"conditions": [{"field": "zustand", "op": "eq", "value": "einsatzbereit"}], "mode": "all"} as PickWhere | null) } },
  };

  const plan: PlanStep[] = [
    {
      key: 'buchungen', entity: 'buchungen', form: buchungen, label: nounOne('buchungen', entityLabel('buchungen')), primary: true,
      values: (): FormValues => ({
        status: policyFixedValue('buchungen', 'status') ?? "angefragt",
      }),

      // the review shows what this step sets itself — changeable on „Deine Anwendung“, not here
      settings: () => [setting('buchungen', 'status', policyFixedValue('buchungen', 'status') ?? "angefragt")],

      // the planner's assumptions that first act here — shown once with „Passt“ / „ändern“
      notices: () => [{"assumed": "nur bei Anlage", "id": "preis-bei-aenderung", "question": "Soll der Preis bei \u00c4nderung der Buchung neu rechnen?"}],
    },
  ];

  const submit = useJourneySubmit(servicePort, plan, { draftKey: 'buchung-anlegen', ...(options.check ? { check: options.check } : {}), onSuccess: (r) => {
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
    { const v = linkedParams.get('bis'); if (v !== null && isEmptyValue(buchungen.get('bis'))) (buchungen.set as (k: string, v: unknown) => void)('bis', coerce(buchungen, 'bis', v)); }
    { const v = linkedParams.get('von'); if (v !== null && isEmptyValue(buchungen.get('von'))) (buchungen.set as (k: string, v: unknown) => void)('von', coerce(buchungen, 'von', v)); }
    { const v = linkedParams.get('lieferung'); if (v !== null && isEmptyValue(buchungen.get('lieferung'))) (buchungen.set as (k: string, v: unknown) => void)('lieferung', coerce(buchungen, 'lieferung', v)); }
    {
      const cur = forms.buchungen.get('kunde');
      const fromLink = linkedParams.get('kunde');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.buchungen.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('kunden', id).then(rec => {
        if (!on || !rec) return;
        picks.kunde.adopt(rec);
        const name = picks.kunde.labelOf(rec.id) ?? rec.id;
        (forms.buchungen.set as (k: string, v: unknown, l?: string) => void)('kunde', rec.id, name);
        prefillFrom('kunde', rec);
      }).catch(() => undefined);
    }
    {
      const cur = forms.buchungen.get('geraet');
      const fromLink = linkedParams.get('geraet');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.buchungen.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('geraete', id).then(rec => {
        if (!on || !rec) return;
        picks.geraet.adopt(rec);
        const name = picks.geraet.labelOf(rec.id) ?? rec.id;
        (forms.buchungen.set as (k: string, v: unknown, l?: string) => void)('geraet', rec.id, name);
        prefillFrom('geraet', rec);
      }).catch(() => undefined);
    }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, []);

  /** Props for a single-record pick step: {...flow.picks.x.select} {...flow.pick('x')} */
  const pick = (field: BuchungAnlegenFieldKey) => {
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
  const pickMany = (field: BuchungAnlegenFieldKey) => {
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined }>)[field];
    return owner.records(field, id => search?.labelOf(id));
  };
  /** Validate every field the wizard asks in step `n` — for StepNav.onNext. */
  const validateStep = (n: number): boolean =>
    formList.every(f => f.validate(f.keys.filter(k => steps[k] === n)));
  // What this hook keeps of ONE journey besides the forms: the records it changes, the list entries.
  // It ends with the journey — on `reset()`, on „Verwerfen“ in the shell, on „Weitere anlegen“ on the
  // success card (the runner tells: JOURNEY_RESET_EVENT). Left behind, the next run changed the record
  // of the last one (24.12.2026).
  const forgetOwn = () => { };
  const forgetOwnRef = useRef(forgetOwn);
  forgetOwnRef.current = forgetOwn;
  useEffect(() => {
    const heard = (e: Event) => { if ((e as CustomEvent<string | null>).detail === 'buchung-anlegen') forgetOwnRef.current(); };
    window.addEventListener(JOURNEY_RESET_EVENT, heard);
    return () => window.removeEventListener(JOURNEY_RESET_EVENT, heard);
  }, []);
  const reset = () => { formList.forEach(f => f.reset()); submit.reset(); };

  return {
    slug: 'buchung-anlegen' as const,
    draftKey: 'buchung-anlegen' as const,    entity: 'buchungen' as const,
    form: buchungen,
    forms, formList, picks, submit, steps,    reviewStep: BUCHUNGANLEGEN_REVIEW_STEP,
    pick, pickMany, validateStep, reset,    // the door the hook reads through — for what it does not own: availability
    // (useOccupancy(flow.port, …)), a count (useRecordCount(flow.port, …)). A page
    // importing servicePort next to the hook fails gate 3 (fewo 05.10.2026: the
    // gate taught useOccupancy(servicePort, …) and forbade servicePort at once)
    // READ ONLY (list, count, get): the hook's submit plan is the one way this flow
    // writes — `flow.port.create` / `.update` do not exist, in the type or at runtime.
    port: flowReadPort,
  };
}

export type BuchungAnlegenFlow = ReturnType<typeof useBuchungAnlegenFlow>;
