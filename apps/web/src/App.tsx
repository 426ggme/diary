import './App.css'

const initialDate = new Date()

function App() {
  const displayDate = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    dateStyle: 'long',
  }).format(initialDate)

  return (
    <main className="editor">
      <header className="editor__header">
        <nav className="editor__date-navigation" aria-label="日付の移動">
          <button type="button" aria-label="前日へ">
            ←
          </button>

          <button
            type="button"
            className="editor__date-button"
            aria-label="日付を選択"
          >
            <time>{displayDate}</time>
          </button>

          <button type="button" aria-label="翌日へ">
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
      />
    </main>
  )
}

export default App
