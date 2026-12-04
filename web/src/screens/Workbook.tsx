import { useEffect } from 'react';
import { notify } from '../ui';
import { useStore } from '../xo/store';
import { t } from '../xo/text';
import { Contents } from '../workbook/Contents';
import { SittingView } from '../workbook/SittingView';
import { firstOpen, sittingsOf, useBook, wbSettings } from '../workbook/model';

/** The workbook in XOR (/r/#/workbook): contents, then one sitting of a chapter at a time. */
export default function Workbook({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  const { book, error } = useBook();
  const unit = book && params[0] ? book.units.find((x) => x.id === params[0]) || null : null;
  const sits = unit ? sittingsOf(unit) : [];
  const n = Number(params[1]);
  const sitting = unit ? sits.find((x) => x.n === n) || null : null;
  const missing = !!book && !!params[0] && !unit;
  const stray = !!unit && !sitting;

  useEffect(() => {
    if (missing) {
      notify(t('workbook.not_found'));
      location.hash = '#/workbook';
    } else if (unit && stray) {
      location.hash = `#/workbook/${unit.id}/${firstOpen(unit).n}`;
    }
  }, [missing, stray, unit]);

  if (error) return <p className="empty">{t(error === 'missing' ? 'workbook.missing' : 'workbook.failed')}</p>;
  if (!book) return <p className="loading">{t('workbook.loading')}</p>;
  if (!params[0]) return (
      <div className="screen screen-fit workbook-screen">
        <Contents book={book} />
      </div>
    );
  if (!unit || !sitting) return null;
  return (
    <div className="screen screen-fit workbook-screen">
      <header className="page-head">
        <h1>{unit.title}</h1>
      </header>
      <SittingView key={`${unit.id}:${sitting.n}:${wbSettings().size}`} book={book} u={unit} s={sitting} />
    </div>
  );
}
