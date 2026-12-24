/**
 * Buchung bestätigen — 2-Schritt-Wizard.
 * Steps: 1) Angefragte Buchung wählen → 2) Prüfen & bestätigen oder stornieren.
 * Reads: buchungen (kunde, geraet, von, bis, status). Writes: buchungen.status (update, via Hook).
 * Composes: IntentWizardShell, EntitySelectStep, SummaryStep (variants), SuccessStep (undo).
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldDate, fieldLookup, formatRange } from '@/lib/journey';
import { useBuchungBestaetigenFlow } from '@/lib/journey/flows/BuchungBestaetigen';
import { tx } from '@/i18n';

export default function BuchungBestaetigenPage() {
  const [step, setStep] = useState(1);
  const flow = useBuchungBestaetigenFlow({
    steps: { buchungen: 1 },
    where: {
      buchungen: r => fieldLookup(r, 'status')?.key === 'angefragt',
    },
    items: {
      buchungen: (r, ctx) => ({
        id: r.id,
        title: ctx.ref('kunde') ?? tx('Ohne Kunde'),
        subtitle: `${ctx.ref('geraet') ?? tx('Ohne Gerät')} · ${formatRange(fieldDate(r, 'von'), fieldDate(r, 'bis'), 'days')}`,
      }),
    },
  });

  return (
    <IntentWizardShell
      title={tx('Buchung bestätigen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine angefragte Buchung bestätigen oder stornieren.'),
        needs: [tx('Die angefragte Buchung')],
      }}
    >
      <WizardStep label={tx('Buchung')} description={tx('Welche angefragte Buchung möchtest du bearbeiten?')}>
        <EntitySelectStep
          {...flow.picks.buchungen.select}
          {...flow.pick('buchungen')}
          searchPlaceholder={tx('Kunde oder Gerät suchen …')}
          emptyText={tx('Es gibt keine angefragten Buchungen.')}
        />
      </WizardStep>
      <WizardStep label={tx('Prüfen')} description={tx('Bestätige die Buchung oder storniere sie.')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            variants={flow.actions}
            whatHappensNext={tx('Der Status der Buchung wird entsprechend gesetzt.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          next={[
            { label: tx('Gerät ausgeben'), href: '#/intents/geraet-ausgeben' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
