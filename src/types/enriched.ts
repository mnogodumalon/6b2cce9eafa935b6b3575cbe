import type { Buchungen, Rueckgaben, Wartungen } from './app';

export type EnrichedBuchungen = Buchungen & {
  kundeName: string;
  geraetName: string;
};

export type EnrichedRueckgaben = Rueckgaben & {
  buchungName: string;
};

export type EnrichedWartungen = Wartungen & {
  geraetName: string;
};
