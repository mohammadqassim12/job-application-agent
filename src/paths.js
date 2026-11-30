import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const PRIVATE_DIR = process.env.JOB_AGENT_PRIVATE_DIR ?? path.join(REPO_ROOT, 'private')

export const repoPath = (...segments) => path.join(REPO_ROOT, ...segments)

export const privatePath = (...segments) => path.join(PRIVATE_DIR, ...segments)
