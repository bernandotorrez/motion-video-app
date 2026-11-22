import { Card, ComboBox, NumberField, Select, Slider, Switch, ToggleButton, ToggleGroup } from '@gerak/ui';
import { useTranslation } from 'react-i18next';
import { CostEstimateLine } from '../../studio/estimate/CostEstimateLine';
import { useCostEstimate } from '../../lib/useCostEstimate';
import { ASPECTS, DURATION_MAX, DURATION_MIN, THEME_IDS, type AspectOption, type HomeOptions } from './homeOptions';

const INDONESIAN = 'id';
const ENGLISH = 'en';
const ASPECT_KEY: Record<AspectOption, string> = { '16:9': 'ratio169', '9:16': 'ratio916', '1:1': 'ratio11', '4:5': 'ratio45' };
const AUDIENCES = [
  { id: 'umum', key: 'umum' },
  { id: 'anak SD', key: 'anakSd' },
  { id: 'remaja', key: 'remaja' },
  { id: 'profesional', key: 'profesional' },
] as const;

/** Isi panel opsi video (docs/06 §4.3). Dipasang di dalam `Popover` oleh Beranda. */
export function OptionsPanel({ options, onChange, brief }: { options: HomeOptions; onChange: (patch: Partial<HomeOptions>) => void; brief: string }) {
  const { t } = useTranslation();
  const estimate = useCostEstimate({ brief, durationSec: options.durationSec, quality: 'balanced' });
  const audienceOptions = AUDIENCES.map((a) => ({ id: a.id, label: t(`home.options.aud.${a.key}`) }));
  const languageOptions = [
    { id: 'id', label: t('home.options.lang.id') },
    { id: 'en', label: t('home.options.lang.en') },
  ];

  const setLanguage = (id: string | null) => {
    if (id === ENGLISH || id === INDONESIAN) onChange({ language: id });
  };

  return (
    <div className="flex w-[min(520px,80vw)] flex-col gap-5">
      <ToggleGroup
        aria-label={t('home.options.ratio')}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[options.aspect]}
        onSelectionChange={(keys) => {
          const next = [...keys][0];
          if (typeof next === 'string' && (ASPECTS as readonly string[]).includes(next)) onChange({ aspect: next as AspectOption });
        }}
      >
        {ASPECTS.map((a) => (
          <ToggleButton key={a} id={a} aria-label={t(`home.options.${ASPECT_KEY[a]}`)}>
            {a}
          </ToggleButton>
        ))}
      </ToggleGroup>

      <div className="flex items-end gap-4">
        <div className="flex-1">
          <Slider label={t('home.options.duration')} minValue={DURATION_MIN} maxValue={DURATION_MAX} step={5} value={options.durationSec} onChange={(v) => onChange({ durationSec: v })} />
        </div>
        <div className="w-28">
          <NumberField label={t('home.options.duration')} minValue={DURATION_MIN} maxValue={DURATION_MAX} step={5} value={options.durationSec} onChange={(v) => onChange({ durationSec: v })} />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-label font-semibold text-ui-ink">{t('home.options.theme')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {THEME_IDS.map((id) => (
            <Card key={id} isSelected={options.themeId === id} onSelectedChange={() => onChange({ themeId: id })}>
              <span className="text-label font-semibold">{t(`theme.${id}`)}</span>
            </Card>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-4">
        <ComboBox
          label={t('home.options.audience')}
          options={audienceOptions}
          placeholder={t('home.options.audiencePlaceholder')}
          allowsCustomValue
          inputValue={audienceLabel(options.audience, audienceOptions)}
          onInputChange={(v) => onChange({ audience: audienceValue(v, audienceOptions) })}
        />
        <Select
          label={t('home.options.language')}
          options={languageOptions}
          placeholder={t('home.options.languagePlaceholder')}
          selectedKey={options.language}
          onSelectionChange={setLanguage}
        />
      </div>

      <Switch isSelected={options.captions} onChange={(v) => onChange({ captions: v })}>
        {t('home.options.subtitle')}
      </Switch>

      <CostEstimateLine state={estimate} />
    </div>
  );
}

/** Saran audiens disimpan sebagai nilai stabil ("anak SD") tetapi ditampilkan terjemahannya; teks bebas apa adanya. */
function audienceLabel(value: string, opts: { id: string; label: string }[]): string {
  return opts.find((o) => o.id === value)?.label ?? value;
}
function audienceValue(input: string, opts: { id: string; label: string }[]): string {
  return opts.find((o) => o.label === input)?.id ?? input;
}
