import { describe, expect, it } from 'vitest';
import { parseRich, textWidth, wrapRich } from './font';

const text = (lines: { text: string }[][]) => lines.map((l) => l.map((s) => s.text).join(''));

describe('rich text', () => {
  it('splits colour spans and keeps the rest in the base colour', () => {
    const spans = parseRich('Grid {blue:06-07} now', 'grey', { blue: '#00f' });
    expect(spans).toEqual([
      { text: 'Grid ', color: 'grey' },
      { text: '06-07', color: '#00f' },
      { text: ' now', color: 'grey' },
    ]);
  });

  it('keeps punctuation attached to a coloured word', () => {
    const lines = wrapRich(parseRich('Grid {blue:06-07}. Next', 'grey', { blue: '#00f' }), 300, 'body');
    expect(text(lines)).toEqual(['Grid 06-07. Next']);
  });

  it('wraps at the width without splitting words', () => {
    const lines = wrapRich(parseRich('aaa bbb ccc', 'k', {}), textWidth('aaa bbb', 'body'), 'body');
    expect(text(lines)).toEqual(['aaa bbb', 'ccc']);
  });

  it('draws body text in mixed case and bold in capitals', () => {
    expect(textWidth('Mm', 'body')).toBe(7 + 1 + 7);
    expect(textWidth('ab', 'bold')).toBe(textWidth('AB', 'bold'));
  });
});
