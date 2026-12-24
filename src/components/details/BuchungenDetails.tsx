import type { Buchungen, Kunden, Geraete, Rueckgaben } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface BuchungenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Buchungen;
  /** N:1-Ziel „Kunden": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  kundenList: Kunden[];
  /** Klick auf die Kunden-Relation → overlay.push auf dessen Detail. */
  onOpenKunden?: (record: Kunden) => void;
  /** N:1-Ziel „Geraete": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  geraeteList: Geraete[];
  /** Klick auf die Geraete-Relation → overlay.push auf dessen Detail. */
  onOpenGeraete?: (record: Geraete) => void;
  /** 1:N „Rückgaben" (buchung): VOLLE Liste — der Block filtert auf diesen Record. */
  rueckgabenList: Rueckgaben[];
  /** Zeilen-Klick → overlay.push auf das Rueckgaben-Detail (nie der Edit-Dialog). */
  onOpenRueckgaben: (record: Rueckgaben) => void;
  /** Kontextuelles „+": öffnet den Rueckgaben-Dialog mit diesem Record vorgesetzt. */
  onAddRueckgaben?: () => void;
}

export function BuchungenDetails({
  record,
  kundenList,
  onOpenKunden,
  geraeteList,
  onOpenGeraete,
  rueckgabenList,
  onOpenRueckgaben,
  onAddRueckgaben,
}: BuchungenDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const kundeTarget = kundenList.find(r => r.record_id === extractRecordId(record.fields.kunde));
  const geraetTarget = geraeteList.find(r => r.record_id === extractRecordId(record.fields.geraet));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('buchungen', 'von')} value={record.fields.von} format="date" />
        <RecordField label={fieldLabel('buchungen', 'bis')} value={record.fields.bis} format="date" />
        <RecordField label={fieldLabel('buchungen', 'status')} value={record.fields.status} format="pill" />
        <RecordField label={fieldLabel('buchungen', 'gesamtpreis')} value={record.fields.gesamtpreis} format="text" />
        <RecordField label={fieldLabel('buchungen', 'lieferung')} value={record.fields.lieferung} format="bool" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={2}>
        <RecordRelation
          label={fieldLabel('buchungen', 'kunde')}
          name={kundeTarget ? (displayNameOf('kunden', kundeTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[kundeTarget?.fields.email, kundeTarget?.fields.telefon].filter(Boolean).join(' · ') || undefined}
          onClick={kundeTarget && onOpenKunden ? () => onOpenKunden!(kundeTarget!) : undefined}
        />
        <RecordRelation
          label={fieldLabel('buchungen', 'geraet')}
          name={geraetTarget ? (displayNameOf('geraete', geraetTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[geraetTarget?.fields.seriennummer].filter(Boolean).join(' · ') || undefined}
          onClick={geraetTarget && onOpenGeraete ? () => onOpenGeraete!(geraetTarget!) : undefined}
        />
      </RecordSection>

      <SatelliteSection
        title={appLabel('rueckgaben')}
        items={rueckgabenList.filter(r => extractRecordId(r.fields.buchung) === record.record_id)}
        map={r => ({ name: displayNameOf('rueckgaben', r.fields as Record<string, unknown>) || appLabel('rueckgaben'), meta: displayPart(r.fields.rueckgabedatum) })}
        onOpen={onOpenRueckgaben}
        onAdd={onAddRueckgaben}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.BUCHUNGEN} recordId={record.record_id} readOnly={!perms.canWrite('buchungen')} />
    </>
  );
}
