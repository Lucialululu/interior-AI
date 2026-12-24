import { Leva, useControls } from 'leva'
import type { Schema } from 'leva/dist/declarations/src/types'
import { config, configMeta } from './scene.config'

/**
 * Dev-only tuning panel. Builds one Leva folder per config section and writes
 * changes straight into the shared config object (transient: no re-renders),
 * then bumps configMeta.version so materials re-sync.
 */
type Section = Record<string, unknown>

function schemaFor(sectionName: string, section: Section) {
  const schema: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(section)) {
    const set = (v: unknown) => {
      ;(config as unknown as Record<string, Section>)[sectionName][key] = v
      configMeta.version++
    }
    if (typeof value === 'string' && value.startsWith('#')) {
      schema[key] = { value, onChange: set, transient: true }
    } else if (typeof value === 'number') {
      const mag = Math.abs(value) || 1
      const step = mag >= 100 ? 1 : mag >= 10 ? 0.1 : mag >= 1 ? 0.01 : 0.001
      schema[key] = { value, step, onChange: set, transient: true }
    }
  }
  return schema
}

function Folder({ name }: { name: string }) {
  const section = (config as unknown as Record<string, Section>)[name]
  useControls(name, () => schemaFor(name, section) as Schema, { collapsed: true })
  return null
}

export default function DevPanel() {
  return (
    <>
      <Leva collapsed oneLineLabels titleBar={{ title: 'scene.config' }} />
      {Object.keys(config).map((k) => (
        <Folder key={k} name={k} />
      ))}
    </>
  )
}
