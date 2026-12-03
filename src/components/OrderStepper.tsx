import { setOrderStatusWithToast } from '../lib/actions';
import type { OrderStatus } from '../domain/types';

const STEPS: OrderStatus[] = ['Needed', 'Ordered', 'Shipped', 'Delivered'];

/** Needed → Ordered → Shipped → Delivered; the same control on the Orders page and the project board. */
export default function OrderStepper({
  id, name, status, compact = false,
}: { id: string; name: string; status: OrderStatus; compact?: boolean }) {
  return (
    <div role="group" aria-label={`Status of ${name}`} className="flex items-center justify-between gap-1">
      {STEPS.map((step) => (
        <button
          key={step}
          type="button"
          aria-pressed={status === step}
          onClick={(e) => { e.stopPropagation(); setOrderStatusWithToast(id, step); }}
          className={`flex-1 rounded-md border font-semibold transition-colors ${compact ? 'py-1 text-[10px]' : 'py-1.5 text-[11px]'} ${status === step ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}
        >
          {step}
        </button>
      ))}
    </div>
  );
}
