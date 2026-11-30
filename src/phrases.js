import escapeStringRegexp from 'escape-string-regexp'

const toPhrasePattern = (phrase) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escapeStringRegexp(phrase.trim())}(?![\\p{L}\\p{N}])`, 'iu')

export const hasPhrase = (text, phrases) => phrases.some((phrase) => toPhrasePattern(phrase).test(text))

export const toComparableText = (value) =>
  (value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
