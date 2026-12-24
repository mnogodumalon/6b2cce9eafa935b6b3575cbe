/**
 * EntityCrud — pre-generated CRUD + overlay plumbing for the dashboard.
 * Compose it; NEVER re-roll dialog state, submit handlers, an overlay stack
 * or a RecordOverlayHost in the page — this file owns all of it.
 *
 * API at a glance:
 *   const data = useDashboardData();
 *   const crud = useEntityCrud(data, {
 *     // optional — the ONE semantic slot on the overlay: the record's next
 *     // workflow step. Return undefined for types without one.
 *     footer: (top) => top.type === 'geraete'
 *       ? { label: …, onClick: () => … }
 *       : undefined,
 *   });
 *
 *   `top.type` is the SAME camelCase key as `crud.<entity>` — one spelling
 *   per entity, everywhere in this API.
 *   …
 *   crud.geraete.openCreate({ …defaults })   // create dialog, prefilled — defaults are
 *                                       // shape-tolerant: bare lookup keys / record ids are fine
 *   crud.geraete.openEdit(record)            // edit dialog (recordId + defaults wired)
 *   crud.geraete.openDetail(record)          // record overlay — pass the RAW record,
 *                                       // enrichment is resolved inside
 *   crud.overlay                         // RecordOverlayStack<OverlayItem> for drills:
 *                                       // push / pop / replace / close
 *   crud.enriched.geraete              // the display-ready array for EVERY entity —
 *                                       // Enriched* where relations exist, the raw array
 *                                       // otherwise. Reuse these; never call enrich*()
 *                                       // in the page, and never guess which entity has
 *                                       // one: they all do.
 *   {crud.surfaces}                      // render ONCE at the end of the page JSX:
 *                                       // all entity dialogs + the overlay host
 *
 * Built in (do NOT re-implement): optimistic update + Rückgängig counter-write
 * on edit, fetchAll-on-error, edit-from-overlay, and per-entity overlay bodies
 * (RecordHeader + <{Entity}Details> with every relation reachable and the
 * contextual "+" prefilled; list-field back-references additionally get a
 * "choose existing" picker that links an EXISTING record — built in, do not
 * re-roll). Drag writes (onEventDrop/onCardMove) stay YOURS:
 * optimistic setter first, PATCH in background, undoToast with counter-write.
 *
 * Overlay content per entity (the host renders these — you never compose
 * Details blocks yourself):
 *   geraete: bezeichnung, kategorie, seriennummer, foto, tagespreis, kaution, zustand, standort  ·  ← buchungen (list + contextual +) · ← wartungen (list + contextual +)
 *   kunden: firma, ansprechpartner_vorname, ansprechpartner_nachname, email, telefon, strasse, hausnummer, plz, …  ·  ← buchungen (list + contextual +)
 *   buchungen: kunde, geraet, von, bis, status, gesamtpreis, lieferung  ·  → kunden · → geraete · ← rueckgaben (list + contextual +)
 *   rueckgaben: buchung, rueckgabedatum, zustand, schaeden, foto, nachzahlung  ·  → buchungen
 *   wartungen: geraet, datum, art, kosten, naechster_termin  ·  → geraete
 */
