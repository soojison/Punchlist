import { safeUrl } from './links';
import { toggleMarkdownCheckbox } from './markdown';

describe('safeUrl', () => {
  it('accepts http(s) and adds https to bare domains', () => {
    expect(safeUrl('https://youtu.be/abc')).toBe('https://youtu.be/abc');
    expect(safeUrl('http://example.com')).toBe('http://example.com/');
    expect(safeUrl('  example.com/manual.pdf ')).toBe('https://example.com/manual.pdf');
    expect(safeUrl('localhost:3000')).toBe('https://localhost:3000/');
  });

  it('rejects empty and unsafe schemes', () => {
    expect(safeUrl('')).toBeNull();
    expect(safeUrl(undefined)).toBeNull();
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,<b>x</b>')).toBeNull();
    expect(safeUrl('mailto:a@b.com')).toBeNull();
    expect(safeUrl('file:///etc/passwd')).toBeNull();
  });
});

describe('toggleMarkdownCheckbox', () => {
  const md = '# T\n- [ ] one\n- [x] two\n* [ ] three\n1. [ ] four';

  it('flips only the nth checkbox', () => {
    expect(toggleMarkdownCheckbox(md, 0)).toBe('# T\n- [x] one\n- [x] two\n* [ ] three\n1. [ ] four');
    expect(toggleMarkdownCheckbox(md, 1)).toBe('# T\n- [ ] one\n- [ ] two\n* [ ] three\n1. [ ] four');
    expect(toggleMarkdownCheckbox(md, 3)).toBe('# T\n- [ ] one\n- [x] two\n* [ ] three\n1. [x] four');
  });

  it('ignores checkboxes in code fences and out-of-range indexes', () => {
    const fenced = '```\n- [ ] not real\n```\n- [ ] real';
    expect(toggleMarkdownCheckbox(fenced, 0)).toBe('```\n- [ ] not real\n```\n- [x] real');
    expect(toggleMarkdownCheckbox(md, 9)).toBe(md);
    expect(toggleMarkdownCheckbox('', 0)).toBe('');
  });

  it('preserves indentation and trailing text', () => {
    expect(toggleMarkdownCheckbox('  - [X] nested [link](x)', 0)).toBe('  - [ ] nested [link](x)');
  });
});
