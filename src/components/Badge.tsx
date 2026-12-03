import type { ReactNode } from 'react';

export type BadgeTone = 'slate' | 'indigo' | 'emerald' | 'amber' | 'orange' | 'red' | 'sky' | 'purple' | 'blue' | 'yellow';

/**
 * secondary: soft tint, the default for almost everything (the look of the requirement badges).
 * primary: solid colour with white text, for the one thing that should stand out (e.g. Delivered).
 */
export type BadgeVariant = 'primary' | 'secondary';

const SECONDARY: Record<BadgeTone, string> = {
  slate: 'bg-slate-200 text-slate-700',
  indigo: 'bg-indigo-100 text-indigo-800',
  emerald: 'bg-emerald-100 text-emerald-800',
  amber: 'bg-amber-100 text-amber-800',
  orange: 'bg-orange-100 text-orange-800',
  red: 'bg-red-100 text-red-800',
  sky: 'bg-sky-100 text-sky-800',
  purple: 'bg-purple-100 text-purple-800',
  blue: 'bg-blue-100 text-blue-800',
  yellow: 'bg-yellow-100 text-yellow-900',
};

const PRIMARY: Record<BadgeTone, string> = {
  slate: 'bg-slate-700 text-white',
  indigo: 'bg-indigo-600 text-white',
  emerald: 'bg-emerald-600 text-white',
  amber: 'bg-amber-600 text-white',
  orange: 'bg-orange-600 text-white',
  red: 'bg-red-600 text-white',
  sky: 'bg-sky-600 text-white',
  purple: 'bg-purple-600 text-white',
  blue: 'bg-blue-600 text-white',
  yellow: 'bg-yellow-400 text-yellow-950',
};

interface Props {
  tone?: BadgeTone;
  variant?: BadgeVariant;
  title?: string;
  className?: string;
  children: ReactNode;
}

/** The one badge style used across the app. */
export default function Badge({
  tone = 'slate', variant = 'secondary', title, className = '', children,
}: Props) {
  const colours = variant === 'primary' ? PRIMARY[tone] : SECONDARY[tone];
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${colours} ${className}`}
    >
      {children}
    </span>
  );
}
