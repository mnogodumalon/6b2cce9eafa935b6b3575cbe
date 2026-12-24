/**
 * Wartung eintragen — 4-Schritt-Wizard.
 * Steps: 1) Gerät wählen → 2) Datum und Art eingeben → 3) Kosten, nächsten Termin und Zustand → 4) Prüfen & speichern.
 * Reads: geraete. Writes: wartungen (create), geraete (update zustand).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldLookup } from '@/lib/journey';
import { useWartungEintragenFlow } from '@/lib/journey/flows/WartungEintragen';
import { tx } from '@/i18n';

export default function WartungEintragenPage() {
  const [step, setStep] = useState(1);
  const flow = useWartungEintragenFlow({
    steps: { geraet: 1, geraete: 1, datum: 2, art: 2, kosten: 3, naechster_termin: 3, zustand: 3 },
    items: {
      geraet: r => ({
        id: r.id,
        title: fieldText(r, 'bezeichnung'),
        subtitle: [fieldLookup(r, 'kategorie')?.label, fieldLookup(r, 'zustand')?.label].filter(Boolean).join(' · '),
      }),
    },
    where: {
      geraet: r => fieldLookup(r, 'zustand') !== null,
    },
  });

  const pickGeraet = flow.pick('geraet');
  const pickGeraete = flow.pick('geraete');

  return (
    <IntentWizardShell
      title={tx('Wartung eintragen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine Wartung zu einem Gerät mit Art, Kosten und nächstem Termin erfassen.'),
        needs: [tx('Gerät'), tx('Datum und Art der Wartung')],
      }}
    >
      <WizardStep label={tx('Gerät')} description={tx('Für welches Gerät wurde die Wartung durchgeführt?')}>
        <EntitySelectStep
          {...flow.picks.geraet.select}
          {...pickGeraet}
          onSelect={id => {
            pickGeraet.onSelect(id);
            pickGeraete.onSelect(id);
          }}
          searchPlaceholder={tx('Gerät suchen …')}
        />
      </WizardStep>
      <WizardStep label={tx('Datum und Art')} description={tx('Wann wurde gewartet und was wurde gemacht?')} needs={['geraet']}>
        <div className="space-y-4">
          <Bound form={flow.forms.wartungen} name="datum" />
          <Bound form={flow.forms.wartungen} name="art" placeholder={tx('z. B. Ölwechsel, Sicherheitsprüfung')} />
          <StepNav onBack={() => setStep(1)} onNext={() => flow.validateStep(2)} nextStepLabel={tx('Kosten')} />
        </div>
      </WizardStep>
      <WizardStep label={tx('Kosten und Termin')} description={tx('Was hat die Wartung gekostet und wann ist die nächste fällig?')} needs={['datum', 'art']}>
        <div className="space-y-4">
          <Bound form={flow.forms.wartungen} name="kosten" />
          <Bound form={flow.forms.wartungen} name="naechster_termin" />
          <Bound form={flow.forms.geraete} name="zustand" hint={tx('Zustand des Geräts nach der Wartung')} />
          <StepNav onBack={() => setStep(2)} onNext={() => flow.validateStep(3)} nextStepLabel={tx('Prüfen')} />
        </div>
      </WizardStep>
      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            whatHappensNext={tx('Die Wartung wird gespeichert und der Zustand des Geräts aktualisiert.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[
            { label: tx('Weitere Wartung eintragen'), onClick: () => { flow.reset(); setStep(1); } },
            { label: tx('Rückgabe erfassen'), href: '#/intents/rueckgabe-erfassen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
