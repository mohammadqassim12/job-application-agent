import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { getChromePath } from 'chrome-launcher'
import Handlebars from 'handlebars'
import { DateTime } from 'luxon'
import { PDFDocument } from 'pdf-lib'
import slugify from 'slugify'
import { AgentError } from '../errors.js'
import { repoPath } from '../paths.js'

const execFileAsync = promisify(execFile)

const PRINT_TIMEOUT_MS = 60_000
const PRESENT_LABEL = 'Present'
const YEAR_ONLY_LENGTH = 4
const DOCUMENT_LOCALE = 'en-US'
const FALLBACK_FILE_OWNER = 'Candidate'

const formatDate = (value) => {
  if (!value || value.length === YEAR_ONLY_LENGTH) return value
  return DateTime.fromISO(value).setLocale(DOCUMENT_LOCALE).toFormat('LLL yyyy')
}

const formatDateRange = (startDate, endDate) => {
  if (!startDate) return formatDate(endDate)
  return `${formatDate(startDate)} – ${endDate ? formatDate(endDate) : PRESENT_LABEL}`
}

const toDisplayUrl = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

const joinFilled = (parts, separator) => parts.filter(Boolean).join(separator)

const toContacts = ({ email, phone, location, url, profiles }) =>
  [
    { text: email, href: `mailto:${email}` },
    { text: phone },
    { text: joinFilled([location.city, location.region, location.countryCode], ', ') },
    { text: toDisplayUrl(url), href: url },
    ...profiles.map((profile) => ({ text: toDisplayUrl(profile.url) || profile.network, href: profile.url })),
  ].filter((contact) => contact.text)

const toHeader = (basics, paperSize) => ({
  paperSize,
  name: basics.name,
  contacts: toContacts(basics),
})

const toResumeView = (resume, paperSize) => ({
  ...toHeader(resume.basics, paperSize),
  label: resume.basics.label,
  summary: resume.basics.summary,
  work: resume.work.map((job) => ({ ...job, dates: formatDateRange(job.startDate, job.endDate) })),
  education: resume.education.map((entry) => ({
    ...entry,
    degree: joinFilled([entry.studyType, entry.area], ', '),
    dates: formatDateRange(entry.startDate, entry.endDate),
  })),
  skills: resume.skills.map((group) => ({ name: group.name, keywords: group.keywords.join(', ') })),
  projects: resume.projects.map((project) => ({ ...project, displayUrl: toDisplayUrl(project.url) })),
  certificates: resume.certificates.map((certificate) => ({ ...certificate, date: formatDate(certificate.date) })),
  languages: resume.languages
    .map(({ language, fluency }) => (fluency ? `${language} (${fluency})` : language))
    .join(', '),
})

const toLetterView = (resume, letter, paperSize, now) => ({
  ...toHeader(resume.basics, paperSize),
  ...letter,
  date: DateTime.fromISO(now).toLocal().setLocale(DOCUMENT_LOCALE).toLocaleString(DateTime.DATE_FULL),
})

const findChrome = () => {
  try {
    return getChromePath()
  } catch {
    throw new AgentError('chrome_not_found', 'Google Chrome is necessary to make PDF files. Install it, then try again.')
  }
}

const printToPdf = async (htmlFile, pdfFile) => {
  const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), 'job-agent-chrome-'))
  try {
    await execFileAsync(
      findChrome(),
      [
        '--headless=new',
        '--disable-gpu',
        '--no-pdf-header-footer',
        `--user-data-dir=${profileDir}`,
        `--print-to-pdf=${pdfFile}`,
        pathToFileURL(htmlFile).href,
      ],
      { timeout: PRINT_TIMEOUT_MS },
    )
  } finally {
    await fs.rm(profileDir, { recursive: true, force: true })
  }
}

const toFileOwner = (name) => slugify(name, { strict: true }) || FALLBACK_FILE_OWNER

const countPages = async (pdfFile) => (await PDFDocument.load(await fs.readFile(pdfFile))).getPageCount()

const renderDocument = async ({ templateName, view, outDir, baseName, ownerName }) => {
  const template = Handlebars.compile(await fs.readFile(repoPath('templates', `${templateName}.hbs`), 'utf8'))
  const htmlFile = path.join(outDir, `${templateName}.html`)
  const pdfFile = path.join(outDir, `${toFileOwner(ownerName)}-${baseName}.pdf`)

  await fs.mkdir(outDir, { recursive: true })
  await fs.writeFile(htmlFile, template(view))
  await printToPdf(htmlFile, pdfFile)

  return { htmlFile, pdfFile, pageCount: await countPages(pdfFile) }
}

export const renderResume = ({ resume, outDir, paperSize }) =>
  renderDocument({
    templateName: 'resume',
    view: toResumeView(resume, paperSize),
    outDir,
    baseName: 'Resume',
    ownerName: resume.basics.name,
  })

export const renderLetter = ({ resume, letter, outDir, paperSize, now }) =>
  renderDocument({
    templateName: 'cover-letter',
    view: toLetterView(resume, letter, paperSize, now),
    outDir,
    baseName: 'Cover-Letter',
    ownerName: resume.basics.name,
  })
