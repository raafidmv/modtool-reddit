/**
 * Pure TypeScript Porter Stemmer implementation.
 * Reduces inflected words to their base/stem form for consistent counting.
 * E.g.: "running" → "run", "words" → "word", "happiness" → "happi"
 *
 * Based on the Martin Porter algorithm (1980).
 * No external dependencies.
 */

function hasSuffix(word: string, suffix: string): boolean {
  return word.endsWith(suffix);
}

function consonantSequenceCount(word: string): number {
  let count = 0;
  let prevWasVowel = false;

  for (let i = 0; i < word.length; i++) {
    const char = word[i] ?? '';
    const prevChar = i > 0 ? (word[i - 1] ?? '') : '';
    const isVowel = 'aeiou'.includes(char) ||
      (char === 'y' && i > 0 && !'aeiou'.includes(prevChar));

    if (!isVowel && prevWasVowel) count++;
    prevWasVowel = isVowel;
  }

  if (!prevWasVowel) count++;
  return count;
}

function containsVowel(word: string): boolean {
  for (let i = 0; i < word.length; i++) {
    const char = word[i] ?? '';
    const prevChar = i > 0 ? (word[i - 1] ?? '') : '';
    if ('aeiou'.includes(char)) return true;
    if (char === 'y' && i > 0 && !'aeiou'.includes(prevChar)) return true;
  }
  return false;
}

function endsWithDoubleConsonant(word: string): boolean {
  if (word.length < 2) return false;
  const last = word[word.length - 1] ?? '';
  const prev = word[word.length - 2] ?? '';
  return last !== '' && last === prev && !'aeiou'.includes(last);
}

function endsWithCVC(word: string): boolean {
  if (word.length < 3) return false;
  const c1 = word[word.length - 3] ?? '';
  const c2 = word[word.length - 2] ?? '';
  const c3 = word[word.length - 1] ?? '';
  return c1 !== '' && c2 !== '' && c3 !== '' &&
    !'aeiou'.includes(c1) && 'aeiou'.includes(c2) && !'aeiouwy'.includes(c3);
}

/** Step 1a: plurals and -ed/-ing */
function step1a(word: string): string {
  if (hasSuffix(word, 'sses')) return word.slice(0, -2);
  if (hasSuffix(word, 'ies')) return word.slice(0, -2);
  if (hasSuffix(word, 'ss')) return word;
  if (hasSuffix(word, 's')) return word.slice(0, -1);
  return word;
}

function step1b(word: string): string {
  if (hasSuffix(word, 'eed')) {
    const stem = word.slice(0, -3);
    if (consonantSequenceCount(stem) > 0) return stem + 'ee';
    return word;
  }
  if (hasSuffix(word, 'ed')) {
    const stem = word.slice(0, -2);
    if (containsVowel(stem)) return step1bHelper(stem);
    return word;
  }
  if (hasSuffix(word, 'ing')) {
    const stem = word.slice(0, -3);
    if (containsVowel(stem)) return step1bHelper(stem);
    return word;
  }
  return word;
}

function step1bHelper(word: string): string {
  if (hasSuffix(word, 'at') || hasSuffix(word, 'bl') || hasSuffix(word, 'iz')) {
    return word + 'e';
  }
  if (endsWithDoubleConsonant(word) && !hasSuffix(word, 'l') && !hasSuffix(word, 's') && !hasSuffix(word, 'z')) {
    return word.slice(0, -1);
  }
  if (consonantSequenceCount(word) === 1 && endsWithCVC(word)) {
    return word + 'e';
  }
  return word;
}

function step1c(word: string): string {
  if (hasSuffix(word, 'y') && containsVowel(word.slice(0, -1))) {
    return word.slice(0, -1) + 'i';
  }
  return word;
}

function step2(word: string): string {
  const suffixes: [string, string][] = [
    ['ational', 'ate'], ['tional', 'tion'], ['enci', 'ence'], ['anci', 'ance'],
    ['izer', 'ize'], ['bli', 'ble'], ['alli', 'al'], ['entli', 'ent'],
    ['eli', 'e'], ['ousli', 'ous'], ['ization', 'ize'], ['ation', 'ate'],
    ['ator', 'ate'], ['alism', 'al'], ['iveness', 'ive'], ['fulness', 'ful'],
    ['ousness', 'ous'], ['aliti', 'al'], ['iviti', 'ive'], ['biliti', 'ble'],
    ['logi', 'log'],
  ];
  for (const [suffix, replacement] of suffixes) {
    if (hasSuffix(word, suffix)) {
      const stem = word.slice(0, -suffix.length);
      if (consonantSequenceCount(stem) > 0) return stem + replacement;
    }
  }
  return word;
}

function step3(word: string): string {
  const suffixes: [string, string][] = [
    ['icate', 'ic'], ['ative', ''], ['alize', 'al'], ['iciti', 'ic'],
    ['ical', 'ic'], ['ful', ''], ['ness', ''],
  ];
  for (const [suffix, replacement] of suffixes) {
    if (hasSuffix(word, suffix)) {
      const stem = word.slice(0, -suffix.length);
      if (consonantSequenceCount(stem) > 0) return stem + replacement;
    }
  }
  return word;
}

function step4(word: string): string {
  const suffixes: string[] = [
    'al', 'ance', 'ence', 'er', 'ic', 'able', 'ible', 'ant', 'ement',
    'ment', 'ent', 'ion', 'ou', 'ism', 'ate', 'iti', 'ous', 'ive', 'ize',
  ];
  for (const suffix of suffixes) {
    if (hasSuffix(word, suffix)) {
      const stem = word.slice(0, -suffix.length);
      const m = consonantSequenceCount(stem);
      if (suffix === 'ion') {
        if (m > 1 && (hasSuffix(stem, 's') || hasSuffix(stem, 't'))) return stem;
      } else {
        if (m > 1) return stem;
      }
    }
  }
  return word;
}

function step5a(word: string): string {
  if (hasSuffix(word, 'e')) {
    const stem = word.slice(0, -1);
    const m = consonantSequenceCount(stem);
    if (m > 1) return stem;
    if (m === 1 && !endsWithCVC(stem)) return stem;
  }
  return word;
}

function step5b(word: string): string {
  if (consonantSequenceCount(word) > 1 && endsWithDoubleConsonant(word) && hasSuffix(word, 'l')) {
    return word.slice(0, -1);
  }
  return word;
}

/**
 * Stem a single word to its base form.
 * Input should be lowercase with no punctuation.
 */
export function stem(word: string): string {
  if (word.length <= 2) return word;

  let w = word.toLowerCase();
  w = step1a(w);
  w = step1b(w);
  w = step1c(w);
  w = step2(w);
  w = step3(w);
  w = step4(w);
  w = step5a(w);
  w = step5b(w);

  return w;
}
