import type { Geraete, Buchungen, Wartungen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { MediaThumbnail } from '@/components/widgets/MediaViewer';
import { MapRouteLinks } from '@/components/widgets/MapWidget';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface GeraeteDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Geraete;
  /** 1:N „Buchungen" (geraet): VOLLE Liste — der Block filtert auf diesen Record. */
  buchungenList: Buchungen[];
  /** Zeilen-Klick → overlay.push auf das Buchungen-Detail (nie der Edit-Dialog). */
  onOpenBuchungen: (record: Buchungen) => void;
  /** Kontextuelles „+": öffnet den Buchungen-Dialog mit diesem Record vorgesetzt. */
  onAddBuchungen?: () => void;
  /** 1:N „Wartungen" (geraet): VOLLE Liste — der Block filtert auf diesen Record. */
  wartungenList: Wartungen[];
  /** Zeilen-Klick → overlay.push auf das Wartungen-Detail (nie der Edit-Dialog). */
  onOpenWartungen: (record: Wartungen) => void;
  /** Kontextuelles „+": öffnet den Wartungen-Dialog mit diesem Record vorgesetzt. */
  onAddWartungen?: () => void;
}

export function GeraeteDetails({
  record,
  buchungenList,
  onOpenBuchungen,
  onAddBuchungen,
  wartungenList,
  onOpenWartungen,
  onAddWartungen,
}: GeraeteDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('geraete', 'bezeichnung')} value={record.fields.bezeichnung} format="text" />
        <RecordField label={fieldLabel('geraete', 'kategorie')} value={record.fields.kategorie} format="pill" />
        <RecordField label={fieldLabel('geraete', 'seriennummer')} value={record.fields.seriennummer} format="text" />
        <RecordField label={fieldLabel('geraete', 'foto')} className="md:col-span-2">
          {record.fields.foto ? (
            <MediaThumbnail src={record.fields.foto as string} fit="contain" className="max-h-64 w-full rounded-lg" />
          ) : '—'}
        </RecordField>
        <RecordField label={fieldLabel('geraete', 'tagespreis')} value={record.fields.tagespreis} format="text" />
        <RecordField label={fieldLabel('geraete', 'kaution')} value={record.fields.kaution} format="text" />
        <RecordField label={fieldLabel('geraete', 'zustand')} value={record.fields.zustand} format="pill" />
        <RecordField label={fieldLabel('geraete', 'standort')}>
          {record.fields.standort ? (
            <div className="space-y-1">
              <div>{record.fields.standort.info ?? `${record.fields.standort.lat}, ${record.fields.standort.long}`}</div>
              {/* Directions links — the map popup is hover-fleeting; the overlay
                  is the only mobile-reachable place for navigation. */}
              <MapRouteLinks lat={record.fields.standort.lat} long={record.fields.standort.long} />
            </div>
          ) : '—'}
        </RecordField>
      </RecordSection>

      <SatelliteSection
        title={appLabel('buchungen')}
        items={buchungenList.filter(r => extractRecordId(r.fields.geraet) === record.record_id)}
        map={r => ({ name: displayNameOf('buchungen', r.fields as Record<string, unknown>) || appLabel('buchungen'), meta: displayPart(r.fields.von) })}
        onOpen={onOpenBuchungen}
        onAdd={onAddBuchungen}
        getKey={r => r.record_id}
      />

      <SatelliteSection
        title={appLabel('wartungen')}
        items={wartungenList.filter(r => extractRecordId(r.fields.geraet) === record.record_id)}
        map={r => ({ name: displayNameOf('wartungen', r.fields as Record<string, unknown>) || appLabel('wartungen'), meta: displayPart(r.fields.datum) })}
        onOpen={onOpenWartungen}
        onAdd={onAddWartungen}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.GERAETE} recordId={record.record_id} readOnly={!perms.canWrite('geraete')} />
    </>
  );
}
