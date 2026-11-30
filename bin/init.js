#!/usr/bin/env node
import fs from 'node:fs/promises'
import path from 'node:path'
import { runAndReport } from '../src/cli.js'
import { PRIVATE_DIR, privatePath, repoPath } from '../src/paths.js'

const EXAMPLES_DIR = repoPath('examples')
const WORK_FOLDERS = ['applications', path.join('cache', 'postings'), 'resumes']

const copyIfMissing = async (fileName) => {
  try {
    await fs.copyFile(path.join(EXAMPLES_DIR, fileName), privatePath(fileName), fs.constants.COPYFILE_EXCL)
    return { fileName, isCreated: true }
  } catch (error) {
    if (error.code === 'EEXIST') return { fileName, isCreated: false }
    throw error
  }
}

const initPrivateFiles = async () => {
  await Promise.all(WORK_FOLDERS.map((folder) => fs.mkdir(privatePath(folder), { recursive: true })))
  const results = await Promise.all((await fs.readdir(EXAMPLES_DIR)).map(copyIfMissing))
  return {
    privateDir: PRIVATE_DIR,
    created: results.filter((result) => result.isCreated).map((result) => result.fileName),
    kept: results.filter((result) => !result.isCreated).map((result) => result.fileName),
  }
}

await runAndReport(initPrivateFiles)
