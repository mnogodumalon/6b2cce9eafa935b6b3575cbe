import type { Wartungen, Geraete } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface WartungenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Wartungen;
  /** N:1-Ziel „Geraete": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  geraeteList: Geraete[];
  /** Klick auf die Geraete-Relation → overlay.push auf dessen Detail. */
  onOpenGeraete?: (record: Geraete) => void;
}

export function WartungenDetails({
  record,
  geraeteList,
  onOpenGeraete,
}: WartungenDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const geraetTarget = geraeteList.find(r => r.record_id === extractRecordId(record.fields.geraet));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('wartungen', 'datum')} value={record.fields.datum} format="date" />
        <RecordField label={fieldLabel('wartungen', 'art')} value={record.fields.art} format="text" />
        <RecordField label={fieldLabel('wartungen', 'kosten')} value={record.fields.kosten} format="text" />
        <RecordField label={fieldLabel('wartungen', 'naechster_termin')} value={record.fields.naechster_termin} format="date" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={1}>
        <RecordRelation
          label={fieldLabel('wartungen', 'geraet')}
          name={geraetTarget ? (displayNameOf('geraete', geraetTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[geraetTarget?.fields.seriennummer].filter(Boolean).join(' · ') || undefined}
          onClick={geraetTarget && onOpenGeraete ? () => onOpenGeraete!(geraetTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.WARTUNGEN} recordId={record.record_id} readOnly={!perms.canWrite('wartungen')} />
    </>
  );
}
