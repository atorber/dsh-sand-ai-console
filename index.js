/**
 * Sand AI Console — Host half.
 *
 * Relays same-origin browser calls under `/sandai/` to `https://api.sandai.cn`,
 * keeping the organization API key on this host (credential ref SAND_AI_API_KEY),
 * and keeps a local history of the generations and batches created from the
 * console so they can be reopened after a reload (the Sand API has no list
 * endpoint for generations or batches).
 */
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const inject = ['webServer', 'credentials']

export const SAND_API_ORIGIN = 'https://api.sandai.cn'
export const API_KEY_REF = 'SAND_AI_API_KEY'
export const ROUTE_PREFIX = '/sandai'
export const SKILL_NAME = 'magi2-prompt-guide-skill'
export const SKILL_SOURCE = 'https://github.com/SandAI-org/magi-skills'
const SKILL_FILES = ['SKILL.md', 'agents/openai.yaml', 'references/advanced-structure.md', 'references/creative-modes.md', 'references/examples.en.md', 'references/examples.zh-CN.md', 'references/troubleshooting.md']

const TERMINAL = new Set(['succeeded', 'failed', 'canceled'])

class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function sendEmpty(res, status) {
  res.statusCode = status
  res.setHeader('cache-control', 'no-store')
  res.end()
}

async function readJson(req, limitBytes = 16 * 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limitBytes) throw new HttpError(413, 'payload_too_large', 'Request body is too large.')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new HttpError(400, 'invalid_json', 'Request body is not valid JSON.')
  }
}

function dataDir() {
  const profileDir = process.env.DSH_PROFILE_DIR
    ?? path.join(os.homedir(), '.dsh', 'profiles', process.env.DSH_PROFILE ?? 'web')
  return path.join(profileDir, 'data', 'sand-ai-console')
}

function historyFile() {
  return path.join(dataDir(), 'history.json')
}

function bundledSkillDir() {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), 'skills', SKILL_NAME)
}

export function installedSkillDir() {
  return path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'skills', SKILL_NAME)
}

/**
 * Keeps the bundled copy of Sand AI's official MAGI-2 prompt skill in the user's DSH skill root so
 * sessions can load it. Files are compared byte-for-byte; `updated` is true when anything was written.
 */
let skillSync = null

/** Serializes concurrent syncs so a page load and the status route never interleave writes. */
export function ensureSkill() {
  if (!skillSync) skillSync = syncSkill().finally(() => { skillSync = null })
  return skillSync
}

async function syncSkill() {
  const source = bundledSkillDir()
  const target = installedSkillDir()
  const state = { name: SKILL_NAME, installed: false, updated: false, path: target, source: SKILL_SOURCE }
  const wanted = new Map()
  for (const file of SKILL_FILES) {
    try { wanted.set(file, await fs.readFile(path.join(source, file))) } catch { return { ...state, error: `bundled skill file missing: ${file}` } }
  }
  let stale = false
  for (const [file, content] of wanted) {
    const current = await fs.readFile(path.join(target, file)).catch(() => null)
    if (!current?.equals(content)) { stale = true; break }
  }
  if (stale) {
    for (const [file, content] of wanted) {
      const to = path.join(target, file)
      await fs.mkdir(path.dirname(to), { recursive: true })
      await fs.writeFile(to, content)
    }
  }
  return { ...state, installed: true, updated: stale }
}

/** Local record of everything created from the console. */
class History {
  constructor() {
    this.file = historyFile()
    this.state = { generations: [], batches: [] }
    this.loaded = null
    this.writing = Promise.resolve()
  }

  async load() {
    if (this.loaded === null) {
      this.loaded = (async () => {
        try {
          const parsed = JSON.parse(await fs.readFile(this.file, 'utf8'))
          this.state = {
            generations: Array.isArray(parsed.generations) ? parsed.generations : [],
            batches: Array.isArray(parsed.batches) ? parsed.batches : [],
          }
        } catch (error) {
          if (error?.code !== 'ENOENT') console.warn('[sand-ai-console] history unreadable, starting empty:', error?.message)
        }
      })()
    }
    await this.loaded
    return this.state
  }

