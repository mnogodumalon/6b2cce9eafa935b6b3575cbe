import type { EnrichedBuchungen, EnrichedRueckgaben, EnrichedWartungen } from '@/types/enriched';
import type { Buchungen, Geraete, Kunden, Rueckgaben, Wartungen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface BuchungenMaps {
  kundenMap: Map<string, Kunden>;
  geraeteMap: Map<string, Geraete>;
}

export function enrichBuchungen(
  buchungen: Buchungen[],
  maps: BuchungenMaps
): EnrichedBuchungen[] {
  return buchungen.map(r => ({
    ...r,
    kundeName: resolveDisplay(r.fields.kunde, maps.kundenMap, 'firma'),
    geraetName: resolveDisplay(r.fields.geraet, maps.geraeteMap, 'bezeichnung'),
  }));
}

interface RueckgabenMaps {
  buchungenMap: Map<string, Buchungen>;
}

export function enrichRueckgaben(
  rueckgaben: Rueckgaben[],
  maps: RueckgabenMaps
): EnrichedRueckgaben[] {
  return rueckgaben.map(r => ({
    ...r,
    buchungName: resolveDisplay(r.fields.buchung, maps.buchungenMap, 'status'),
  }));
}

interface WartungenMaps {
  geraeteMap: Map<string, Geraete>;
}

export function enrichWartungen(
  wartungen: Wartungen[],
  maps: WartungenMaps
): EnrichedWartungen[] {
  return wartungen.map(r => ({
    ...r,
    geraetName: resolveDisplay(r.fields.geraet, maps.geraeteMap, 'bezeichnung'),
  }));
}
