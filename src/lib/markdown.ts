const TASK_ITEM = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/;

/**
 * Flip the nth (0-based) task-list checkbox in Markdown source.
 * Returns the text unchanged if there is no such checkbox.
 */
export function toggleMarkdownCheckbox(text: string, index: number): string {
  let seen = -1;
  let inFence = false;
  return text.split('\n').map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      return line;
    }
    if (inFence) return line;
    const m = TASK_ITEM.exec(line);
    if (!m) return line;
    seen += 1;
    if (seen !== index) return line;
    return `${m[1]}${m[2] === ' ' ? 'x' : ' '}${m[3]}${line.slice(m[0].length)}`;
  }).join('\n');
}
