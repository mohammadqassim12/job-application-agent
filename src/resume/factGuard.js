import { hasPhrase, toComparableText } from '../phrases.js'

const NUMBER = /(?<![\p{L}\p{N}])(?<!\d[.,])\d+(?:[.,]\d+)*/gu
const WORD = /[\p{L}\p{N}]+(?:[+#]+(?![\p{L}\p{N}]))?/gu
const INNER_UPPERCASE = /.\p{Lu}/u
const LEADING_UPPERCASE = /^\p{Lu}/u
const SYMBOL_SUFFIX = /[+#]$/
const SENTENCE_START = /(?:^|[.!?:]\s+|\n\s*)["'“‘([]*$/u
const PLURAL_SUFFIX = /s$/
const FIRST_PERSON_PRONOUN = 'I'
const LOCATION_PARTS = ['city', 'region', 'countryCode']
const NARRATIVE_LABEL = 'summary or highlights'

const isSameText = (first, second) => toComparableText(first) === toComparableText(second)

const isKeptOrRemoved = (original, copy) => copy === '' || copy === original

const toDigits = (value) => (value ?? '').replace(/\D/g, '')

const collectStrings = (value) => {
  if (typeof value === 'string') return [value]
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectStrings)
  return []
}

const toFullText = (resume) => collectStrings(resume).join('\n')

const withoutContactDetails = ({ basics: { label, summary }, ...sections }) => ({
  ...sections,
  basics: { label, summary },
})

const collectNumbers = (strings) =>
  strings.flatMap((text) => text.match(NUMBER) ?? []).map((number) => number.replaceAll(',', ''))

const isSentenceStart = (text, index) => SENTENCE_START.test(text.slice(0, index))

const isNotableTerm = (text, { 0: word, index }) => {
  if (word === FIRST_PERSON_PRONOUN) return false
  if (INNER_UPPERCASE.test(word) || SYMBOL_SUFFIX.test(word)) return true
  return LEADING_UPPERCASE.test(word) && !isSentenceStart(text, index)
}

const collectNotableTerms = (text) =>
  [...text.matchAll(WORD)].filter((match) => isNotableTerm(text, match)).map(([word]) => word)

const toTermVariants = (term) => [term, `${term}s`, term.replace(PLURAL_SUFFIX, '')].filter(Boolean)

const toNarrative = (resume) => [
  resume.basics.summary,
  ...resume.work.flatMap((job) => [job.summary, ...job.highlights]),
  ...resume.projects.flatMap((project) => [project.description, ...project.highlights]),
]

const checkIdentity = ({ basics: original }, { basics: copy }) =>
  [
    { rule: 'nameChanged', where: 'basics.name', value: copy.name, isSame: isSameText(original.name, copy.name) },
    {
      rule: 'emailChanged',
      where: 'basics.email',
      value: copy.email,
      isSame: original.email.toLowerCase() === copy.email.toLowerCase(),
    },
    {
      rule: 'phoneChanged',
      where: 'basics.phone',
      value: copy.phone,
      isSame: toDigits(original.phone) === toDigits(copy.phone),
    },
    { rule: 'linkChanged', where: 'basics.url', value: copy.url, isSame: isKeptOrRemoved(original.url, copy.url) },
  ]
    .filter(({ isSame }) => !isSame)
    .map(({ rule, where, value }) => ({ rule, where, value }))

const checkLabel = (master, { basics: { label } }) => {
  const knownLabels = [master.basics.label, ...master.work.map((job) => job.position)]
  const isKnown = label === '' || knownLabels.some((known) => isSameText(known, label))
  return isKnown ? [] : [{ rule: 'labelChanged', where: 'basics.label', value: label }]
}

const checkLocation = ({ basics: { location: original } }, { basics: { location: copy } }) =>
  LOCATION_PARTS.filter((part) => copy[part] !== '' && !isSameText(original[part], copy[part])).map((part) => ({
    rule: 'locationChanged',
    where: `basics.location.${part}`,
    value: copy[part],
  }))

const checkProfile = (master, profile, index) => {
  const isKnown = master.basics.profiles.some(
    (candidate) => isSameText(candidate.network, profile.network) && candidate.url === profile.url,
  )
  if (isKnown) return []
  return [{ rule: 'linkChanged', where: `basics.profiles[${index}]`, value: profile.url || profile.network }]
}

const checkWorkEntry = (master, job, index) => {
  const where = `work[${index}]`
  const original = master.work.find(
    (candidate) => isSameText(candidate.name, job.name) && candidate.startDate === job.startDate,
  )
  if (!original) return [{ rule: 'unknownJob', where, value: `${job.name} from ${job.startDate}` }]
  if (!isSameText(original.position, job.position)) return [{ rule: 'jobTitleChanged', where, value: job.position }]
  if (original.endDate !== job.endDate) return [{ rule: 'jobDatesChanged', where, value: job.endDate }]
  return []
}

const checkEducationEntry = (master, entry, index) => {
  const isKnown = master.education.some(
    (candidate) =>
      isSameText(candidate.institution, entry.institution) &&
      isSameText(candidate.studyType, entry.studyType) &&
      isSameText(candidate.area, entry.area) &&
      candidate.startDate === entry.startDate &&
      candidate.endDate === entry.endDate &&
      isSameText(candidate.score, entry.score),
  )
  if (isKnown) return []
  return [{ rule: 'educationChanged', where: `education[${index}]`, value: `${entry.studyType} ${entry.area}`.trim() }]
}

const checkCertificate = (master, certificate, index) => {
  const isKnown = master.certificates.some(
    (candidate) =>
      isSameText(candidate.name, certificate.name) &&
      isSameText(candidate.issuer, certificate.issuer) &&
      candidate.date === certificate.date,
  )
  return isKnown ? [] : [{ rule: 'certificateChanged', where: `certificates[${index}]`, value: certificate.name }]
}

const checkLanguage = (master, entry, index) => {
  const isKnown = master.languages.some(
    (candidate) => isSameText(candidate.language, entry.language) && isSameText(candidate.fluency, entry.fluency),
  )
  return isKnown ? [] : [{ rule: 'languageChanged', where: `languages[${index}]`, value: entry.language }]
}

const checkProject = (master, project, index) => {
  const where = `projects[${index}]`
  const original = master.projects.find((candidate) => isSameText(candidate.name, project.name))
  if (!original) return [{ rule: 'unknownProject', where, value: project.name }]
  if (!isKeptOrRemoved(original.url, project.url)) return [{ rule: 'linkChanged', where, value: project.url }]
  return []
}

const checkSkillGroup = (master, group, index) => {
  const isKnown = master.skills.some((candidate) => isSameText(candidate.name, group.name))
  return isKnown ? [] : [{ rule: 'unknownSkillGroup', where: `skills[${index}]`, value: group.name }]
}

const checkSkills = (master, tailored) => {
  const masterText = toFullText(master)
  return tailored.skills.flatMap((group, index) =>
    group.keywords
      .filter((keyword) => !hasPhrase(masterText, [keyword]))
      .map((keyword) => ({ rule: 'unknownSkill', where: `skills[${index}]`, value: keyword })),
  )
}

const checkNumbers = (master, tailored) => {
  const knownNumbers = new Set(collectNumbers(collectStrings(withoutContactDetails(master))))
  const unknownNumbers = new Set(collectNumbers(toNarrative(tailored)).filter((number) => !knownNumbers.has(number)))
  return [...unknownNumbers].map((number) => ({ rule: 'unknownNumber', where: NARRATIVE_LABEL, value: number }))
}

const checkTerms = (master, tailored) => {
  const masterText = toFullText(master)
  const unknownTerms = new Set(
    toNarrative(tailored)
      .flatMap(collectNotableTerms)
      .filter((term) => !hasPhrase(masterText, toTermVariants(term))),
  )
  return [...unknownTerms].map((term) => ({ rule: 'unknownTerm', where: NARRATIVE_LABEL, value: term }))
}

export const findFactViolations = (master, tailored) => [
  ...checkIdentity(master, tailored),
  ...checkLabel(master, tailored),
  ...checkLocation(master, tailored),
  ...tailored.basics.profiles.flatMap((profile, index) => checkProfile(master, profile, index)),
  ...tailored.work.flatMap((job, index) => checkWorkEntry(master, job, index)),
  ...tailored.education.flatMap((entry, index) => checkEducationEntry(master, entry, index)),
  ...tailored.certificates.flatMap((certificate, index) => checkCertificate(master, certificate, index)),
  ...tailored.languages.flatMap((entry, index) => checkLanguage(master, entry, index)),
  ...tailored.projects.flatMap((project, index) => checkProject(master, project, index)),
  ...tailored.skills.flatMap((group, index) => checkSkillGroup(master, group, index)),
  ...checkSkills(master, tailored),
  ...checkNumbers(master, tailored),
  ...checkTerms(master, tailored),
]
