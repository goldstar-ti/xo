// The Dictation section of Settings: the switch for the microphone buttons and the language spoken.
import { t, text } from '../xo/text';
import { Field, Select } from '../ui';
import { SwitchRow, useSettings } from './useSettings';

/** Dictation: show the microphone buttons, and the language spoken. */
export function Voice() {
  const { s, save } = useSettings();
  const langs = Object.entries(text('settings.voice.langs')) as [string, string][];
  return (
    <section>
      <h2>{t('settings.voice.heading')}</h2>
      <div className="fields voice-fields">
        <div className="field half voice-switch">
          <SwitchRow label={t('settings.voice.show')} name="voice" checked={s.voice !== false} onChange={(on) => { void save({ voice: on }); }} />
        </div>
        <Field label={t('settings.voice.lang')} htmlFor="s-voiceLang" half>
          <Select id="s-voiceLang" options={langs} value={s.voiceLang || 'en-AU'} onChange={(e) => { void save({ voiceLang: e.target.value }); }} />
        </Field>
      </div>
      <p className="hint">{t('settings.voice.show_hint')}</p>
    </section>
  );
}
