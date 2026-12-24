import type { Rueckgaben, Buchungen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { MediaThumbnail } from '@/components/widgets/MediaViewer';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface RueckgabenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Rueckgaben;
  /** N:1-Ziel „Buchungen": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  buchungenList: Buchungen[];
  /** Klick auf die Buchungen-Relation → overlay.push auf dessen Detail. */
  onOpenBuchungen?: (record: Buchungen) => void;
}

export function RueckgabenDetails({
  record,
  buchungenList,
  onOpenBuchungen,
}: RueckgabenDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const buchungTarget = buchungenList.find(r => r.record_id === extractRecordId(record.fields.buchung));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('rueckgaben', 'rueckgabedatum')} value={record.fields.rueckgabedatum} format="date" />
        <RecordField label={fieldLabel('rueckgaben', 'zustand')} value={record.fields.zustand} format="pill" />
        <RecordField label={fieldLabel('rueckgaben', 'schaeden')} value={record.fields.schaeden} format="longtext" className="md:col-span-2" />
        <RecordField label={fieldLabel('rueckgaben', 'foto')} className="md:col-span-2">
          {record.fields.foto ? (
            <MediaThumbnail src={record.fields.foto as string} fit="contain" className="max-h-64 w-full rounded-lg" />
          ) : '—'}
        </RecordField>
        <RecordField label={fieldLabel('rueckgaben', 'nachzahlung')} value={record.fields.nachzahlung} format="text" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={1}>
        <RecordRelation
          label={fieldLabel('rueckgaben', 'buchung')}
          name={buchungTarget ? (displayNameOf('buchungen', buchungTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={undefined}
          onClick={buchungTarget && onOpenBuchungen ? () => onOpenBuchungen!(buchungTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.RUECKGABEN} recordId={record.record_id} readOnly={!perms.canWrite('rueckgaben')} />
    </>
  );
}
