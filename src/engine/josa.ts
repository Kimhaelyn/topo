/** Korean particle selection based on the final consonant of the word. */
type Pair = '은/는' | '이/가' | '와/과' | '을/를' | '으로/로';

function hasBatchim(word: string): boolean | null {
  const w = word.replace(/[\s)\]」'"’]+$/g, '').replace(/\s*\([^)]*\)$/, '');
  const ch = w[w.length - 1];
  if (!ch) return null;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return '013678'.includes(ch);
  if (/[a-zA-Z]/.test(ch)) return 'LMNlmn'.includes(ch);
  return null;
}

export function josa(word: string, pair: Pair): string {
  const [a, b] = pair.split('/');
  const bt = hasBatchim(word);
  if (bt === null) return `${word}${a}(${b})`;
  if (pair === '으로/로') {
    const last = word.trim().slice(-1).charCodeAt(0);
    const rieul = last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 === 8;
    return word + (bt && !rieul ? a : b);
  }
  // 은/는, 이/가, 와/과(과 after batchim), 을/를
  if (pair === '와/과') return word + (bt ? b : a);
  return word + (bt ? a : b);
}