  async save() {
    const snapshot = JSON.stringify(this.state, null, 2)
    this.writing = this.writing.then(async () => {
      await fs.mkdir(path.dirname(this.file), { recursive: true })
      const temp = `${this.file}.${process.pid}.tmp`
      await fs.writeFile(temp, snapshot, 'utf8')
      await fs.rename(temp, this.file)
    })
    await this.writing
  }

  upsertGeneration(record) {
    const list = this.state.generations
    const index = list.findIndex(item => item.id === record.id)
    if (index === -1) list.unshift(record)
    else list[index] = { ...list[index], ...record }
  }

  removeGeneration(id) {
    this.state.generations = this.state.generations.filter(item => item.id !== id)
    for (const batch of this.state.batches) batch.rowIds = batch.rowIds?.filter(rowId => rowId !== id) ?? []
  }

  upsertBatch(record) {
    const list = this.state.batches
    const index = list.findIndex(item => item.id === record.id)
    if (index === -1) list.unshift(record)
    else list[index] = { ...list[index], ...record }
  }

  removeBatch(id) {
    this.state.batches = this.state.batches.filter(item => item.id !== id)
    this.state.generations = this.state.generations.filter(item => item.batchId !== id)
  }
}

/**
 * Turn the upstream response into a JSON envelope for the browser.
 * @returns object with status, parsed data (or raw text) and the Location header.
 */
async function relayJson(response) {
  const text = await response.text()
  let data = text
  if (text.trim() !== '') {
    try {
      // Asset ids are JSON int64 numbers: keep every digit by quoting them before
      // the browser's JSON.parse can round them.
      data = JSON.parse(text.replace(/"id":\s*(\d{15,})/g, '"id":"$1"'))
    } catch {
      data = text
    }
  }
  return { status: response.status, data, location: response.headers.get('location') }
}

