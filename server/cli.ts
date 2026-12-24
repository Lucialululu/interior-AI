/** Command-line tool for the gallery: `npm run gallery -- help`. Same code as the app; open pages update by themselves. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { config } from './config.ts'
import { Gallery, GalleryError } from './gallery.ts'
import { BadImage } from './process.ts'

const HELP = `npm run gallery -- <command>

Look
  status                              counts, and anything waiting or failed
  categories                          every category, its description and count
  images [category]                   pictures: id, category, title, tags
  show <id>                           everything about one picture
  corrections                         your 10 latest corrections
  trash                               how many deleted pictures are still kept

Change
  move <category> <id> [<id> ...]     file pictures by hand (Claude will not move them again)
  title <id> "<title>"                rename a picture
  add "<name>" ["<description>"]      new category
  rename "<category>" "<new name>"
  describe "<category>" "<text>"      what belongs in it; Claude reads this when sorting
  merge "<from>" "<into>"             move everything over and remove the first
  retry <id> [<id> ...]               let Claude sort these again
  import <folder>                     add every picture in a folder
  backup                              copy the database
  empty-trash --yes                   erase deleted pictures from this computer for good

Moving more than 5 pictures, or merging, backs up the database first.
Add --json to any "look" command for machine-readable output.`

const args = process.argv.slice(2)
const json = args.includes('--json')
const [command = 'help', ...rest] = args.filter((a) => a !== '--json' && a !== '--yes')
const need = (n: number) => {
  if (rest.length < n) throw new GalleryError(`"${command}" needs more. Try: npm run gallery -- help`)
}
const print = (data: unknown, text: () => string) => console.log(json ? JSON.stringify(data, null, 1) : text())
const quoted = (n: number) => `${n} picture${n === 1 ? '' : 's'}`

async function main() {
  if (command === 'help') return console.log(HELP)
  const g = new Gallery(config.dataDir)
  try {
    const backup = () => console.log(`Backed up to ${g.backup()}`)
    switch (command) {
      case 'status': {
        const all = g.images()
        const by = (s: string) => all.filter((i) => i.status === s)
        const failed = by('failed')
        const data = { pictures: all.length, waiting: by('queued').length, sorting: by('sorting').length, failed: failed.map((f) => ({ id: f.id, file: f.fileName, reason: f.error })) }
        return print(data, () => [`${quoted(all.length)}, ${data.waiting} waiting, ${data.sorting} being sorted, ${failed.length} failed`, ...failed.map((f) => `  ${f.id}  ${f.fileName}: ${f.error}`)].join('\n'))
      }
      case 'categories': {
        const c = g.categories()
        return print(c, () => c.map((x) => `${String(x.count).padStart(4)}  ${x.name.padEnd(16)} ${x.description}`).join('\n'))
      }
      case 'images': {
        const list = g.images(rest[0] ? g.category(rest[0]).id : undefined)
        return print(list, () => list.map((i) => `${i.id}  ${(i.category ?? i.status).padEnd(12)} ${(i.title || i.fileName).padEnd(28)} ${i.tags.style.join(', ')}`).join('\n') || 'No pictures.')
      }
      case 'show':
        need(1)
        return console.log(JSON.stringify(g.image(rest[0]), null, 1))
      case 'corrections': {
        const { corrections } = g.snapshot()
        return print(corrections, () => corrections.map((c) => `${c.title}: ${c.from} -> ${c.to}`).join('\n') || 'No corrections yet.')
      }
      case 'move': {
        need(2)
        const [ref, ...ids] = rest
        g.category(ref)
        ids.forEach((id) => g.image(id)) // check everything before changing anything
        if (ids.length > 5) backup()
        return console.log(`Moved ${quoted(ids.length)} to ${g.move(ids, ref).name}.`)
      }
      case 'title':
        need(2)
        g.edit(rest[0], { title: rest[1] })
        return console.log('Renamed.')
      case 'add':
        need(1)
        return console.log(`Added ${g.addCategory(rest[0], rest[1]).name}.`)
      case 'rename':
        need(2)
        g.renameCategory(rest[0], rest[1])
        return console.log('Renamed.')
      case 'describe':
        need(2)
        g.describeCategory(rest[0], rest[1])
        return console.log('Updated.')
      case 'merge':
        need(2)
        g.category(rest[0])
        g.category(rest[1])
        backup()
        return console.log(`Moved ${quoted(g.mergeCategory(rest[0], rest[1]))} and removed ${rest[0]}.`)
      case 'retry':
        need(1)
        rest.forEach((id) => g.retry(id))
        return console.log(`${quoted(rest.length)} back in the queue.`)
      case 'import': {
        need(1)
        const files = readdirSync(rest[0]).filter((f) => /\.(jpe?g|png|webp|hei[cf])$/i.test(f)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
        let added = 0
        let same = 0
        for (const f of files) {
          const path = join(rest[0], f)
          if (!statSync(path).isFile()) continue
          try {
            const r = await g.add(readFileSync(path), f)
            if (r.duplicate) same++
            else added++
          } catch (e) {
            if (!(e instanceof BadImage)) throw e
            console.log(`Skipped ${f}: ${e.message}`)
          }
        }
        return console.log(`Added ${quoted(added)}${same ? `, skipped ${same} already in the gallery` : ''}. They are sorted while the app is running.`)
      }
      case 'trash': {
        const trashed = await g.trashed()
        return print({ trashed }, () => `${quoted(trashed)} in the trash.`)
      }
      case 'empty-trash':
        if (!args.includes('--yes')) throw new GalleryError(`This erases ${quoted(await g.trashed())} for good. To go ahead: npm run gallery -- empty-trash --yes`)
        return console.log(`Erased ${quoted(await g.emptyTrash())}.`)
      case 'backup':
        return backup()
      default:
        throw new GalleryError(`Unknown command "${command}". Try: npm run gallery -- help`)
    }
  } finally {
    g.close()
  }
}

main().catch((e) => {
  console.error(e instanceof GalleryError ? e.message : e)
  process.exit(1)
})
