import { decode } from 'html-entities'
import { convert } from 'html-to-text'

const CONVERT_OPTIONS = {
  wordwrap: false,
  selectors: [
    { selector: 'a', options: { ignoreHref: true } },
    { selector: 'img', format: 'skip' },
  ],
}

export const htmlToPlainText = (html) => convert(html, CONVERT_OPTIONS).trim()

export const escapedHtmlToPlainText = (escapedHtml) => htmlToPlainText(decode(escapedHtml))

export const inferWorkMode = (value) => {
  const text = (value ?? '').toLowerCase().replace(/[^a-z]/g, '')
  if (text.includes('remote')) return 'remote'
  if (text.includes('hybrid')) return 'hybrid'
  if (text.includes('onsite')) return 'onsite'
  return 'unknown'
}
