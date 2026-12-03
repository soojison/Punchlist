import { fireEvent, render, screen } from '@testing-library/react';
import TaskCheck from './TaskCheck';
import { RequirePill } from './Badges';

describe('TaskCheck', () => {
  it('is a labelled checkbox that reports changes', () => {
    const onChange = vi.fn();
    render(<TaskCheck title="Paint" state="ready" onChange={onChange} />);
    const box = screen.getByLabelText('Complete Paint');
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('is checked only when done, and never opens a parent card when clicked', () => {
    const open = vi.fn();
    render(
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <div onClick={open}><TaskCheck title="Paint" state="done" onChange={() => {}} /></div>,
    );
    expect(screen.getByLabelText('Complete Paint')).toBeChecked();
    fireEvent.click(screen.getByLabelText('Complete Paint').closest('label') as HTMLElement);
    expect(open).not.toHaveBeenCalled();
  });

  it('is unchecked while blocked', () => {
    render(<TaskCheck title="Paint" state="blocked" onChange={() => {}} />);
    expect(screen.getByLabelText('Complete Paint')).not.toBeChecked();
  });
});

describe('RequirePill icons', () => {
  it('uses 📦 for parts, 📋 for a pending step and ✅ once it is done, with the full text for screen readers', () => {
    const { container } = render(
      <>
        <RequirePill kind="order" short="Amazon: Anchors (Ordered)" full="Waiting on: Anchors [Ordered]" met={false} />
        <RequirePill kind="task" short="Patch" full="Requires: Patch [Pending]" met={false} />
        <RequirePill kind="task" short="Prime" full="Requires: Prime [Done]" met />
      </>,
    );
    const visible = Array.from(container.querySelectorAll('[aria-hidden]')).map((n) => n.textContent);
    expect(visible).toEqual(['📦 Amazon: Anchors (Ordered)', '📋 Patch', '✅ Prime']);
    expect(screen.getByText('Requires: Patch [Pending]')).toHaveClass('sr-only');
  });
});
