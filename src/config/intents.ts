/**
 * intents.ts — registry of intent workflow pages (Phase 2).
 *
 * The intents orchestrator REGISTERS every page it creates here; the sidebar
 * section (IntentsNav) renders automatically from this list — no Layout edit
 * needed. Keep `path` identical to the route added in App.tsx's
 * `<custom:routes>` block.
 *
 * ONLY write inside the marker blocks — everything outside is scaffold and is
 * overwritten on the next /build/update.
 *
 *   <custom:intent-imports>
 *   import { IconCalendarPlus } from '@tabler/icons-react';
 *   </custom:intent-imports>
 *   …
 *   <custom:intents>
 *   { path: '/intents/neue-buchung', label: { de: 'Neue Buchung', en: 'New booking' }, icon: IconCalendarPlus, description: { de: 'Buchung in 3 Schritten anlegen', en: 'Create a booking in 3 steps' } },
 *   </custom:intents>
 */
import type { ComponentType } from 'react';

// <custom:intent-imports>
import { IconCalendarPlus, IconCircleCheck, IconTruckDelivery, IconTruckReturn, IconTool } from '@tabler/icons-react';
// </custom:intent-imports>

export interface IntentLink {
  /** Route path as wired in App.tsx (HashRouter), e.g. '/intents/neue-buchung'. */
  path: string;
  /**
   * Short sidebar label (1–3 words). Preferred: both UI languages
   * ({ de, en } — the runtime switcher picks the active one; cs stays
   * readable for legacy entries). A plain string stays valid and renders as-is.
   */
  label: string | { de?: string; en?: string; cs?: string };
  /** Tabler icon COMPONENT reference (not rendered JSX), e.g. IconCalendarPlus. */
  icon?: ComponentType<{ size?: number | string; className?: string; stroke?: number | string }>;
  /**
   * One-line purpose. Same shape as `label`: prefer both UI languages so a
   * language switch reaches it; a plain string stays valid.
   */
  description?: string | { de?: string; en?: string; cs?: string };
}

export const INTENTS: IntentLink[] = [
  // <custom:intents>
  { path: '/intents/buchung-anlegen', label: { de: 'Buchung anlegen', en: 'Create booking' }, icon: IconCalendarPlus, description: { de: 'Kunde und Gerät wählen, Zeitraum festlegen und Buchung als angefragt erfassen', en: 'Select customer and equipment, set rental period, and record booking as requested' } },
  { path: '/intents/buchung-bestaetigen', label: { de: 'Buchung bestätigen', en: 'Confirm booking' }, icon: IconCircleCheck, description: { de: 'Eine angefragte Buchung bestätigen oder stornieren', en: 'Confirm or cancel a requested booking' } },
  { path: '/intents/geraet-ausgeben', label: { de: 'Gerät ausgeben', en: 'Hand out device' }, icon: IconTruckDelivery, description: { de: 'Bei Abholung die bestätigte Buchung auf abgeholt setzen', en: 'Set the confirmed booking to picked up at pickup' } },
  { path: '/intents/rueckgabe-erfassen', label: { de: 'Rückgabe erfassen', en: 'Record return' }, icon: IconTruckReturn, description: { de: 'Rückgabe mit Zustand, Schäden, Foto und Nachzahlung erfassen', en: 'Record return with condition, damage, photo, and additional payment' } },
  { path: '/intents/wartung-eintragen', label: { de: 'Wartung eintragen', en: 'Log maintenance' }, icon: IconTool, description: { de: 'Wartung zu einem Gerät mit Art, Kosten und nächstem Termin erfassen', en: 'Record maintenance for equipment with type, cost, and next due date' } },
  // </custom:intents>
];

/**
 * True only in the Phase-1 deploy bundle (the service flips it): the sidebar
 * then shows ghost rows ("werden erstellt…") until Phase 2 registers the real
 * pages and sets this back to false. Lives OUTSIDE the custom markers on
 * purpose — a scaffold update resets it to false (self-healing if Phase 2
 * never ran).
 */
export const INTENTS_PENDING = false;

/**
 * When the Phase-1 bundle was deployed (ISO, set by the service together with
 * INTENTS_PENDING). The sidebar stops showing the ghost row PENDING_MAX_MINUTES
 * later on its own: a Phase 2 that ended red (or never ran) used to leave a
 * pulsing "werden erstellt …" in every deployed Phase-1 bundle forever — no
 * code path redeploys Phase 1 without the flag (live 03.09.2026).
 */
export const INTENTS_PENDING_SINCE: string | null = null;
export const PENDING_MAX_MINUTES = 30;
