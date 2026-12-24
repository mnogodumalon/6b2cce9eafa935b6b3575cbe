/**
 * Buchung anlegen — 4-Schritt-Wizard.
 * Steps: 1) Kunden wählen → 2) Gerät wählen → 3) Zeitraum & Lieferung → 4) Prüfen & anlegen.
 * Reads: kunden, geraete, buchungen (Belegung + Überschneidungs-Check). Writes: buchungen (Status „angefragt“, Gesamtpreis berechnet das System).
 * Composes: IntentWizardShell, EntitySelectStep, AvailabilityRangePicker, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { AvailabilityRangePicker } from '@/components/blocks/AvailabilityRangePicker';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import {
  fieldText, fieldLookup, fieldNumber, fieldRef,
  occupancyFor, periodIsFree, todayIso,
} from '@/lib/journey';
import { useOccupancy } from '@/lib/journey';
import { useBuchungAnlegenFlow } from '@/lib/journey/flows/BuchungAnlegen';
import { formatCurrency } from '@/lib/formatters';
import { tx } from '@/i18n';

export default function BuchungAnlegenPage() {
  const [step, setStep] = useState(1);

  const flow = useBuchungAnlegenFlow({
    steps: { kunde: 1, geraet: 2, von: 3, bis: 3, lieferung: 3 },
    items: {
      kunde: k => ({
        id: k.id,
        title: fieldText(k, 'firma'),
        subtitle: `${fieldText(k, 'ansprechpartner_vorname')} ${fieldText(k, 'ansprechpartner_nachname')}`.trim(),
      }),
      geraet: g => {
        const preis = fieldNumber(g, 'tagespreis');
        return {
          id: g.id,
          title: fieldText(g, 'bezeichnung'),
          subtitle: [fieldLookup(g, 'kategorie')?.label, preis != null ? tx`${formatCurrency(preis)} pro Tag` : null]
            .filter(Boolean).join(' · '),
          status: fieldLookup(g, 'zustand') ?? undefined,
        };
      },
    },
    where: {
      geraet: g => fieldLookup(g, 'zustand')?.key === 'einsatzbereit',
    },
    check: async ({ port }) => {
      const f = flow.forms.buchungen;
      const geraetId = f.get('geraet') as string | null;
      const von = f.get('von') as string | null;
      const bis = f.get('bis') as string | null;
      if (!geraetId || !von || !bis) return null;
      const records = await port.list('buchungen', { filter: tx`'${geraetId}' in str(r.v_geraet)` });
      const mine = records.filter(r => fieldRef(r, 'geraet') === geraetId);
      const taken = occupancyFor('buchungen', mine, { resource: geraetId });
      return periodIsFree(von, bis, taken) ? null : tx('Das Gerät ist in diesem Zeitraum bereits gebucht.');
    },
  });

  const form = flow.forms.buchungen;
  const geraetId = (form.get('geraet') as string | null) || null;
  const belegung = useOccupancy(flow.port, 'buchungen', { resource: geraetId });
  const geraet = geraetId ? flow.picks.geraet.recordOf(geraetId) : undefined;
  const tagespreis = geraet ? fieldNumber(geraet, 'tagespreis') : null;

  return (
    <IntentWizardShell
      title={tx('Buchung anlegen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Eine Mietanfrage für einen Kunden und ein Gerät erfassen.'),
        needs: [tx('Kunde'), tx('Gewünschtes Gerät'), tx('Mietzeitraum')],
      }}
    >
      <WizardStep label={tx('Kunde')} description={tx('Für welchen Kunden ist die Buchung?')}>
        <EntitySelectStep
          {...flow.picks.kunde.select}
          {...flow.pick('kunde')}
          avatar="initials"
          searchPlaceholder={tx('Firma oder Ansprechpartner suchen …')}
        />
      </WizardStep>

      <WizardStep label={tx('Gerät')} description={tx('Welches Gerät soll gemietet werden?')}>
        <EntitySelectStep
          {...flow.picks.geraet.select}
          {...flow.pick('geraet')}
          avatar="none"
          searchPlaceholder={tx('Gerät suchen …')}
          emptyText={tx('Zurzeit ist kein Gerät einsatzbereit.')}
        />
      </WizardStep>

      <WizardStep
        label={tx('Zeitraum')}
        description={tx('Von wann bis wann wird das Gerät gebraucht? Belegte Tage sind ausgegraut.')}
        needs={['geraet']}
      >
        <div className="space-y-4">
          {geraet && (
            <div className="rounded-md bg-muted p-3 text-sm">
              <span className="font-medium">{fieldText(geraet, 'bezeichnung')}</span>
              {tagespreis != null && (
                <span className="text-muted-foreground">{tx` — ${formatCurrency(tagespreis)} pro Tag`}</span>
              )}
            </div>
          )}
          <AvailabilityRangePicker
            unit="days"
            {...form.range('von', 'bis', { blocked: belegung.blocked, unit: 'days' })}
            disablePast
          />
          <Bound form={form} name="lieferung" hint={tx('Das Gerät wird zum Kunden geliefert.')} />
          <p className="text-xs text-muted-foreground">{tx('Den Gesamtpreis berechnet das System aus Zeitraum und Tagespreis.')}</p>
          <StepNav
            onBack={() => setStep(2)}
            onNext={() => flow.validateStep(3)}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'status', label: tx('Status'), value: tx('Angefragt') }]}
            whatHappensNext={tx('Die Buchung wird als Anfrage gespeichert. Der Gesamtpreis wird vom System berechnet.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          restartLabel={tx('Weitere Buchung anlegen')}
          next={[
            { label: tx('Buchung bestätigen'), href: '#/intents/buchung-bestaetigen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
          whatHappensNext={tx('Als Nächstes kannst du die Anfrage bestätigen.')}
        />
      )}
    </IntentWizardShell>
  );
}
