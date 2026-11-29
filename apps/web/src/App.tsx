import { useEffect, useState } from 'react'
import './App.css'

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

const dateKeyFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Tokyo',
})

const initialDate = new Date()
const initialDateKey = dateKeyFormatter.format(initialDate)
const TEMPORARY_ENTRY_KEY_PREFIX = 'diary:entry:'

type DiaryEntry = {
  // textareaに表示する本文
  body: string
  // ホームページへ公開するか
  isPublic: boolean
  // 最後に取得または保存した版。PUT時の競合検出に使う
  version: number
  // 入力後、まだPUTに成功していない変更があるか
  isDirty: boolean
  // この日記のPUTが進行中か
  isSaving: boolean
  // 直前のPUTが失敗したか。trueの間は自動再試行しない
  hasSaveError: boolean
}

// GET /api/entries/:date が返すJSON
type DiaryEntryResponse = {
  date: string
  body: string
  isPublic: boolean
  version: number
}

type SaveEntryResponse = {
  version: number
}

type TemporaryDiaryEntry = Pick<
  DiaryEntry,
  'body' | 'isPublic' | 'version'
>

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

function isSaveEntryResponse(
  value: unknown,
): value is SaveEntryResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value &&
    typeof value.version === 'number' &&
    Number.isInteger(value.version) &&
    value.version >= 1
  )
}

