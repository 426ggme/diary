import { existsSync } from 'node:fs'
import { backup, DatabaseSync } from 'node:sqlite'

const sourcePath = process.env.DIARY_DATABASE_PATH ??
  new URL('../diary.sqlite', import.meta.url)

const destinationPath = process.argv[2]
if (destinationPath === undefined) {
  throw new Error('Usage: backup <destination>')
}

if (existsSync(destinationPath)) {
  throw new Error(`Destination already exists: ${destinationPath}`)
}

const database = new DatabaseSync(sourcePath, {
  readOnly: true,
})

try {
  await backup(database, destinationPath)
  console.log(`Backup created: ${destinationPath}`)
} finally {
  database.close()
}
