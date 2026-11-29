import { useEffect, useState } from 'react'
import './App.css'

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

const dateKeyFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo',
})

const initialDate = new Date()
const initialDateKey = dateKeyFormatter.format(initialDate)

type DiaryEntry = {
  body: string
  isPublic: boolean
  version: number
}

type DiaryEntryResponse = DiaryEntry & {
  date: string
}

function isDiaryEntryResponse(
  value: unknown,
): value is DiaryEntryResponse {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  return (
    'date' in value &&
    typeof value.date === 'string' &&
    'body' in value &&
    typeof value.body === 'string' &&
    'isPublic' in value &&
    typeof value.isPublic === 'boolean' &&
    'version' in value &&
    typeof value.version === 'number'
  )
}

function App() {
  const [selectedDate, setSelectedDate] = useState(initialDate)
  const [entries, setEntries] = useState<Record<string, DiaryEntry>>({})

  const selectedDateKey = dateKeyFormatter.format(selectedDate)
  const isToday = selectedDateKey === initialDateKey

  function showPreviousDay() {
    setSelectedDate((currentDate) => {
      return new Date(currentDate.getTime() - DAY_IN_MILLISECONDS)
    })
  }

  function showNextDay() {
    setSelectedDate((currentDate) => {
      return new Date(currentDate.getTime() + DAY_IN_MILLISECONDS)
    })
  }

  useEffect(() => {
    if (entries[selectedDateKey] !== undefined) {
      return
    }

    let ignore = false

    async function loadEntry() {
      const response = await fetch(`/api/entries/${selectedDateKey}`)

      if (!response.ok) {
        throw new Error(`Failed to load entry ${response.status}`)
      }

      const responseBody: unknown = await response.json()

      if (
        !isDiaryEntryResponse(responseBody) ||
        responseBody.date !== selectedDateKey
      ) {
        throw new Error('Invalid entry response')
      }

      if (ignore) {
        return
      }

      setEntries((currentEntries) => {
        return {
          ...currentEntries,
          [selectedDateKey]: {
            body: responseBody.body,
            isPublic: responseBody.isPublic,
            version: responseBody.version,
          },
        }
      })
    }

    loadEntry().catch((error: unknown) => {
      if (!ignore) {
        console.error(error)
      }
    })

    return () => {
      ignore = true
    }
  }, [entries, selectedDateKey])

  const entry = entries[selectedDateKey]
  const body = entry?.body ?? ''

  return (
    <main className="editor">
      <header className="editor__header">
        <nav className="editor__date-navigation" aria-label="日付の移動">
          <button type="button" aria-label="前日へ" onClick={showPreviousDay}>
            ←
          </button>

          <input
            type="date"
            className="editor__date-button"
            aria-label="日付を選択"
            value={selectedDateKey}
            max={initialDateKey}
            onClick={(event) => {
              event.currentTarget.showPicker()
            }}
            onChange={(event) => {
              const nextDateKey = event.target.value

              if (nextDateKey === '') {
                return
              }

              setSelectedDate(new Date(`${nextDateKey}T00:00:00+09:00`))
            }}
          />

          <button type="button" aria-label="翌日へ" onClick={showNextDay} disabled={isToday}>
            →
          </button>
        </nav>

        <button type="button" className="editor__timeline-button">
          Timeline
        </button>
      </header>

      <textarea
        className="editor__body"
        aria-label="日記本文"
        placeholder="今日のことを書く"
        disabled={entry === undefined}
        value={body}
        onChange={(event) => {
          const nextBody = event.target.value
          setEntries((currentEntries) => {
            const currentEntry = currentEntries[selectedDateKey] ?? {
              body: '',
              isPublic: false,
              version: 0,
            }

            return {
              ...currentEntries,
              [selectedDateKey]: {
                ...currentEntry,
                body: nextBody,
              },
            }
          })
        }}
      />
    </main>
  )
}

export default App
