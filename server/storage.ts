import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

/** Where picture files live. Swap this to move to cloud storage. */
export interface Storage {
  put(key: string, data: Uint8Array): Promise<void>
  get(key: string): Promise<Buffer>
  /** takes files out of the gallery; local storage keeps them in a trash folder */
  remove(keys: string[]): Promise<void>
  /** how many deleted pictures are still kept */
  trashed(): Promise<number>
  /** erases them for good; returns how many there were */
  emptyTrash(): Promise<number>
}

export class LocalStorage implements Storage {
  private root: string
  constructor(root: string) {
    this.root = root
  }
  async put(key: string, data: Uint8Array) {
    const file = join(this.root, key)
    await mkdir(dirname(file), { recursive: true })
    // write then rename, so a crash never leaves half a picture
    await writeFile(`${file}.part`, data)
    await rename(`${file}.part`, file)
  }
  get(key: string) {
    return readFile(join(this.root, key))
  }
  async remove(keys: string[]) {
    for (const key of keys) {
      const to = join(this.root, 'trash', key)
      await mkdir(dirname(to), { recursive: true })
      await rename(join(this.root, key), to).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== 'ENOENT') throw e
      })
    }
  }
  async trashed() {
    // one folder per picture
    const all = await readdir(join(this.root, 'trash'), { withFileTypes: true }).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return []
      throw e
    })
    return all.filter((d) => d.isDirectory()).length
  }
  async emptyTrash() {
    const count = await this.trashed()
    await rm(join(this.root, 'trash'), { recursive: true, force: true })
    return count
  }
}