function isTemporaryDiaryEntry(
  value: unknown,
): value is TemporaryDiaryEntry {
  return (
    typeof value === 'object' &&
    value !== null &&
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

function getTemporaryEntryKey(dateKey: string) {
  return `${TEMPORARY_ENTRY_KEY_PREFIX}${dateKey}`
}

function loadTemporaryEntry(dateKey: string) {
  try {
    const storedValue = localStorage.getItem(getTemporaryEntryKey(dateKey))

    if (storedValue === null) {
      return undefined
    }

    const temporaryEntry: unknown = JSON.parse(storedValue)
    return isTemporaryDiaryEntry(temporaryEntry) ? temporaryEntry : undefined
  } catch (error: unknown) {
    console.error('Failed to load temporary entry', error)
    return undefined
  }
}

function saveTemporaryEntry(
  dateKey: string,
  entry: TemporaryDiaryEntry,
) {
  try {
    localStorage.setItem(
      getTemporaryEntryKey(dateKey),
      JSON.stringify(entry),
    )
  } catch (error: unknown) {
    console.error('Failed to save temporary entry', error)
  }
}

function removeTemporaryEntry(dateKey: string) {
  try {
    localStorage.removeItem(getTemporaryEntryKey(dateKey))
  } catch (error: unknown) {
    console.error('Failed to remove temporary entry', error)
  }
}

function reconcileTemporaryEntryAfterSave(
  dateKey: string,
  savedEntry: TemporaryDiaryEntry,
  savedVersion: number,
) {
  const temporaryEntry = loadTemporaryEntry(dateKey)

  if (temporaryEntry === undefined) {
    return
  }

  const hasNewerChanges =
    temporaryEntry.body !== savedEntry.body ||
    temporaryEntry.isPublic !== savedEntry.isPublic

  if (hasNewerChanges) {
    saveTemporaryEntry(dateKey, {
      ...temporaryEntry,
      version: savedVersion,
    })
    return
  }

  removeTemporaryEntry(dateKey)
}

function confirmUseLocalEntry(localBody: string, serverBody: string) {
  return window.confirm(
    '同じ日記が別の画面で更新されました。\n\n' +
    `【この端末】\n${localBody || '（空）'}\n\n` +
    `【サーバー】\n${serverBody || '（空）'}\n\n` +
    'OK: この端末の内容を保存\nキャンセル: サーバーの内容を使用',
  )
}

function App() {
  const [screen, setScreen] = useState<'editor' | 'timeline'>('editor')
  const [isTimelineSearchOpen, setIsTimelineSearchOpen] = useState(false)
  const [timelineSearchText, setTimelineSearchText] = useState('')
  // undefinedは未取得、空配列は取得済みで日記が0件という意味
  const [timelineEntries, setTimelineEntries] = useState<
    DiaryEntryResponse[] | undefined
  >(undefined)

  // setSelectedDateを呼ぶとAppが再実行され、選択日が変わる
  const [selectedDate, setSelectedDate] = useState(initialDate)
  // setEntriesを呼ぶとAppが再実行され、本文や保存状態が画面へ反映される
  const [entries, setEntries] = useState<Record<string, DiaryEntry>>({})

  const selectedDateKey = dateKeyFormatter.format(selectedDate)
  const isToday = selectedDateKey === initialDateKey
  const normalizedTimelineSearchText = timelineSearchText
    .trim()
    .toLocaleLowerCase()
  const filteredTimelineEntries = timelineEntries?.filter((timelineEntry) => (
    timelineEntry.body
      .toLocaleLowerCase()
      .includes(normalizedTimelineSearchText)
  ))

  // Timelineを初めて表示したときだけ、日記一覧をAPIから取得する
  useEffect(() => {
    if (screen !== 'timeline' || timelineEntries !== undefined) {
      return
    }

    async function loadTimelineEntries() {
      const response = await fetch('/api/entries')

      if (!response.ok) {
        throw new Error(`Failed to load timeline: ${response.status}`)
      }
      const responseBody: unknown = await response.json()

      if (
        !Array.isArray(responseBody) ||
        !responseBody.every(isDiaryEntryResponse)
      ) {
        throw new Error('Invalid timeline response')
      }

      setTimelineEntries(responseBody)
    }

    // async関数内の失敗を未処理にせず、開発者ツールへ表示する
    loadTimelineEntries().catch((error: unknown) => {
      console.error(error)
    })
  }, [screen, timelineEntries])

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

  // 初回描画または日付変更後、選択日のデータがなければGETする
  useEffect(() => {
    if (entries[selectedDateKey] !== undefined) {
      return
    }

    // GET中に日付が変わった場合、古いeffectの結果をstateへ入れない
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

      const temporaryEntry = loadTemporaryEntry(selectedDateKey)
      const hasTemporaryChanges = temporaryEntry !== undefined && (
        temporaryEntry.body !== responseBody.body ||
        temporaryEntry.isPublic !== responseBody.isPublic
      )
      const hasVersionConflict =
        hasTemporaryChanges &&
        temporaryEntry.version !== responseBody.version
      const useTemporaryEntry = hasVersionConflict
        ? confirmUseLocalEntry(temporaryEntry.body, responseBody.body)
        : hasTemporaryChanges

      if (hasVersionConflict && useTemporaryEntry) {
        saveTemporaryEntry(selectedDateKey, {
          ...temporaryEntry,
          version: responseBody.version,
        })
      } else if (temporaryEntry !== undefined && !useTemporaryEntry) {
        removeTemporaryEntry(selectedDateKey)
      }

      // GET結果をstateへ入れるとAppが再実行され、textareaが有効になる
      setEntries((currentEntries) => {
        return {
          ...currentEntries,
          [selectedDateKey]: {
            body: useTemporaryEntry && temporaryEntry !== undefined
              ? temporaryEntry.body
              : responseBody.body,
            isPublic: useTemporaryEntry && temporaryEntry !== undefined
              ? temporaryEntry.isPublic
              : responseBody.isPublic,
            version: responseBody.version,
            isDirty: useTemporaryEntry,
            isSaving: false,
            hasSaveError: false,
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
  const saveStatus = entry?.hasSaveError
    ? { icon: '!', label: '保存失敗', className: 'is-error' }
    : entry?.isSaving || entry?.isDirty
      ? { icon: '…', label: '保存中', className: 'is-saving' }
      : { icon: '✓', label: '保存済み', className: 'is-saved' }

  // entriesが変わるたび、未保存かつ停止中の日記すべてにPUTを予約する
  useEffect(() => {
    const timeoutIds = Object.entries(entries)
      .filter(([, entry]) => (
        entry.isDirty && !entry.isSaving && !entry.hasSaveError
      ))
      .map(([dateKey, entryToSave]) => window.setTimeout(() => {
        // 再描画後のeffectが同じ日記へ並行してPUTしないよう保存中にする
        setEntries((currentEntries) => {
          const currentEntry = currentEntries[dateKey]

          if (currentEntry === undefined) {
            return currentEntries
          }

          return {
            ...currentEntries,
            [dateKey]: {
              ...currentEntry,
              isSaving: true,
            },
          }
        })

        async function saveEntry() {
          const response = await fetch(
            `/api/entries/${dateKey}`,
            {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                body: entryToSave.body,
                isPublic: entryToSave.isPublic,
                version: entryToSave.version,
              }),
            },
          )

          const responseBody: unknown = await response.json().catch(() => null)

          if (response.status === 409) {
            const latestResponse = await fetch(`/api/entries/${dateKey}`)

            if (!latestResponse.ok) {
              throw new Error(
                `Failed to load conflicting entry: ${latestResponse.status}`,
              )
            }

            const latestEntry: unknown = await latestResponse.json()

            if (
              !isDiaryEntryResponse(latestEntry) ||
              latestEntry.date !== dateKey
            ) {
              throw new Error('Invalid conflicting entry response')
            }

            const localEntry = loadTemporaryEntry(dateKey) ?? entryToSave
            const useLocalEntry = confirmUseLocalEntry(
              localEntry.body,
              latestEntry.body,
            )

            if (useLocalEntry) {
              const rebasedLocalEntry = {
                ...localEntry,
                version: latestEntry.version,
              }
              saveTemporaryEntry(dateKey, rebasedLocalEntry)

              setEntries((currentEntries) => ({
                ...currentEntries,
                [dateKey]: {
                  ...rebasedLocalEntry,
                  isDirty: true,
                  isSaving: false,
                  hasSaveError: false,
                },
              }))
            } else {
              removeTemporaryEntry(dateKey)

              setEntries((currentEntries) => ({
                ...currentEntries,
                [dateKey]: {
                  body: latestEntry.body,
                  isPublic: latestEntry.isPublic,
                  version: latestEntry.version,
                  isDirty: false,
                  isSaving: false,
                  hasSaveError: false,
                },
              }))
            }

            return
          }

          if (!response.ok) {
            throw new Error(`Failed to save entry: ${response.status}`)
          }

          if (!isSaveEntryResponse(responseBody)) {
            throw new Error('Invalid save response')
          }

          reconcileTemporaryEntryAfterSave(
            dateKey,
            entryToSave,
            responseBody.version,
          )

          setEntries((currentEntries) => {
            const currentEntry = currentEntries[dateKey]

            if (currentEntry === undefined) {
              return currentEntries
            }

            // PUT中にも入力されていたら、最新本文は次のPUTで保存する
            const hasNewerChanges =
              currentEntry.body !== entryToSave.body ||
              currentEntry.isPublic !== entryToSave.isPublic

            return {
              ...currentEntries,
              [dateKey]: {
                ...currentEntry,
                version: responseBody.version,
                isDirty: hasNewerChanges,
                isSaving: false,
                hasSaveError: false,
              },
            }
          })
        }

        // 失敗時は本文を残し、自動で無限再試行しない状態にする
        saveEntry().catch((error: unknown) => {
          console.error(error)

          setEntries((currentEntries) => {
            const currentEntry = currentEntries[dateKey]

            if (currentEntry === undefined) {
              return currentEntries
            }

            return {
              ...currentEntries,
              [dateKey]: {
                ...currentEntry,
                isSaving: false,
                hasSaveError: true,
              },
            }
          })
        })
      }, 500))

    return () => {
      // 本文などentriesの変更時だけ予約を取り消す。日付移動だけでは動かない
      timeoutIds.forEach((timeoutId) => {
        window.clearTimeout(timeoutId)
      })
    }
  }, [entries])

  if (screen === 'timeline') {
    return (
      <main className="timeline">
        <header className="timeline__header">
          {isTimelineSearchOpen && (
            <input
              type="search"
              className="timeline__search"
              aria-label="日記を検索"
              placeholder="日記を検索"
              value={timelineSearchText}
              onChange={(event) => {
                setTimelineSearchText(event.target.value)
              }}
            />
          )}
          <button
            type="button"
            className="timeline__search-button"
            aria-label={isTimelineSearchOpen ? '検索を閉じる' : '日記を検索'}
            title={isTimelineSearchOpen ? '検索を閉じる' : '検索'}
            aria-expanded={isTimelineSearchOpen}
            onClick={() => {
              if (isTimelineSearchOpen) {
                setTimelineSearchText('')
              }

              setIsTimelineSearchOpen(!isTimelineSearchOpen)
            }}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              aria-hidden="true"
            >
              <circle
                cx="11"
                cy="11"
                r="6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path
                d="m16 16 4 4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="timeline__editor-button"
            aria-label="Editorへ戻る"
            title="Editor"
            onClick={() => {
              setScreen('editor')
            }}
          >
            ✎
          </button>
        </header>
        {timelineEntries === undefined ? (
          <p>読み込み中...</p>
        ) : timelineEntries.length === 0 ? (
          <p>日記がありません</p>
        ) : filteredTimelineEntries?.length === 0 ? (
          <p className="timeline__empty">一致する日記がありません</p>
        ) : (
          <section className="timeline__entries" aria-label="日記一覧">
            {filteredTimelineEntries?.map((timelineEntry) => {
              return (
                <article
                  className="timeline__entry"
                  key={timelineEntry.date}
                >
                  <button
                    type="button"
                    className="timeline__date-button"
                    onClick={() => {
                      setSelectedDate(
                        new Date(`${timelineEntry.date}T00:00:00+09:00`),
                      )
                      setScreen('editor')
                    }}
                  >
                    <time
                      className="timeline__date"
                      dateTime={timelineEntry.date}
                    >
                      {timelineEntry.date}
                    </time>
                  </button>

                  <p className="timeline__body">
                    {timelineEntry.body}
                  </p>
                </article>
              )
            })}
          </section>
        )}
      </main>
    )
  }

  return (
    <main className="editor">
      <header className="editor__header">
        <div className="editor__entry-status">
          {entry !== undefined && (
            <span
              className={`editor__save-status ${saveStatus.className}`}
              role="status"
              aria-live="polite"
              aria-label={saveStatus.label}
              title={saveStatus.label}
            >
              {saveStatus.icon}
            </span>
          )}

          <label className="editor__public-setting">
            <input
              type="checkbox"
              aria-label="公開"
              title="公開"
              checked={entry?.isPublic ?? false}
              disabled={entry === undefined}
              onChange={(event) => {
                const nextIsPublic = event.target.checked

                if (
                  nextIsPublic &&
                  !window.confirm('公開しますか？')
                ) {
                  return
                }

                if (entry !== undefined) {
                  saveTemporaryEntry(selectedDateKey, {
                    body: entry.body,
                    isPublic: nextIsPublic,
                    version: entry.version,
                  })
                }

                setEntries((currentEntries) => {
                  const currentEntry = currentEntries[selectedDateKey]

                  if (currentEntry === undefined) {
                    return currentEntries
                  }

                  return {
                    ...currentEntries,
                    [selectedDateKey]: {
                      ...currentEntry,
                      isPublic: nextIsPublic,
                      isDirty: true,
                      hasSaveError: false,
                    },
                  }
                })
              }}
            />
          </label>
        </div>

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

        <button
          type="button"
          className="editor__timeline-button"
          aria-label="Timelineを開く"
          title="Timeline"
          onClick={() => {
            setTimelineEntries(undefined)
            setScreen('timeline')
          }}
        >
          ≡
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

          if (entry !== undefined) {
            saveTemporaryEntry(selectedDateKey, {
              body: nextBody,
              isPublic: entry.isPublic,
              version: entry.version,
            })
          }

          // 入力をstateへ反映すると再描画され、保存用effectが動く
          setEntries((currentEntries) => {
            const currentEntry = currentEntries[selectedDateKey]

            if (currentEntry === undefined) {
              return currentEntries
            }

            return {
              ...currentEntries,
              [selectedDateKey]: {
                ...currentEntry,
                body: nextBody,
                isDirty: true,
                hasSaveError: false,
              },
            }
          })
        }}
      />
    </main>
  )
}

export default App
