import { useState } from 'react'
import './App.css'

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000
const initialDate = new Date()

function App() {
  const [selectedDate, setSelectedDate] = useState(initialDate)
  const isToday = selectedDate.getTime() === initialDate.getTime()

  const [entries, setEntries] = useState<Record<string, string>>({})

  const displayDate = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    dateStyle: 'long',
  }).format(selectedDate)

  const selectedDateKey = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Tokyo',
  }).format(selectedDate)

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

  const body = entries[selectedDateKey] ?? ''

  return (
    <main className="editor">
      <header className="editor__header">
        <nav className="editor__date-navigation" aria-label="日付の移動">
          <button type="button" aria-label="前日へ" onClick={showPreviousDay}>
            ←
          </button>

          <button
            type="button"
            className="editor__date-button"
            aria-label="日付を選択"
          >
            <time>{displayDate}</time>
          </button>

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
        value={body}
        onChange={(event) => {
          const nextBody = event.target.value
          setEntries((currentEntries) => {
            return {
              ...currentEntries,
              [selectedDateKey]: nextBody,
            }
          })
        }}
      />
    </main>
  )
}

export default App
