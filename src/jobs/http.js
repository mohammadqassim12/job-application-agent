import { AgentError } from '../errors.js'

const REQUEST_TIMEOUT_MS = 30_000

export const HTTP_NOT_FOUND = 404

export const fetchJson = async (url) => {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new AgentError('http_error', `${response.status} ${response.statusText} from ${url}`, {
      httpStatus: response.status,
      url,
    })
  }
  return response.json()
}
