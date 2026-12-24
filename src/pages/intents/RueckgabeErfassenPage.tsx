/**
 * Rückgabe erfassen — 5-Schritt-Wizard.
 * Steps: 1) Abgeholte Buchung wählen → 2) Rückgabedatum und Zustand → 3) Schäden und Foto → 4) Nachzahlung → 5) Prüfen & speichern.
 * Reads: buchungen (abgeholt), geraete, kunden (Namen). Writes: rueckgaben (create), buchungen.status (update), geraete.zustand (update).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldDate, fieldRef, todayIso } from '@/lib/journey';
import { useRueckgabeErfassenFlow } from '@/lib/journey/flows/RueckgabeErfassen';
import { tx } from '@/i18n';

function shortDate(iso: string | null): string {
  return iso ? format(parseISO(iso), 'dd.MM.yyyy') : '?';
}

export default function RueckgabeErfassenPage() {
  const [step, setStep] = useState(1);
  const flow = useRueckgabeErfassenFlow({
    steps: { buchung: 1, buchungen: 1, geraete: 1, rueckgabedatum: 2, zustand: 2, schaeden: 3, foto: 3, nachzahlung: 4 },
    items: {
      buchung: (b, ctx) => ({
        id: b.id,
        title: ctx.ref('kunde') ?? tx('Ohne Kunde'),
        subtitle: tx`${ctx.ref('geraet') ?? ''} · ${shortDate(fieldDate(b, 'von'))} – ${shortDate(fieldDate(b, 'bis'))}`,
      }),
    },
    initial: { rueckgabedatum: todayIso() },
  });

  // One pick drives all three records: the Rückgabe's Buchung, the Buchung to close and its Gerät.
  const pickBuchung = (id: string) => {
    flow.pick('buchung').onSelect(id);
    flow.targets.buchungen.onSelect(id);
    const rec = flow.picks.buchung.recordOf(id);
    const geraetId = rec ? fieldRef(rec, 'geraet') : null;
    if (geraetId) flow.targets.geraete.onSelect(geraetId);
  };

  return (
    <IntentWizardShell
      title={tx('Rückgabe erfassen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Erfasse die Rückgabe eines abgeholten Geräts mit Zustand und Schäden.'),
        needs: [tx('Die abgeholte Buchung'), tx('Zustand des Geräts'), tx('Ggf. ein Foto der Schäden')],
      }}
    >
      <WizardStep label={tx('Buchung')} description={tx('Welche abgeholte Buchung wird zurückgegeben?')}>
        <EntitySelectStep
          {...flow.picks.buchung.select}
          selectedId={flow.pick('buchung').selectedId}
          onSelect={pickBuchung}
          searchPlaceholder={tx('Kunde oder Gerät suchen …')}
          emptyText={tx('Keine abgeholte Buchung vorhanden.')}
        />
      </WizardStep>

      <WizardStep label={tx('Zustand')} description={tx('Wann kam das Gerät zurück und in welchem Zustand?')} needs={['buchung']}>
        <div className="space-y-4">
          <Bound form={flow.forms.rueckgaben} name="rueckgabedatum" />
          <Bound form={flow.forms.rueckgaben} name="zustand" label={tx('Zustand bei Rückgabe')} />
          <Bound form={flow.forms.geraete} name="zustand" label={tx('Zustand des Geräts ab jetzt')} />
          <StepNav onBack={() => setStep(1)} onNext={() => flow.validateStep(2)} nextStepLabel={tx('Schäden')} />
        </div>
      </WizardStep>

      <WizardStep label={tx('Schäden')} description={tx('Beschreibe Schäden und hänge bei Bedarf ein Foto an.')} needs={['buchung']}>
        <div className="space-y-4">
          <Bound form={flow.forms.rueckgaben} name="schaeden" rows={4} />
          <Bound form={flow.forms.rueckgaben} name="foto" />
          <StepNav onBack={() => setStep(2)} onNext={() => flow.validateStep(3)} nextStepLabel={tx('Nachzahlung')} />
        </div>
      </WizardStep>

      <WizardStep label={tx('Nachzahlung')} description={tx('Trage eine Nachzahlung ein, falls eine fällig wird.')} needs={['buchung']}>
        <div className="space-y-4">
          <Bound form={flow.forms.rueckgaben} name="nachzahlung" hint={tx('In Euro, leer lassen wenn keine')} />
          <StepNav onBack={() => setStep(3)} onNext={() => flow.validateStep(4)} nextStepLabel={tx('Prüfen')} />
        </div>
      </WizardStep>

      <WizardStep label={tx('Speichern')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            whatHappensNext={tx('Die Buchung gilt danach als zurückgegeben und das Gerät erhält den angegebenen Zustand.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          undo={flow.undo}
          next={[
            { label: tx('Weitere Rückgabe erfassen'), onClick: () => { flow.reset(); setStep(1); } },
            { label: tx('Wartung eintragen'), href: '#/intents/wartung-eintragen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
