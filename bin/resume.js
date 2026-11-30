#!/usr/bin/env node
import path from 'node:path'
import { AgentError } from '../src/errors.js'
import { nowUtc, readJsonInput, requireArgument, runCli } from '../src/cli.js'
import { privatePath } from '../src/paths.js'
import { loadPreferences } from '../src/preferences.js'
import { findFactViolations } from '../src/resume/factGuard.js'
import { renderLetter, renderResume } from '../src/resume/render.js'
import { letterSchema, resumeSchema } from '../src/resume/schema.js'

const MASTER_RESUME_FILE = privatePath('resume.json')

const OPTIONS = {
  file: { type: 'string' },
  master: { type: 'string', default: MASTER_RESUME_FILE },
  resume: { type: 'string', default: MASTER_RESUME_FILE },
  'out-dir': { type: 'string' },
}

const readResume = async (file) => resumeSchema.parse(await readJsonInput(file))

const readResumeSettings = async () => (await loadPreferences(privatePath('preferences.yaml'))).resume

const validate = async ({ values }) => {
  const resume = await readResume(values.file ?? MASTER_RESUME_FILE)
  return {
    name: resume.basics.name,
    jobs: resume.work.length,
    education: resume.education.length,
    skillGroups: resume.skills.length,
    projects: resume.projects.length,
    certificates: resume.certificates.length,
  }
}

const check = async ({ values }) => {
  const tailoredFile = requireArgument(values.file, '--file <tailored resume.json>')
  const violations = findFactViolations(await readResume(values.master), await readResume(tailoredFile))
  if (violations.length > 0) {
    throw new AgentError('fact_violations', 'The tailored resume states facts that are not in the master resume', {
      violations,
    })
  }
  return { violations }
}

const render = async ({ values }) => {
  const file = requireArgument(values.file, '--file <resume.json>')
  const { paperSize, maxPages } = await readResumeSettings()
  const result = await renderResume({
    resume: await readResume(file),
    outDir: values['out-dir'] ?? path.dirname(file),
    paperSize,
  })
  return { ...result, maxPages, isOverPageLimit: result.pageCount > maxPages }
}

const letter = async ({ values }) => {
  const file = requireArgument(values.file, '--file <letter.json>')
  const { paperSize } = await readResumeSettings()
  return renderLetter({
    resume: await readResume(values.resume),
    letter: letterSchema.parse(await readJsonInput(file)),
    outDir: values['out-dir'] ?? path.dirname(file),
    paperSize,
    now: nowUtc(),
  })
}

await runCli({ options: OPTIONS, commands: { validate, check, render, letter } })
