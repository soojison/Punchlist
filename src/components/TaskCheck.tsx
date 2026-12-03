import { Circle, CheckCircle2, Lock } from 'lucide-react';

export type TaskCheckState = 'done' | 'ready' | 'blocked';

interface Props {
  title: string;
  state: TaskCheckState;
  onChange: () => void;
  size?: number;
}

/**
 * Round status control as in the prototype: an open circle for a ready task, a lock while it
 * waits, a green check once done. It is still a real checkbox underneath for keyboard and screen readers.
 */
export default function TaskCheck({
  title, state, onChange, size = 20,
}: Props) {
  let icon = <Circle size={size} className="text-slate-400 transition-colors hover:text-emerald-600" aria-hidden />;
  if (state === 'done') icon = <CheckCircle2 size={size} className="text-emerald-600" aria-hidden />;
  else if (state === 'blocked') icon = <Lock size={size} className="text-red-500" aria-hidden />;
  return (
    // The label's click is stopped so using the control never opens the card's drawer.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events
    <label className="relative inline-flex shrink-0 cursor-pointer rounded-full has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500" onClick={(e) => e.stopPropagation()}>
      <input
        type="checkbox"
        className="sr-only"
        aria-label={`Complete ${title}`}
        checked={state === 'done'}
        onChange={onChange}
      />
      {icon}
    </label>
  );
}
