import { FormProvider, useForm } from 'react-hook-form';
import * as store from '/js/store.js';
import { Sitting } from '../sitting/Sitting';
import { Button, notify } from '../ui';
import { useStore } from '../xo/store';
import { t } from '../xo/text';
import { closeTab, tabOf } from '../shell/panestore';
import { checkinId, emptyValues, saveCheckin, type CheckinType } from './model';
import { stepsFor } from './questions';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** One check-in as a sitting: the questions, answered through React Hook Form, saved with one button. Give it a key per type and day. */
export function CheckinForm({ type, day }: { type: CheckinType; day: string }) {
  useStore((s) => s.version(), []);
  const existing = store.get(checkinId(type, day));
  const form = useForm<Record<string, any>>({
    defaultValues: (() => {
      const base = emptyValues(type);
      const saved = existing?.data || {};
      return { ...base, ...saved, ...(base.review ? { review: { ...base.review, ...(saved.review || {}) } } : {}) };
    })(),
  });
  const save = () =>
    form.handleSubmit(async (values) => {
      // In the side pane the tab holding this check-in closes; on its own screen it hands over to Today.
      const tab = tabOf(document.activeElement);
      try {
        await saveCheckin(type, day, values);
        notify(t('checkin.saved_toast'), { kind: 'done' });
        if (tab) closeTab(tab.key);
        else location.hash = '#/today';
      } catch (err) {
        fail(err as Error);
      }
    })();
  return (
    <FormProvider {...form}>
      <Sitting
        steps={stepsFor(type, day)}
        mode={store.settings().checkinSteps || 'auto'}
        idBase="ci"
        className="checkin"
        labels={{
          progress: t('checkin.phone.progress_label'),
          stepOf: (n, total) => t('checkin.phone.step_of', { n, total }),
          back: t('checkin.phone.back'),
          next: t('checkin.phone.next'),
          tabs: t('checkin.steps.tabs_label'),
        }}
        finish={
          <div className="savebar pinned">
            <Button
              variant="primary"
              className="big"
              data-fk="ci-save"
              disabled={form.formState.isSubmitting}
              onClick={save}
            >
              {t('checkin.save')}
            </Button>
          </div>
        }
      />
    </FormProvider>
  );
}
