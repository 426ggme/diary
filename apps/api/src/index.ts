import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { DatabaseSync } from 'node:sqlite'

const database = new DatabaseSync(
  process.env.DIARY_DATABASE_PATH ??
    new URL('../diary.sqlite', import.meta.url),
)

database.exec(`
  CREATE TABLE IF NOT EXISTS entries (
    date TEXT PRIMARY KEY,
    body TEXT NOT NULL,
    is_public INTEGER NOT NULL DEFAULT 0
      CHECK (is_public IN (0, 1)),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`)

type EntryRow = {
  date: string
  body: string
  is_public: number
  version: number
}

type SaveEntryRequest = {
  body: string
  isPublic: boolean
  version: number
}

const findEntryByDate = database.prepare(`
  SELECT date, body, is_public, version
  FROM entries
  WHERE date = ?
`)

const findTimelineEntries = database.prepare(`
  SELECT date, body, is_public, version
  FROM entries
  WHERE body <> ''
  ORDER BY date DESC
`)

const createEntry = database.prepare(`
  INSERT INTO entries (
    date,
    body,
    is_public,
    version,
    created_at,
    updated_at
  )
  VALUES (?, ?, ?, 1, ?, ?)
  ON CONFLICT(date) DO NOTHING
  RETURNING version
`)

const updateEntry = database.prepare(`
  UPDATE entries
  SET
    body = ?,
    is_public = ?,
    version = version + 1,
    updated_at = ?
  WHERE date = ? AND version = ?
  RETURNING version
`)

const dateKeyFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo',
})

const isValidDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const parsedDate = new Date(`${value}T00:00:00Z`)

  return (
    !Number.isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === value
  )
}

const isSaveEntryRequest = (
  value: unknown,
): value is SaveEntryRequest => {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  return (
    'body' in value &&
    typeof value.body === 'string' &&
    'isPublic' in value &&
    typeof value.isPublic === 'boolean' &&
    'version' in value &&
    typeof value.version === 'number' &&
    Number.isInteger(value.version) &&
    value.version >= 0
  )
}

const app = new Hono()
const port = Number(process.env.PORT ?? 3000)

app.get('/', (c) => {
  return c.text('Hello Hono!')
})

app.get('/api/entries', (c) => {
  const entries = findTimelineEntries.all() as EntryRow[]

  return c.json(entries.map((entry) => {
    return {
      date: entry.date,
      body: entry.body,
      isPublic: entry.is_public === 1,
      version: entry.version,
    }
  }))
})

app.get('/api/entries/:date', (c) => {
  const date = c.req.param('date')

  if (!isValidDate(date)) {
    return c.json({ error: 'Invalid date' }, 400)
  }

  const today = dateKeyFormatter.format(new Date())

  if (date > today) {
    return c.json({ error: 'Future dates are not allowed' }, 400)
  }

  const entry = findEntryByDate.get(date) as EntryRow | undefined

  if (entry === undefined) {
    return c.json({
      date,
      body: '',
      isPublic: false,
      version: 0,
    })
  }

  return c.json({
    date: entry.date,
    body: entry.body,
    isPublic: entry.is_public === 1,
    version: entry.version,
  })
})

app.put('/api/entries/:date', async (c) => {
  const date = c.req.param('date')

  if (!isValidDate(date)) {
    return c.json({ error: 'Invalid date' }, 400)
  }

  const today = dateKeyFormatter.format(new Date())

  if (date > today) {
    return c.json({ error: 'Future dates are not allowed' }, 400)
  }

  const requestBody: unknown = await c.req.json().catch(() => null)

  if (!isSaveEntryRequest(requestBody)) {
    return c.json({ error: 'Invalid request body' }, 400)
  }

  const now = new Date().toISOString()

  if (requestBody.version === 0) {
    const savedEntry = createEntry.get(
      date,
      requestBody.body,
      requestBody.isPublic ? 1 : 0,
      now,
      now,
    ) as { version: number } | undefined

    if (savedEntry === undefined) {
      return c.json({ error: 'Version conflict' }, 409)
    }

    return c.json({
      version: savedEntry.version,
    })
  }

  const savedEntry = updateEntry.get(
    requestBody.body,
    requestBody.isPublic ? 1 : 0,
    now,
    date,
    requestBody.version,
  ) as { version: number } | undefined

  if (savedEntry === undefined) {
    return c.json({ error: 'Version conflict' }, 409)
  }

  return c.json({
    version: savedEntry.version,
  })
})

serve({
  fetch: app.fetch,
  hostname: '0.0.0.0',
  port,
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`)
})
