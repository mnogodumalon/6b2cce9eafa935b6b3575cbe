import { useMemo, useState } from 'react';
import { format, parseISO, differenceInCalendarDays } from 'date-fns';
import { IconPlus, IconCalendarStats, IconLayoutKanban, IconMap2, IconAlertTriangle } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, countOf } from '@/config/plan';
import type { EnrichedBuchungen } from '@/types/enriched';
import { APP_IDS, LOOKUP_OPTIONS, lookupOption } from '@/types/app';
import { LivingAppsService, extractRecordId, createRecordUrl } from '@/services/livingAppsService';
import { formatDate, formatCurrency, lookupKey } from '@/lib/formatters';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen, undoToast } from '@/lib/polish';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { WorkList } from '@/components/WorkList';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { ResourceTimeline, type ResourceEvent, type ResourceGroup, type ResourceTone } from '@/components/widgets/ResourceTimeline';
import { KanbanWidget, type KanbanCard, type KanbanColumn, type KanbanTone } from '@/components/widgets/KanbanWidget';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';
import { MapWidget, type MapMarker } from '@/components/widgets/MapWidget';

type View = 'timeline' | 'board' | 'map';
type Focus = 'out' | 'open' | 'overdue' | null;

const NEXT_STATUS: Record<string, string> = {
  angefragt: 'bestaetigt',
  bestaetigt: 'abgeholt',
  abgeholt: 'zurueckgegeben',
};

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { geraete, buchungen, wartungen, setBuchungen, fetchAll } = data;
  const clock = useClock();
  const todayKey = format(clock, 'yyyy-MM-dd');

  const [view, setView] = useState<View>('timeline');
  const [focus, setFocus] = useState<Focus>(null);

  // Next workflow step of a booking — ONE helper for list rows, table and overlay footer.
  // The status is owned by flows, so the helper only opens/runs the flow.
  const advanceLabel = (status: string): string | null => {
    if (status === 'angefragt') return tx('Bestätigen');
    if (status === 'bestaetigt') return tx('Ausgeben');
    if (status === 'abgeholt') return tx('Rückgabe erfassen');
    return null;
  };
  const advanceFor = (b: EnrichedBuchungen): (() => void) | null => {
    const key = lookupKey(b.fields.status) ?? '';
    const next = NEXT_STATUS[key];
    return next ? flowActionFor('buchungen', 'status', b.record_id, next) : null;
  };

  const crud = useEntityCrud(data, {
    footer: top => {
      if (top.type !== 'buchungen') return undefined;
      const label = advanceLabel(lookupKey(top.record.fields.status) ?? '');
      const go = advanceFor(top.record);
      return label && go ? { label, onClick: () => { go(); } } : undefined;
    },
  });
  const enrichedBuchungen = crud.enriched.buchungen;

  const isOverdue = (b: EnrichedBuchungen) =>
    lookupKey(b.fields.status) === 'abgeholt' && !!b.fields.bis && b.fields.bis.slice(0, 10) < todayKey;

  const overdue = useMemo(
    () => enrichedBuchungen.filter(isOverdue).sort((a, b) => (a.fields.bis ?? '').localeCompare(b.fields.bis ?? '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enrichedBuchungen, todayKey],
  );
  const toConfirm = useMemo(
    () => enrichedBuchungen.filter(b => lookupKey(b.fields.status) === 'angefragt')
      .sort((a, b) => (a.fields.von ?? '').localeCompare(b.fields.von ?? '')),
    [enrichedBuchungen],
  );
  const out = useMemo(() => enrichedBuchungen.filter(b => lookupKey(b.fields.status) === 'abgeholt'), [enrichedBuchungen]);

  const passesFocus = (b: EnrichedBuchungen) =>
    focus === null ? true : focus === 'out' ? lookupKey(b.fields.status) === 'abgeholt'
      : focus === 'open' ? lookupKey(b.fields.status) === 'angefragt' : isOverdue(b);

  // ── Wartungen: nächste Termine je Gerät ───────────────────────────────
  const upcomingMaint = useMemo(
    () => wartungen.filter(w => !!w.fields.naechster_termin)
      .sort((a, b) => (a.fields.naechster_termin ?? '').localeCompare(b.fields.naechster_termin ?? '')),
    [wartungen],
  );
  const geraetName = (url?: string | null) => {
    const id = extractRecordId(url ?? null);
    return geraete.find(g => g.record_id === id)?.fields.bezeichnung ?? '—';
  };
  const dueSoon = upcomingMaint.filter(w => differenceInCalendarDays(parseISO(w.fields.naechster_termin as string), clock) <= 14);

  // ── Zeitleiste ────────────────────────────────────────────────────────
  const toneFor = (b: EnrichedBuchungen): ResourceTone => {
    if (isOverdue(b)) return 'destructive';
    switch (lookupKey(b.fields.status)) {
      case 'abgeholt': return 'primary';
      case 'bestaetigt': return 'success';
      case 'angefragt': return 'warning';
      default: return 'default';
    }
  };
  const groups: ResourceGroup[] = geraete.map(g => ({ key: g.record_id, label: g.fields.bezeichnung ?? '—' }));
  const events: ResourceEvent[] = enrichedBuchungen
    .filter(b => lookupKey(b.fields.status) !== 'storniert' && b.fields.von && b.fields.bis && extractRecordId(b.fields.geraet ?? null) && passesFocus(b))
    .map(b => ({
      id: `buchung:${b.record_id}`,
      start: (b.fields.von as string).slice(0, 10),
      end: (b.fields.bis as string).slice(0, 10),
      allDay: true,
      title: b.kundeName || '—',
      subtitle: b.fields.status?.label,
      tone: toneFor(b),
      group: extractRecordId(b.fields.geraet ?? null) as string,
    }));

  const openBuchung = (id: string) => {
    const rec = enrichedBuchungen.find(b => b.record_id === id.split(':')[1]);
    if (rec) crud.buchungen.openDetail(rec);
  };

  // Überschneidungsregel: ein Gerät nicht doppelt belegen.
  const conflict = (id: string, geraetId: string, von: string, bis: string): string | null => {
    const clash = enrichedBuchungen.find(o =>
      o.record_id !== id && lookupKey(o.fields.status) !== 'storniert' && lookupKey(o.fields.status) !== 'zurueckgegeben'
      && extractRecordId(o.fields.geraet ?? null) === geraetId
      && (o.fields.von ?? '').slice(0, 10) <= bis && (o.fields.bis ?? '').slice(0, 10) >= von);
    return clash ? tx`Das Gerät ist in diesem Zeitraum schon an ${clash.kundeName} vergeben.` : null;
  };

  const reschedule = (evId: string, newStart: string, newEnd?: string, newGroup?: string): string | void => {
    const id = evId.split(':')[1];
    const b = buchungen.find(x => x.record_id === id);
    if (!b) return;
    const von = newStart.slice(0, 10);
    const bis = (newEnd ?? b.fields.bis ?? newStart).slice(0, 10);
    const geraetId = newGroup ?? extractRecordId(b.fields.geraet ?? null) ?? '';
    const msg = conflict(id, geraetId, von, bis);
    if (msg) return msg;
    const prev = { von: b.fields.von, bis: b.fields.bis, geraet: b.fields.geraet };
    const nextGeraet = newGroup ? createRecordUrl(APP_IDS.GERAETE, newGroup) : prev.geraet;
    const apply = (f: { von?: string; bis?: string; geraet?: string }) =>
      setBuchungen(list => list.map(x => x.record_id === id ? { ...x, fields: { ...x.fields, ...f } } : x));
    apply({ von, bis, geraet: nextGeraet });
    LivingAppsService.updateBuchungenEntry(id, { von, bis, geraet: nextGeraet }).catch(() => { void fetchAll(); });
    undoToast(tx`Buchung verschoben`, () => {
      apply(prev);
      LivingAppsService.updateBuchungenEntry(id, prev).catch(() => { void fetchAll(); });
    });
  };

  // ── Tafel ─────────────────────────────────────────────────────────────
  const statusOptions = LOOKUP_OPTIONS['buchungen']?.['status'] ?? [];
  const columnTone = (key: string): KanbanTone =>
    key === 'angefragt' ? 'warning' : key === 'bestaetigt' ? 'success' : key === 'abgeholt' ? 'primary' : 'default';
  const columns: KanbanColumn[] = statusOptions.map(o => ({ key: o.key, label: o.label, tone: columnTone(o.key) }));
  const cards: KanbanCard[] = enrichedBuchungen.filter(passesFocus).map(b => ({
    id: b.record_id,
    column: lookupKey(b.fields.status) ?? '',
    title: b.geraetName || '—',
    subtitle: `${b.kundeName} · ${formatDate(b.fields.von)} – ${formatDate(b.fields.bis)}`,
    tone: isOverdue(b) ? 'destructive' : undefined,
  }));
  const moveCard = (id: string, col: string): string | void => {
    const b = enrichedBuchungen.find(x => x.record_id === id);
    if (!b) return;
    const go = flowActionFor('buchungen', 'status', id, col);
    if (!go) return tx('Dieser Statuswechsel ist hier nicht möglich.');
    go();
    return tx('Im Ablauf bestätigen');
  };

  // ── Karte ─────────────────────────────────────────────────────────────
  const markers: MapMarker[] = geraete.flatMap(g => {
    const geo = g.fields.standort;
    if (!geo) return [];
    const z = lookupKey(g.fields.zustand);
    return [{
      id: `geraet:${g.record_id}`,
      lat: geo.lat,
      long: geo.long,
      title: g.fields.bezeichnung ?? '—',
      subtitle: g.fields.zustand?.label,
      tone: z === 'einsatzbereit' ? 'success' : z === 'defekt' ? 'destructive' : 'warning',
    } as MapMarker];
  });

  // ── Umsatz je Monat (ohne Stornos) ────────────────────────────────────
  const revenueRows: ChartRow<EnrichedBuchungen>[] = enrichedBuchungen
    .filter(b => lookupKey(b.fields.status) !== 'storniert')
    .map(b => ({ id: `buchungen:${b.record_id}`, data: b }));

  // ── Kopfzeile ─────────────────────────────────────────────────────────
  const pickups = enrichedBuchungen.filter(b => lookupKey(b.fields.status) === 'bestaetigt' && (b.fields.von ?? '').slice(0, 10) === todayKey);
  let context: string;
  if (overdue.length > 0) {
    context = overdue.length === 1
      ? tx`${namen(overdue.map(b => b.kundeName))} hat noch Geräte — ${countOf('buchungen', overdue.length, appLabel('buchungen'))} überfällig.`
      : tx`${namen(overdue.map(b => b.kundeName))} haben noch Geräte — ${countOf('buchungen', overdue.length, appLabel('buchungen'))} überfällig.`;
  } else if (pickups.length > 0) {
    context = tx`Heute holt ${namen(pickups.map(b => b.kundeName))} ab.`;
  } else if (toConfirm.length > 0) {
    context = tx`${namen(toConfirm.map(b => b.kundeName))} wartet auf eine Bestätigung.`;
  } else {
    context = tx`Alles im Plan — keine Rückgabe überfällig.`;
  }

  const viewButtons: { key: View; label: string; icon: React.ReactNode }[] = [
    { key: 'timeline', label: tx('Zeitleiste'), icon: <IconCalendarStats size={16} className="shrink-0" /> },
    { key: 'board', label: tx('Tafel'), icon: <IconLayoutKanban size={16} className="shrink-0" /> },
    { key: 'map', label: tx('Karte'), icon: <IconMap2 size={16} className="shrink-0" /> },
  ];

  const toggle = (f: Exclude<Focus, null>) => setFocus(cur => (cur === f ? null : f));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        <Button asChild>
          <a href="#/intents/buchung-anlegen"><IconPlus size={16} className="shrink-0" />{tx('Buchung anlegen')}</a>
        </Button>
      </div>

      <DashboardGrid
        variant="wide"
        kpis={
          <StatStrip>
            <StatStripItem
              title={tx('Verliehen')} value={out.length}
              tone="primary" onClick={() => toggle('out')} active={focus === 'out'}
            />
            <StatStripItem
              title={tx('Zu bestätigen')} value={toConfirm.length}
              tone={toConfirm.length > 0 ? 'warning' : 'default'} onClick={() => toggle('open')} active={focus === 'open'}
            />
            <StatStripItem
              title={tx('Überfällig')} value={overdue.length}
              tone={overdue.length > 0 ? 'destructive' : 'default'} onClick={() => toggle('overdue')} active={focus === 'overdue'}
            />
          </StatStrip>
        }
        primary={
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {viewButtons.map(v => (
                <Button key={v.key} size="sm" variant={view === v.key ? 'default' : 'outline'} onClick={() => setView(v.key)}>
                  {v.icon}{v.label}
                </Button>
              ))}
            </div>
            {view === 'timeline' && (
              <ResourceTimeline
                events={events}
                groups={groups}
                axis="day"
                defaultRange="2weeks"
                weekStartsOn={1}
                locale={dateFnsLocale()}
                onEventClick={ev => openBuchung(ev.id)}
                onEventDrop={reschedule}
                onEventResize={(id, s, e) => reschedule(id, s, e)}
                onEmptyClick={(date, group) => {
                  if (crud.buchungen.canWrite) crud.buchungen.openCreate({ von: format(date, 'yyyy-MM-dd'), geraet: group, status: 'angefragt' });
                }}
              />
            )}
            {view === 'board' && (
              <KanbanWidget
                cards={cards}
                columns={columns}
                defaultCollapsed={['storniert']}
                onCardClick={c => openBuchung(`x:${c.id}`)}
                onCardMove={moveCard}
                onAddCard={col => { if (crud.buchungen.canWrite) crud.buchungen.openCreate({ status: col }); }}
              />
            )}
            {view === 'map' && (
              <MapWidget
                markers={markers}
                onMarkerClick={m => {
                  const g = geraete.find(x => x.record_id === m.id.split(':')[1]);
                  if (g) crud.geraete.openDetail(g);
                }}
                legend={[
                  { label: lookupOption('geraete', 'zustand', 'einsatzbereit').label, tone: 'success' },
                  { label: lookupOption('geraete', 'zustand', 'in_wartung').label, tone: 'warning' },
                  { label: lookupOption('geraete', 'zustand', 'defekt').label, tone: 'destructive' },
                ]}
              />
            )}
          </div>
        }
        aside={
          <>
            <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
              <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                <IconAlertTriangle size={16} className="shrink-0 text-muted-foreground" />
                <h2 className="text-base font-semibold">{tx('Überfällige Rückgaben')}</h2>
              </div>
              {overdue.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted-foreground">{tx('Alles pünktlich — keine Rückgabe überfällig.')}</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="px-4 py-2 font-medium">{tx('Gerät / Kunde')}</th>
                      <th className="px-2 py-2 font-medium">{tx('Seit')}</th>
                      <th className="px-4 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {overdue.map(b => {
                      const go = advanceFor(b);
                      const days = differenceInCalendarDays(clock, parseISO(b.fields.bis as string));
                      return (
                        <tr key={b.record_id} className="cursor-pointer border-t border-border hover:bg-muted" onClick={() => crud.buchungen.openDetail(b)}>
                          <td className="min-w-0 px-4 py-2">
                            <div className="truncate font-medium">{b.geraetName}</div>
                            <div className="truncate text-xs text-muted-foreground">{b.kundeName}</div>
                          </td>
                          <td className="px-2 py-2 text-xs">
                            <span className="font-medium text-destructive">{tx`${days} Tage`}</span>
                            <div className="text-muted-foreground">{formatDate(b.fields.bis)}</div>
                          </td>
                          <td className="px-4 py-2 text-right">
                            {go && (
                              <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); go(); }}>
                                {tx('Rückgabe')}
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            <WorkList
              title={tx('Zu bestätigen')}
              items={toConfirm.map(b => {
                const go = advanceFor(b);
                return {
                  id: b.record_id,
                  title: `${b.kundeName} · ${b.geraetName}`,
                  secondLine: <><span className="font-medium text-amber-600">{b.fields.status?.label}</span><span className="text-muted-foreground"> · {formatDate(b.fields.von)}</span></>,
                  action: go ? { label: tx('Bestätigen'), onClick: go } : undefined,
                };
              })}
              onItemClick={id => { const r = toConfirm.find(x => x.record_id === id); if (r) crud.buchungen.openDetail(r); }}
              empty={{ text: tx('Keine offenen Anfragen.') }}
            />
            <WorkList
              title={tx('Wartungstermine')}
              items={upcomingMaint.slice(0, 8).map(w => {
                const days = differenceInCalendarDays(parseISO(w.fields.naechster_termin as string), clock);
                const urgent = days <= 14;
                const gid = extractRecordId(w.fields.geraet ?? null);
                const go = gid ? flowActionFor('geraete', 'zustand', gid, 'in_wartung') : null;
                return {
                  id: w.record_id,
                  title: geraetName(w.fields.geraet),
                  secondLine: <><span className={urgent ? 'font-medium text-destructive' : 'text-muted-foreground'}>{days < 0 ? tx`${-days} Tage überfällig` : days === 0 ? tx('Heute') : tx`in ${days} Tagen`}</span><span className="text-muted-foreground"> · {w.fields.art}</span></>,
                  action: go ? { label: tx('Warten'), onClick: go } : undefined,
                };
              })}
              onItemClick={id => { const w = wartungen.find(x => x.record_id === id); if (w) crud.wartungen.openDetail(crud.enriched.wartungen.find(x => x.record_id === id) ?? w); }}
              empty={{ text: tx('Keine Wartungstermine geplant.') }}
            />
            <ChartWidget
              title={tx('Umsatz je Monat')}
              rows={revenueRows}
              dimension={{ kind: 'time', accessor: r => r.data.fields.von ?? null, label: tx('Monat'), bucket: 'month' }}
              measure={{ aggregate: 'sum', label: tx('Umsatz'), value: r => r.data.fields.gesamtpreis ?? null, format: 'currency' }}
              timeEnd={todayKey}
              footer={<span className="text-xs text-muted-foreground">{tx('ohne Stornierungen')} · {tx`Wartung in 14 Tagen: ${dueSoon.length}`}</span>}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
