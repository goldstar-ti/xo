import { useEffect, useRef, useState } from 'react';
import { t } from '../xo/text';
import { dictate, stopDictation, voiceEnabled } from '../xo/voice';
import { IconButton } from '../ui';

/** A Dictate button for any text control; hidden when dictation is off or unsupported. */
export function MicButton({ onText, fk }: { onText: (text: string) => void; fk?: string }) {
  const [on, setOn] = useState(false);
  const [live, setLive] = useState('');
  const owner = useRef({});
  const onRef = useRef(on);
  onRef.current = on;
  const textRef = useRef(onText);
  textRef.current = onText;
  useEffect(
    () => () => {
      if (onRef.current) stopDictation();
    },
    [],
  );
  if (!voiceEnabled()) return null;
  return (
    <span className="voice tw:inline-flex tw:items-center tw:gap-2">
      <IconButton
        icon={on ? 'tabler/microphone-off' : 'tabler/microphone'}
        label={t(on ? 'voice.stop' : 'voice.start')}
        aria-pressed={on}
        className={on ? 'voice-btn listening' : 'voice-btn'}
        data-fk={fk}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          dictate(owner.current, (s) => textRef.current(s), { state: setOn, live: setLive });
        }}
      />
      <small className="voice-live" aria-live="polite">
        {live}
      </small>
    </span>
  );
}
