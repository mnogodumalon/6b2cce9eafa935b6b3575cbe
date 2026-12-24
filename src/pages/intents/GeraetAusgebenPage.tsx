/**
 * Gerät ausgeben — 2-Schritt-Wizard.
 * Steps: 1) Bestätigte Buchung wählen → 2) Abholung bestätigen (Prüfen & Status auf „abgeholt“ setzen).
 * Reads: buchungen (Kunde, Gerät, Zeitraum, Status). Writes: buchungen.status (updateBuchungenEntry via Flow-Hook).
 * Composes: IntentWizardShell, EntitySelectStep, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldDate, fieldLookup } from '@/lib/journey';
import { useGeraetAusgebenFlow } from '@/lib/journey/flows/GeraetAusgeben';
import { tx } from '@/i18n';

function shortDate(iso: string | null): string {
  if (!iso) return '?';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy');
  } catch {
    return iso;
  }
}

export default function GeraetAusgebenPage() {
  const [step, setStep] = useState(1);
  const flow = useGeraetAusgebenFlow({
    steps: { buchungen: 1 },
    where: {
      buchungen: r => fieldLookup(r, 'status')?.key === 'bestaetigt',
    },
    items: {
      buchungen: (r, ctx) => ({
        id: r.id,
        title: ctx.ref('kunde') ?? tx('Ohne Kunde'),
        subtitle: tx`${ctx.ref('geraet') ?? tx('Ohne Gerät')} · ${shortDate(fieldDate(r, 'von'))} – ${shortDate(fieldDate(r, 'bis'))}`,
      }),
    },
  });

  return (
    <IntentWizardShell
      title={tx('Gerät ausgeben')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Bei Abholung die bestätigte Buchung auf „abgeholt“ setzen.'),
        needs: [tx('Name des Kunden oder das gebuchte Gerät')],
      }}
    >
      <WizardStep label={tx('Buchung')} description={tx('Welche bestätigte Buchung wird gerade abgeholt?')}>
        <EntitySelectStep
          {...flow.picks.buchungen.select}
          {...flow.pick('buchungen')}
          searchPlaceholder={tx('Kunde oder Gerät suchen …')}
          emptyText={tx('Keine bestätigte Buchung vorhanden. Bestätige zuerst eine Buchung.')}
        />
      </WizardStep>
      <WizardStep label={tx('Prüfen')} description={tx('Abholung bestätigen — die Buchung wird auf „abgeholt“ gesetzt.')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            confirmLabel={tx('Abholung bestätigen')}
            items={[{ key: 'neuer-status', label: tx('Neuer Status'), value: tx('Abgeholt') }]}
            whatHappensNext={tx('Die Buchung gilt ab jetzt als abgeholt. Bei der Rückgabe erfasst du den Zustand des Geräts.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          actions={{ copy: false, print: false }}
          whatHappensNext={tx('Das Gerät ist ausgegeben. Sobald der Kunde es zurückbringt, erfasst du die Rückgabe.')}
          next={[
            { label: tx('Rückgabe erfassen'), href: '#/intents/rueckgabe-erfassen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
