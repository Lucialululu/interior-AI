import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { STARTER_CATEGORIES } from './config.ts'

export function openDatabase(dataDir: string) {
  mkdirSync(dataDir, { recursive: true })
  const db = new DatabaseSync(join(dataDir, 'gallery.db'))
  // the app and the command-line tool may use it at the same time
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;')
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS images (
      id TEXT PRIMARY KEY, seq INTEGER NOT NULL UNIQUE,
      hash TEXT NOT NULL UNIQUE, file_name TEXT NOT NULL, original TEXT NOT NULL,
      width INTEGER NOT NULL, height INTEGER NOT NULL,
      accent TEXT NOT NULL, colours TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '', category TEXT REFERENCES categories(id),
      tags TEXT NOT NULL DEFAULT '{}', confidence REAL,
      status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sorting','done','failed')),
      error TEXT, attempts INTEGER NOT NULL DEFAULT 0,
      category_locked INTEGER NOT NULL DEFAULT 0, title_locked INTEGER NOT NULL DEFAULT 0, tags_locked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS images_status ON images(status, seq);
    CREATE TABLE IF NOT EXISTS corrections (
      id INTEGER PRIMARY KEY, title TEXT NOT NULL, from_name TEXT NOT NULL, to_name TEXT NOT NULL,
      at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `)
  const { n } = db.prepare('SELECT count(*) AS n FROM categories').get() as { n: number }
  if (n === 0) {
    const add = db.prepare('INSERT OR IGNORE INTO categories (id, name, description, position) VALUES (?, ?, ?, ?)')
    STARTER_CATEGORIES.forEach(([id, name, description], i) => add.run(id, name, description, i))
  }
  return db
}