export function apply(ctx) {
  // Best effort: expose the official prompt guide skill to sessions (the status route retries this).
  if (process.env.DSH_NO_SKILL_SYNC !== '1') void ensureSkill().catch(() => {})
  const history = new History()

  async function apiKey() {
    const record = await ctx.credentials.resolve(API_KEY_REF)
    const value = record?.value
    if (value === undefined || value === '') {
      throw new HttpError(401, 'sand_api_key_missing', 'Sand AI API key is not configured.')
    }
    return value
  }

  async function callSand(method, upstreamPath, { body, headers = {}, timeoutMs = 60_000, raw } = {}) {
    const key = await apiKey()
    const init = {
      method,
      headers: { authorization: `Bearer ${key}`, ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    }
    if (raw !== undefined) {
      init.body = raw
      init.duplex = 'half'
    } else if (body !== undefined) {
      init.headers['content-type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    let response
    try {
      response = await fetch(`${SAND_API_ORIGIN}${upstreamPath}`, init)
    } catch (error) {
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError'
      throw new HttpError(502, timedOut ? 'sand_timeout' : 'sand_unreachable',
        timedOut ? 'Sand AI did not answer in time.' : `Cannot reach Sand AI: ${error?.message ?? error}`)
    }
    return response
  }

  const jsonRelay = async (res, method, upstreamPath, options) => {
    const relay = await relayJson(await callSand(method, upstreamPath, options))
    if (relay.location) res.setHeader('x-sand-location', relay.location)
    sendJson(res, relay.status, relay.data)
  }

  /** Create a generation and remember it. */
  async function createGeneration(body) {
    const response = await callSand('POST', '/v2/generations', { body })
    const relay = await relayJson(response)
    if (relay.status < 300 && relay.data && relay.data.id !== undefined) {
      history.upsertGeneration({
        id: String(relay.data.id),
        createdAt: new Date().toISOString(),
        status: 'queued',
        request: body,
        source: 'console',
      })
      await history.save()
    }
    return relay
  }

  /** Merge status snapshots coming from the browser into the local history. */
  async function syncGenerations(items) {
    let changed = false
    for (const item of items) {
      if (item?.id === undefined) continue
      const existing = history.state.generations.find(record => record.id === String(item.id))
      if (!existing) continue
      const record = { id: String(item.id) }
      if (typeof item.status === 'string') record.status = item.status
      if (item.error !== undefined) record.error = item.error
      if (item.output !== undefined) record.output = item.output
      if (item.createdAt !== undefined) record.createdAt = item.createdAt
      if (item.batchId !== undefined) record.batchId = item.batchId
      if (item.customId !== undefined) record.customId = item.customId
      if (item.doneAt === undefined && TERMINAL.has(record.status)) record.doneAt = new Date().toISOString()
      history.upsertGeneration(record)
      changed = true
    }
    if (changed) await history.save()
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    auth: 'required',
    handler: async (req, res, peer) => {
      try {
        if (peer?.principal.kind !== 'owner') {
          sendJson(res, 403, { code: 'forbidden', message: 'owner access required' })
          return
        }
        await route(req, res)
      } catch (error) {
        if (error instanceof HttpError) {
          sendJson(res, error.status, { code: error.code, message: error.message, details: error.details ?? null })
          return
        }
        console.warn('[sand-ai-console] request failed:', error)
        sendJson(res, 500, { code: 'internal_error', message: String(error?.message ?? error) })
      }
    },
  }), 'sand-ai-console: /sandai routes')

  async function route(req, res) {
    const url = new URL(String(req.url ?? '/'), 'http://localhost')
    const rest = url.pathname.slice(ROUTE_PREFIX.length).replace(/^\/+/, '')
    const segments = rest.split('/').filter(Boolean).map(decodeURIComponent)
    const method = req.method ?? 'GET'
    await history.load()

    // ---- local state -------------------------------------------------------
    if (rest === 'status') {
      if (method !== 'GET') return sendEmpty(res, 405)
      const info = await ctx.credentials.describe(API_KEY_REF)
      return sendJson(res, 200, { configured: info.configured, source: info.source ?? null, masked: info.masked ?? null })
    }
    if (rest === 'history') {
      if (method === 'GET') return sendJson(res, 200, history.state)
      if (method === 'DELETE') {
        const type = url.searchParams.get('type')
        const id = url.searchParams.get('id')
        if (type === 'generation' && id) history.removeGeneration(id)
        else if (type === 'batch' && id) history.removeBatch(id)
        else if (type === 'ended') {
          history.state.generations = history.state.generations.filter(item => !TERMINAL.has(item.status))
          history.state.batches = history.state.batches.filter(item => item.status !== 'finished')
        } else {
          history.state = { generations: [], batches: [] }
        }
        await history.save()
        return sendJson(res, 200, history.state)
      }
      return sendEmpty(res, 405)
    }
    if (rest === 'history/sync') {
      if (method !== 'POST') return sendEmpty(res, 405)
      const body = await readJson(req)
      await syncGenerations(Array.isArray(body.generations) ? body.generations : [])
      return sendJson(res, 200, history.state)
    }

    if (rest === 'skill' && method === 'GET') {
      return sendJson(res, 200, await ensureSkill())
    }

    // ---- Sand AI relay -----------------------------------------------------
    if (rest === 'generations' && method === 'POST') {
      const body = await readJson(req)
      const relay = await createGeneration(body)
      if (relay.location) res.setHeader('x-sand-location', relay.location)
      return sendJson(res, relay.status, relay.data)
    }
    if (segments[0] === 'generations' && segments.length === 2 && method === 'GET') {
      return jsonRelay(res, 'GET', `/v2/generations/${encodeURIComponent(segments[1])}`)
    }
    if (rest === 'assets' && method === 'POST') {
      // Multipart passthrough: the browser stream carries the boundary.
      const contentType = req.headers['content-type']
      if (typeof contentType !== 'string' || !contentType.startsWith('multipart/form-data')) {
        throw new HttpError(400, 'invalid_request', 'Expected multipart/form-data.')
      }
      return jsonRelay(res, 'POST', '/v1/assets', {
        headers: { 'content-type': contentType },
        raw: req,
        timeoutMs: 180_000,
      })
    }
    if (segments[0] === 'assets' && segments.length === 2) {
      if (method === 'GET' || method === 'DELETE') {
        return jsonRelay(res, method, `/v1/assets/${encodeURIComponent(segments[1])}`)
      }
      return sendEmpty(res, 405)
    }
    if (rest === 'batches' && method === 'POST') {
      if (typeof req.headers['content-type'] !== 'string' || !req.headers['content-type'].startsWith('multipart/form-data')) {
        throw new HttpError(400, 'invalid_request', 'Expected multipart/form-data.')
      }
      const idempotencyKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : undefined
      const response = await callSand('POST', '/v2/batches', {
        headers: { 'content-type': req.headers['content-type'], ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}) },
        raw: req,
        timeoutMs: 120_000,
      })
      const relay = await relayJson(response)
      if (relay.status < 300 && relay.data && relay.data.id !== undefined) {
        history.upsertBatch({
          id: String(relay.data.id),
          createdAt: relay.data.createdAt ?? new Date().toISOString(),
          completionWindow: relay.data.completionWindow ?? null,
          expiresAt: relay.data.expiresAt ?? null,
          lineCount: relay.data.totalCount ?? null,
          status: relay.data.status ?? 'running',
          rowIds: [],
          source: 'console',
        })
        await history.save()
      }
      if (relay.location) res.setHeader('x-sand-location', relay.location)
      return sendJson(res, relay.status, relay.data)
    }
    if (segments[0] === 'batches' && segments.length === 2 && segments[1] !== 'result' && method === 'GET') {
      return jsonRelay(res, 'GET', `/v2/batches/${encodeURIComponent(segments[1])}`)
    }
    if (segments[0] === 'batches' && segments.length === 3 && segments[2] === 'result' && method === 'GET') {
      const response = await callSand('GET', `/v2/batches/${encodeURIComponent(segments[1])}/result`, { timeoutMs: 120_000 })
      if (!response.ok) {
        const relay = await relayJson(response)
        return sendJson(res, relay.status, relay.data)
      }
      res.statusCode = 200
      res.setHeader('content-type', 'application/x-ndjson; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      const reader = response.body.getReader()
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          res.write(Buffer.from(value))
        }
      } finally {
        reader.releaseLock()
      }
      return res.end()
    }

    // Batch metadata written back by the browser after a status poll.
    if (segments[0] === 'batches' && segments.length === 2 && segments[1] !== 'result' && method === 'PATCH') {
      const body = await readJson(req)
      const existing = history.state.batches.find(item => item.id === segments[1])
      if (!existing) throw new HttpError(404, 'batch_not_found', 'Batch is not in the local history.')
      const record = { id: segments[1] }
      for (const field of ['status', 'progress', 'finishReason', 'finishedAt', 'expiresAt', 'pause', 'completionWindow', 'lineCount', 'request']) {
        if (body[field] !== undefined) record[field] = body[field]
      }
      if (typeof body.rowIds === 'string') {
        try { record.rowIds = JSON.parse(body.rowIds) } catch { record.rowIds = existing.rowIds }
      }
      history.upsertBatch(record)
      await history.save()
      return sendJson(res, 200, existing)
    }

    sendJson(res, 404, { code: 'not_found', message: `No Sand AI console route for ${method} ${url.pathname}` })
  }
}
