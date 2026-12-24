import { useEffect, useMemo, useState } from 'react';
import { PublicShell } from '@/components/PublicShell';
import {
  loadPublicPagesConfig,
  prepareChallenge,
  type PublicPagesConfig,
  type PublicPageConfig,
} from '@/lib/publicClient';
import {
  useStepForm,
  useJourneySubmit,
  useLiveList,
  occupancyFor,
  fieldText,
  fieldNumber,
  fieldLookup,
  optionsOf,
  formatFieldValue,
} from '@/lib/journey';
import { createPublicPort } from '@/lib/journey/publicPort';
import { IntentWizardShell, type WizardStep } from '@/components/blocks/IntentWizardShell';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { AvailabilityRangePicker } from '@/components/blocks/AvailabilityRangePicker';
import { Bound } from '@/components/blocks/Bound';
import { ChoiceGroup } from '@/components/blocks/ChoiceGroup';
import { LoadProblem } from '@/components/blocks/LoadProblem';
import { tx } from '@/i18n';

const SLUG = 'mietanfrage';
const DRAFT_KEY = 'mietanfrage';

export default function Mietanfrage() {
  const [cfg, setCfg] = useState<PublicPagesConfig | null>(null);
  const [page, setPage] = useState<PublicPageConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1);
  const [kategorie, setKategorie] = useState<string | null>(null);

  useEffect(() => {
    loadPublicPagesConfig(SLUG).then(c => {
      setCfg(c);
      setPage(c?.pages[SLUG] ?? null);
      setLoading(false);
    });
  }, []);

  const port = useMemo(() => (cfg && page ? createPublicPort(cfg, page) : null), [cfg, page]);

  const buchung = useStepForm('buchungen', {
    fields: ['kunde', 'geraet', 'von', 'bis'],
    required: { kunde: false },
    steps: { geraet: 1, von: 2, bis: 2 },
    autoComplete: true,
  });
  const kunde = useStepForm('kunden', {
    fields: ['firma', 'ansprechpartner_vorname', 'ansprechpartner_nachname', 'email', 'telefon'],
    required: { email: true, telefon: false },
    steps: { firma: 3, ansprechpartner_vorname: 3, ansprechpartner_nachname: 3, email: 3, telefon: 3 },
    autoComplete: true,
  });

  const submit = useJourneySubmit(
    port as NonNullable<typeof port>,
    [
      { key: 'kunde', entity: 'kunden', form: kunde },
      { key: 'buchung', entity: 'buchungen', form: buchung, primary: true, needs: ['kunde'], link: { kunde: 'kunde' } },
    ],
    { draftKey: DRAFT_KEY },
  );

  const geraete = useLiveList(port, 'geraete', { intervalMs: 0 });
  const buchungen = useLiveList(port, 'buchungen', { intervalMs: 60000 });

  const geraetId = (buchung.get('geraet') as string | null) ?? null;
  const blocked = useMemo(
    () => (geraetId ? occupancyFor('buchungen', buchungen.records, { resource: geraetId }) : []),
    [geraetId, buchungen.records],
  );

  if (loading || !cfg || !page || !port) {
    return <PublicShell loading={loading} unavailable={!loading} />;
  }

  const steps: WizardStep[] = [
    { label: tx('Gerät'), key: 'geraet', heading: tx('Welches Gerät möchtest du mieten?') },
    {
      label: tx('Zeitraum'),
      key: 'zeitraum',
      heading: tx('Wann brauchst du das Gerät?'),
      description: tx('Belegte Nächte sind durchgestrichen und lassen sich nicht auswählen.'),
    },
    { label: tx('Kontakt'), key: 'kontakt', heading: tx('Firma und Ansprechpartner') },
    { label: tx('Prüfen'), key: 'pruefen', heading: tx('Prüfen & absenden') },
  ];

  const kategorien = optionsOf('geraete', 'kategorie');
  const verfuegbar = geraete.records.filter(r => fieldLookup(r, 'zustand')?.key === 'einsatzbereit');
  const sichtbar = kategorie ? verfuegbar.filter(r => fieldLookup(r, 'kategorie')?.key === kategorie) : verfuegbar;

  const warmUp = () => {
    for (const ep of page.endpoints ?? []) {
      if (ep.op === 'create') prepareChallenge(cfg, page, 'POST', `/apps/${ep.app_id}/records`);
    }
  };

  const restart = () => {
    submit.reset();
    buchung.reset();
    kunde.reset();
    setKategorie(null);
    setStep(1);
  };

  if (submit.result) {
    return (
      <PublicShell title={page.title} description={page.description}>
        <div data-journey-success="">
          <SuccessStep
            result={submit.result}
            forms={[buchung, kunde]}
            title={tx('Danke, deine Anfrage ist da!')}
            whatHappensNext={tx('Wir prüfen deine Anfrage und melden uns per E-Mail bei dir, sobald sie bestätigt ist.')}
            next={[{ label: tx('Weitere Anfrage stellen'), onClick: restart }]}
          />
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell title={page.title} description={page.description}>
      <IntentWizardShell
        steps={steps}
        currentStep={step}
        onStepChange={setStep}
        back={false}
        forms={[buchung, kunde]}
        draftKey={DRAFT_KEY}
      >
        {step === 1 && (
          <div className="space-y-4" onPointerDown={warmUp}>
            {!geraete.loaded && geraete.error ? (
              <LoadProblem onRetry={geraete.reload} />
            ) : (
              <>
                <ChoiceGroup
                  id="mietanfrage-kategorie"
                  value={kategorie}
                  onChange={setKategorie}
                  allowClear
                  options={kategorien}
                  aria-labelledby={undefined}
                />
                {geraete.loaded && sichtbar.length === 0 && (
                  <p className="text-sm text-muted-foreground">{tx('Aktuell sind keine Geräte verfügbar.')}</p>
                )}
                <div className="grid gap-3 sm:grid-cols-2" id={buchung.fieldId('geraet')} tabIndex={-1}>
                  {sichtbar.map(r => {
                    const selected = geraetId === r.id;
                    const foto = fieldText(r, 'foto');
                    const preis = fieldNumber(r, 'tagespreis');
                    const kat = fieldLookup(r, 'kategorie');
                    return (
                      <button
                        className="text-left rounded-2xl border border-border overflow-hidden min-h-11 min-w-11 bg-card aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-ring"
                        key={r.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => buchung.set('geraet', r.id, fieldText(r, 'bezeichnung'))}
                      >
                        {foto && <img src={foto} alt={fieldText(r, 'bezeichnung')} className="w-full h-36 object-cover" />}
                        <div className="p-3 space-y-1">
                          <p className="font-semibold">{fieldText(r, 'bezeichnung')}</p>
                          {kat && (
                            <span className="inline-block rounded-sm bg-accent text-accent-foreground text-xs px-2 py-1">
                              {kat.label}
                            </span>
                          )}
                          {preis !== null && (
                            <p className="text-sm text-muted-foreground">
                              {tx`${formatFieldValue('geraete', 'tagespreis', preis)} pro Tag`}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {buchung.error('geraet') && <p className="text-sm text-destructive">{buchung.error('geraet')}</p>}
              </>
            )}
            <StepNav
              hideBack
              onNext={() => buchung.validate(['geraet'])}
              nextStepLabel={tx('Zeitraum')}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {buchungen.error && !buchungen.loaded ? (
              <LoadProblem onRetry={buchungen.reload} />
            ) : (
              <AvailabilityRangePicker {...buchung.range('von', 'bis', { blocked })} />
            )}
            <StepNav
              onBack={() => setStep(1)}
              onNext={() => buchung.validate(['von', 'bis'])}
              nextStepLabel={tx('Kontakt')}
              nextDisabled={!buchungen.loaded}
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <Bound form={kunde} name="firma" />
            <Bound form={kunde} name="ansprechpartner_vorname" />
            <Bound form={kunde} name="ansprechpartner_nachname" />
            <Bound form={kunde} name="email" />
            <Bound form={kunde} name="telefon" />
            <StepNav
              onBack={() => setStep(2)}
              onNext={() => kunde.validate()}
              nextStepLabel={tx('Prüfen')}
            />
          </div>
        )}

        {step === 4 && (
          <SummaryStep
            forms={[buchung, kunde]}
            submit={submit}
            confirmLabel={tx('Anfrage absenden')}
            whatHappensNext={tx('Das ist eine unverbindliche Anfrage. Unser Team bestätigt sie dir per E-Mail oder Telefon.')}
          />
        )}
      </IntentWizardShell>
    </PublicShell>
  );
}
