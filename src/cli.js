import fs from 'node:fs/promises'
import { text } from 'node:stream/consumers'
import { parseArgs } from 'node:util'
import { DateTime } from 'luxon'
import { z } from 'zod'
import { AgentError } from './errors.js'

const JSON_INDENT = 2
const EXIT_FAILURE = 1
const STDIN_MARKER = '-'

const toFailure = (error) => {
  if (error instanceof AgentError) return { ok: false, error: error.code, message: error.message, ...error.details }
  if (error instanceof z.ZodError) return { ok: false, error: 'invalid_input', message: z.prettifyError(error) }
  if (error instanceof SyntaxError) return { ok: false, error: 'invalid_json', message: error.message }
  return { ok: false, error: 'unexpected', message: error.message }
}

const print = (value) => process.stdout.write(`${JSON.stringify(value, null, JSON_INDENT)}\n`)

export const nowUtc = () => DateTime.utc().toISO()

const readFileText = async (file) => {
  try {
    return await fs.readFile(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') throw new AgentError('file_not_found', `${file} does not exist`)
    throw error
  }
}

export const readJsonInput = async (file) => {
  if (!file) throw new AgentError('missing_input', 'Pass --file <path>, or --file - to read JSON from stdin')
  return JSON.parse(file === STDIN_MARKER ? await text(process.stdin) : await readFileText(file))
}

export const requireArgument = (value, name) => {
  if (!value) throw new AgentError('missing_argument', `Missing ${name}`)
  return value
}

export const runAndReport = async (action) => {
  try {
    print({ ok: true, ...(await action()) })
  } catch (error) {
    print(toFailure(error))
    process.exitCode = EXIT_FAILURE
  }
}

export const runCli = ({ commands, options }) =>
  runAndReport(() => {
    const { values, positionals } = parseArgs({ options, allowPositionals: true })
    const [name, ...args] = positionals
    const command = commands[name]
    if (!command) throw new AgentError('unknown_command', `Use one of: ${Object.keys(commands).join(', ')}`)
    return command({ values, args })
  })
