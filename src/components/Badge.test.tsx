import { render, screen } from '@testing-library/react';
import Badge from './Badge';
import {
  DistressBadge, EffortPill, OrderStatusBadge, PriorityBadge, StoreBadge,
} from './Badges';

describe('Badge', () => {
  it('defaults to the soft secondary style', () => {
    render(<Badge tone="emerald">Ready</Badge>);
    expect(screen.getByText('Ready')).toHaveClass('bg-emerald-100', 'text-emerald-800', 'rounded');
  });

  it('primary is a solid colour with white text', () => {
    render(<Badge tone="emerald" variant="primary">Delivered</Badge>);
    expect(screen.getByText('Delivered')).toHaveClass('bg-emerald-600', 'text-white');
  });

  it('is never a fully rounded pill, and falls back to slate', () => {
    render(<Badge>Plain</Badge>);
    const el = screen.getByText('Plain');
    expect(el).not.toHaveClass('rounded-full');
    expect(el).toHaveClass('bg-slate-200', 'text-slate-700');
  });
});

describe('badges built on it', () => {
  it('all share one shape; only Delivered and Critical are solid', () => {
    render(
      <>
        <StoreBadge store="IKEA" />
        <EffortPill effort="S" />
        <PriorityBadge priority="Critical" />
        <PriorityBadge priority="Low" />
        <DistressBadge level={2} />
        <OrderStatusBadge status="Delivered" />
        <OrderStatusBadge status="Shipped" />
      </>,
    );
    const solid = ['Critical', 'Delivered'];
    ['IKEA', 'S · 1h', 'Critical', 'Low', 'Daily Friction', 'Delivered', 'Shipped'].forEach((t) => {
      const el = screen.getByText(t);
      expect(el).toHaveClass('rounded', 'text-[11px]');
      expect(el).not.toHaveClass('rounded-full');
      expect(el.className.includes('text-white')).toBe(solid.includes(t));
    });
  });
});
