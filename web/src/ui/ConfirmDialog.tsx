import { t } from '../xo/text';
import { Button, type ButtonProps } from './Button';
import { Dialog } from './Dialog';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  variant?: ButtonProps['variant'];
  onConfirm: () => void;
  onClose: () => void;
}

/** Modal confirmation dialog with primary/danger action and Cancel button. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  variant = 'danger',
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <div className="panel">
        <p>{body}</p>
        <div className="row">
          <Button
            variant={variant}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