import { useState, useMemo, type ReactNode } from 'react';
import type { Geraete, Kunden, Buchungen, Rueckgaben, Wartungen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { enrichBuchungen, enrichRueckgaben, enrichWartungen } from '@/lib/enrich';
import type { EnrichedBuchungen, EnrichedRueckgaben, EnrichedWartungen } from '@/types/enriched';
import { useDashboardData } from '@/hooks/useDashboardData';
import {
  useRecordOverlayStack, RecordOverlayHost, RecordHeader,
  type RecordOverlayStack,
} from '@/components/widgets/RecordView';
import { GeraeteDialog, type GeraeteDialogDefaults } from '@/components/dialogs/GeraeteDialog';
import { GeraeteDetails } from '@/components/details/GeraeteDetails';
import { KundenDialog, type KundenDialogDefaults } from '@/components/dialogs/KundenDialog';
import { KundenDetails } from '@/components/details/KundenDetails';
import { BuchungenDialog, type BuchungenDialogDefaults } from '@/components/dialogs/BuchungenDialog';
import { BuchungenDetails } from '@/components/details/BuchungenDetails';
import { RueckgabenDialog, type RueckgabenDialogDefaults } from '@/components/dialogs/RueckgabenDialog';
import { RueckgabenDetails } from '@/components/details/RueckgabenDetails';
import { WartungenDialog, type WartungenDialogDefaults } from '@/components/dialogs/WartungenDialog';
import { WartungenDetails } from '@/components/details/WartungenDetails';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { t, appLabel } from '@/i18n';
import { undoToast } from '@/lib/polish';
import { usePermissions } from '@/lib/permissions';
import { toast } from 'sonner';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import { displayNameOf, displayPart } from '@/lib/journey/rules';
import { formatDate } from '@/lib/formatters';

// The overlay union — one branch per entity, `record` typed the way the data
// flows: Enriched* where enrichment exists, the raw record type otherwise.
// The host resolves enrichment itself; pages pass raw records everywhere.
export type OverlayItem =
  | { type: 'geraete'; record: Geraete }
  | { type: 'kunden'; record: Kunden }
  | { type: 'buchungen'; record: EnrichedBuchungen }
  | { type: 'rueckgaben'; record: EnrichedRueckgaben }
  | { type: 'wartungen'; record: EnrichedWartungen };

/** The useDashboardData() return — pass it in, never re-fetch inside. */
export type EntityCrudData = ReturnType<typeof useDashboardData>;

export interface EntityCrudOptions {
  /** Per-type overlay footer — the record's next workflow step. */
  /** The action may return a sentence — the reason the step was NOT taken; the overlay shows it under the button. */
  footer?: (top: OverlayItem) => ReactNode | { label: ReactNode; onClick: () => void | string | Promise<void | string> } | undefined;
  placement?: 'side' | 'center';
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export interface EntityCrudApi<TRecord, TDefaults> {
  /** Open the create dialog, optionally prefilled (shape-tolerant defaults). */
  openCreate: (defaults?: TDefaults) => void;
  /** Open the edit dialog for a record (recordId + defaults are wired). */
  openEdit: (record: TRecord) => void;
  /** Open the record overlay (raw record is fine — enrichment resolved inside). */
  openDetail: (record: TRecord) => void;
  /** May the signed-in user create/change records of this list? (the
   *  platform's rights — show a „+ Neu“ only when true; openCreate/openEdit
   *  refuse with a notice otherwise). */
  canWrite: boolean;
}

export interface EntityCrud {
  /** The overlay stack for drills: push / pop / replace / close. */
  overlay: RecordOverlayStack<OverlayItem>;
  /** Render ONCE at the end of the page JSX — all dialogs + the overlay host. */
  surfaces: ReactNode;
  geraete: EntityCrudApi<Geraete, GeraeteDialogDefaults>;
  kunden: EntityCrudApi<Kunden, KundenDialogDefaults>;
  buchungen: EntityCrudApi<Buchungen, BuchungenDialogDefaults>;
  rueckgaben: EntityCrudApi<Rueckgaben, RueckgabenDialogDefaults>;
  wartungen: EntityCrudApi<Wartungen, WartungenDialogDefaults>;
  /** The display-ready array per entity: Enriched* where an enrich function
   *  exists, the raw array otherwise. One key per entity so no page has to
   *  know which is which. Reuse these; never re-enrich in the page. */
  enriched: { geraete: Geraete[]; kunden: Kunden[]; buchungen: EnrichedBuchungen[]; rueckgaben: EnrichedRueckgaben[]; wartungen: EnrichedWartungen[] };
}

export function useEntityCrud(data: EntityCrudData, options?: EntityCrudOptions): EntityCrud {
  const overlay = useRecordOverlayStack<OverlayItem>();
  // the platform's rights of the signed-in user (lib/permissions.ts) — unknown = allowed
  const perms = usePermissions();
  const refuse = () => { toast.error(t('perm_denied_title'), { description: t('perm_denied_desc') }); };
  const [geraeteDialog, setGeraeteDialog] = useState<{ defaults?: GeraeteDialogDefaults; editing?: Geraete } | null>(null);
  const [kundenDialog, setKundenDialog] = useState<{ defaults?: KundenDialogDefaults; editing?: Kunden } | null>(null);
  const [buchungenDialog, setBuchungenDialog] = useState<{ defaults?: BuchungenDialogDefaults; editing?: Buchungen } | null>(null);
  const [rueckgabenDialog, setRueckgabenDialog] = useState<{ defaults?: RueckgabenDialogDefaults; editing?: Rueckgaben } | null>(null);
  const [wartungenDialog, setWartungenDialog] = useState<{ defaults?: WartungenDialogDefaults; editing?: Wartungen } | null>(null);
  const enrichedBuchungen = useMemo(() => enrichBuchungen(data.buchungen, { kundenMap: data.kundenMap, geraeteMap: data.geraeteMap }), [data.buchungen, data.kundenMap, data.geraeteMap]);
  const enrichedRueckgaben = useMemo(() => enrichRueckgaben(data.rueckgaben, { buchungenMap: data.buchungenMap }), [data.rueckgaben, data.buchungenMap]);
  const enrichedWartungen = useMemo(() => enrichWartungen(data.wartungen, { geraeteMap: data.geraeteMap }), [data.wartungen, data.geraeteMap]);

  function detailGeraete(record: Geraete, push = false) {
    const item: OverlayItem = { type: 'geraete', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitGeraete(fields: Geraete['fields']) {
    const editing = geraeteDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setGeraete(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateGeraeteEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('geraete')} — ${t('crud_updated')}`, async () => {
        data.setGeraete(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateGeraeteEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('geraete', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createGeraeteEntry(fields);
      undoToast(`${appLabel('geraete')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('geraete', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailKunden(record: Kunden, push = false) {
    const item: OverlayItem = { type: 'kunden', record };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitKunden(fields: Kunden['fields']) {
    const editing = kundenDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setKunden(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateKundenEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('kunden')} — ${t('crud_updated')}`, async () => {
        data.setKunden(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateKundenEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('kunden', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createKundenEntry(fields);
      undoToast(`${appLabel('kunden')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('kunden', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailBuchungen(record: Buchungen, push = false) {
    const rec = enrichedBuchungen.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'buchungen', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitBuchungen(fields: Buchungen['fields']) {
    const editing = buchungenDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setBuchungen(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateBuchungenEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('buchungen')} — ${t('crud_updated')}`, async () => {
        data.setBuchungen(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateBuchungenEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('buchungen', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createBuchungenEntry(fields);
      undoToast(`${appLabel('buchungen')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('buchungen', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailRueckgaben(record: Rueckgaben, push = false) {
    const rec = enrichedRueckgaben.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'rueckgaben', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitRueckgaben(fields: Rueckgaben['fields']) {
    const editing = rueckgabenDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setRueckgaben(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateRueckgabenEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('rueckgaben')} — ${t('crud_updated')}`, async () => {
        data.setRueckgaben(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateRueckgabenEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('rueckgaben', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createRueckgabenEntry(fields);
      undoToast(`${appLabel('rueckgaben')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('rueckgaben', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  function detailWartungen(record: Wartungen, push = false) {
    const rec = enrichedWartungen.find(r => r.record_id === record.record_id);
    if (!rec) return;
    const item: OverlayItem = { type: 'wartungen', record: rec };
    if (push) overlay.push(item); else overlay.replace(item);
  }

  async function submitWartungen(fields: Wartungen['fields']) {
    const editing = wartungenDialog?.editing;
    if (editing) {
      const prev = editing;
      data.setWartungen(list => list.map(r => (r.record_id === editing.record_id ? { ...r, fields } : r)));
      try {
        await LivingAppsService.updateWartungenEntry(editing.record_id, fields);
      } catch (err) {
        data.fetchAll();
        throw err;
      }
      undoToast(`${appLabel('wartungen')} — ${t('crud_updated')}`, async () => {
        data.setWartungen(list => list.map(r => (r.record_id === prev.record_id ? prev : r)));
        try { await LivingAppsService.updateWartungenEntry(prev.record_id, prev.fields); } catch { data.fetchAll(); }
      });
      void syncDoorsAfterWrite('wartungen', editing.record_id, fields as Record<string, unknown>);
    } else {
      const made = await LivingAppsService.createWartungenEntry(fields);
      undoToast(`${appLabel('wartungen')} — ${t('crud_created')}`);
      // EF-51: a new parent record gets its pair of doors right away (the record's own link)
      const madeId = (made as { id?: string; record_id?: string } | undefined)?.id ?? (made as { record_id?: string } | undefined)?.record_id;
      if (madeId) void syncDoorsAfterWrite('wartungen', madeId, fields as Record<string, unknown>).then(r => { if (!r.ok) toast.error(r.message ? `${t('door_failed')}: ${r.message}` : t('door_failed_later')); });
      data.fetchAll();
    }
  }

  const surfaces = (
    <>
      <GeraeteDialog
        open={geraeteDialog !== null}
        onClose={() => setGeraeteDialog(null)}
        onSubmit={submitGeraete}
        defaultValues={geraeteDialog?.defaults}
        recordId={geraeteDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Geraete']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Geraete']}
      />
      <KundenDialog
        open={kundenDialog !== null}
        onClose={() => setKundenDialog(null)}
        onSubmit={submitKunden}
        defaultValues={kundenDialog?.defaults}
        recordId={kundenDialog?.editing?.record_id}
        enablePhotoScan={AI_PHOTO_SCAN['Kunden']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Kunden']}
      />
      <BuchungenDialog
        open={buchungenDialog !== null}
        onClose={() => setBuchungenDialog(null)}
        onSubmit={submitBuchungen}
        defaultValues={buchungenDialog?.defaults}
        recordId={buchungenDialog?.editing?.record_id}
        kundenList={data.kunden}
        geraeteList={data.geraete}
        enablePhotoScan={AI_PHOTO_SCAN['Buchungen']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Buchungen']}
      />
      <RueckgabenDialog
        open={rueckgabenDialog !== null}
        onClose={() => setRueckgabenDialog(null)}
        onSubmit={submitRueckgaben}
        defaultValues={rueckgabenDialog?.defaults}
        recordId={rueckgabenDialog?.editing?.record_id}
        buchungenList={data.buchungen}
        enablePhotoScan={AI_PHOTO_SCAN['Rueckgaben']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Rueckgaben']}
      />
      <WartungenDialog
        open={wartungenDialog !== null}
        onClose={() => setWartungenDialog(null)}
        onSubmit={submitWartungen}
        defaultValues={wartungenDialog?.defaults}
        recordId={wartungenDialog?.editing?.record_id}
        geraeteList={data.geraete}
        enablePhotoScan={AI_PHOTO_SCAN['Wartungen']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Wartungen']}
      />
      <RecordOverlayHost
        overlay={overlay}
        placement={options?.placement}
        size={options?.size}
        footer={options?.footer}
        render={(top) => {
          if (top.type === 'geraete') {
            return (
              <>
                <RecordHeader title={displayNameOf('geraete', top.record.fields as Record<string, unknown>) || appLabel('geraete')} subtitle={undefined} />
                <GeraeteDetails
                  record={top.record}
                  buchungenList={data.buchungen}
                  onOpenBuchungen={(r) => detailBuchungen(r, true)}
                  onAddBuchungen={perms.canWrite('buchungen') ? () => setBuchungenDialog({ defaults: { geraet: createRecordUrl(APP_IDS.GERAETE, top.record.record_id) } }) : undefined}
                  wartungenList={data.wartungen}
                  onOpenWartungen={(r) => detailWartungen(r, true)}
                  onAddWartungen={perms.canWrite('wartungen') ? () => setWartungenDialog({ defaults: { geraet: createRecordUrl(APP_IDS.GERAETE, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'kunden') {
            return (
              <>
                <RecordHeader title={displayNameOf('kunden', top.record.fields as Record<string, unknown>) || appLabel('kunden')} subtitle={undefined} />
                <KundenDetails
                  record={top.record}
                  buchungenList={data.buchungen}
                  onOpenBuchungen={(r) => detailBuchungen(r, true)}
                  onAddBuchungen={perms.canWrite('buchungen') ? () => setBuchungenDialog({ defaults: { kunde: createRecordUrl(APP_IDS.KUNDEN, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'buchungen') {
            return (
              <>
                <RecordHeader title={displayNameOf('buchungen', top.record.fields as Record<string, unknown>) || appLabel('buchungen')} subtitle={top.record.fields.von ? formatDate(top.record.fields.von) : undefined} />
                <BuchungenDetails
                  record={top.record}
                  kundenList={data.kunden}
                  onOpenKunden={(r) => detailKunden(r, true)}
                  geraeteList={data.geraete}
                  onOpenGeraete={(r) => detailGeraete(r, true)}
                  rueckgabenList={data.rueckgaben}
                  onOpenRueckgaben={(r) => detailRueckgaben(r, true)}
                  onAddRueckgaben={perms.canWrite('rueckgaben') ? () => setRueckgabenDialog({ defaults: { buchung: createRecordUrl(APP_IDS.BUCHUNGEN, top.record.record_id) } }) : undefined}
                />
              </>
            );
          }
          if (top.type === 'rueckgaben') {
            return (
              <>
                <RecordHeader title={displayNameOf('rueckgaben', top.record.fields as Record<string, unknown>) || appLabel('rueckgaben')} subtitle={top.record.fields.rueckgabedatum ? formatDate(top.record.fields.rueckgabedatum) : undefined} />
                <RueckgabenDetails
                  record={top.record}
                  buchungenList={data.buchungen}
                  onOpenBuchungen={(r) => detailBuchungen(r, true)}
                />
              </>
            );
          }
          if (top.type === 'wartungen') {
            return (
              <>
                <RecordHeader title={displayNameOf('wartungen', top.record.fields as Record<string, unknown>) || appLabel('wartungen')} subtitle={top.record.fields.datum ? formatDate(top.record.fields.datum) : undefined} />
                <WartungenDetails
                  record={top.record}
                  geraeteList={data.geraete}
                  onOpenGeraete={(r) => detailGeraete(r, true)}
                />
              </>
            );
          }
          return null;
        }}
        canEdit={(top) => {
          if (top.type === 'geraete') return perms.canWrite('geraete');
          if (top.type === 'kunden') return perms.canWrite('kunden');
          if (top.type === 'buchungen') return perms.canWrite('buchungen');
          if (top.type === 'rueckgaben') return perms.canWrite('rueckgaben');
          if (top.type === 'wartungen') return perms.canWrite('wartungen');
          return true;
        }}
        onEdit={(top) => {
          overlay.close();
          if (top.type === 'geraete') setGeraeteDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'kunden') setKundenDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'buchungen') setBuchungenDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'rueckgaben') setRueckgabenDialog({ editing: top.record, defaults: top.record.fields });
          if (top.type === 'wartungen') setWartungenDialog({ editing: top.record, defaults: top.record.fields });
        }}
      />
    </>
  );

  return {
    overlay,
    surfaces,
    geraete: {
      openCreate: (defaults?: GeraeteDialogDefaults) => (perms.canWrite('geraete') ? setGeraeteDialog({ defaults }) : refuse()),
      openEdit: (record: Geraete) => (perms.canWrite('geraete') ? setGeraeteDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Geraete) => detailGeraete(record, false),
      canWrite: perms.canWrite('geraete'),
    },
    kunden: {
      openCreate: (defaults?: KundenDialogDefaults) => (perms.canWrite('kunden') ? setKundenDialog({ defaults }) : refuse()),
      openEdit: (record: Kunden) => (perms.canWrite('kunden') ? setKundenDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Kunden) => detailKunden(record, false),
      canWrite: perms.canWrite('kunden'),
    },
    buchungen: {
      openCreate: (defaults?: BuchungenDialogDefaults) => (perms.canWrite('buchungen') ? setBuchungenDialog({ defaults }) : refuse()),
      openEdit: (record: Buchungen) => (perms.canWrite('buchungen') ? setBuchungenDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Buchungen) => detailBuchungen(record, false),
      canWrite: perms.canWrite('buchungen'),
    },
    rueckgaben: {
      openCreate: (defaults?: RueckgabenDialogDefaults) => (perms.canWrite('rueckgaben') ? setRueckgabenDialog({ defaults }) : refuse()),
      openEdit: (record: Rueckgaben) => (perms.canWrite('rueckgaben') ? setRueckgabenDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Rueckgaben) => detailRueckgaben(record, false),
      canWrite: perms.canWrite('rueckgaben'),
    },
    wartungen: {
      openCreate: (defaults?: WartungenDialogDefaults) => (perms.canWrite('wartungen') ? setWartungenDialog({ defaults }) : refuse()),
      openEdit: (record: Wartungen) => (perms.canWrite('wartungen') ? setWartungenDialog({ editing: record, defaults: record.fields }) : refuse()),
      openDetail: (record: Wartungen) => detailWartungen(record, false),
      canWrite: perms.canWrite('wartungen'),
    },
    enriched: { geraete: data.geraete, kunden: data.kunden, buchungen: enrichedBuchungen, rueckgaben: enrichedRueckgaben, wartungen: enrichedWartungen },
  };
}
