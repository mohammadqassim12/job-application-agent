import fs from 'node:fs/promises'
import path from 'node:path'
import lockfile from 'proper-lockfile'
import writeFileAtomic from 'write-file-atomic'
import { EMPTY_STATE } from './operations.js'
import { trackerStateSchema } from './schema.js'

const LOCK_OPTIONS = { realpath: false, retries: { retries: 20, minTimeout: 50, maxTimeout: 500 } }
const JSON_INDENT = 2

const readFileIfPresent = async (file) => {
  try {
    return await fs.readFile(file, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

export const readState = async (file) => {
  const raw = await readFileIfPresent(file)
  if (raw === null) return EMPTY_STATE
  return trackerStateSchema.parse(JSON.parse(raw))
}

export const updateState = async (file, change) => {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const release = await lockfile.lock(file, LOCK_OPTIONS)
  try {
    const result = change(await readState(file))
    await writeFileAtomic(file, `${JSON.stringify(result.state, null, JSON_INDENT)}\n`)
    return result
  } finally {
    await release()
  }
}
