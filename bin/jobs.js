#!/usr/bin/env node
import { z } from 'zod'
import { nowUtc, readJsonInput, requireArgument, runCli } from '../src/cli.js'
import { discoverBoardPostings, probeCompany, screenPostings } from '../src/jobs/discover.js'
import { externalPostingSchema } from '../src/jobs/posting.js'
import { privatePath } from '../src/paths.js'
import { loadPreferences } from '../src/preferences.js'
import { readState } from '../src/tracker/store.js'

const readPreferences = () => loadPreferences(privatePath('preferences.yaml'))

const readTrackerState = () => readState(privatePath('tracker.json'))

const preferences = async () => ({ preferences: await readPreferences() })

const boards = async () =>
  discoverBoardPostings({
    preferences: await readPreferences(),
    trackerState: await readTrackerState(),
    now: nowUtc(),
    cacheDir: privatePath('cache', 'postings'),
  })

const screen = async ({ values }) => {
  const postings = z.array(externalPostingSchema).parse([await readJsonInput(values.file)].flat())
  return screenPostings(postings, {
    preferences: await readPreferences(),
    trackerState: await readTrackerState(),
    now: nowUtc(),
  })
}

const probe = async ({ args }) => probeCompany(requireArgument(args.join(' '), 'company name'))

await runCli({ options: { file: { type: 'string' } }, commands: { preferences, boards, screen, probe } })
