/**
 * `frontend/src/shared/ipc-contract.ts` is the single list of what the page can ask the Rust app: this
 * checks that each command it names is registered by the app (`generate_handler!` in
 * `backend/src/lib.rs`) and defined in `commands.rs`, that the app registers no command the
 * contract doesn't name, and that the events have the same names on both sides.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

import { IpcChannel, IpcEvent } from '../src/shared/ipc-contract'

const source = (name: string): string =>
  readFileSync(resolve(__dirname, `../../backend/src/${name}`), 'utf8')
const lib = source('lib.rs')
const commands = source('commands.rs')

const registered = [
  ...(/generate_handler!\[([\s\S]*?)\]/.exec(lib)?.[1] ?? '').matchAll(/commands::(\w+)/g)
].map((match) => match[1])

describe('the commands of the Rust app', () => {
  it('registers every command of the contract, and only those', () => {
    expect([...registered].sort()).toEqual(Object.values(IpcChannel).sort())
  })

  it('defines each registered command as a Tauri command', () => {
    for (const name of registered) {
      expect(commands, name).toMatch(
        new RegExp(`#\\[tauri::command\\]\\s+pub (?:async )?fn ${name}\\(`)
      )
    }
  })

  it('emits the events of the contract under the same names', () => {
    const sources = lib + commands + source('desktop.rs')
    for (const event of Object.values(IpcEvent)) {
      // This build can't install updates: nothing reports a download's progress.
      if (event === IpcEvent.UpdateProgress) continue
      expect(sources, event).toContain(`"${event}"`)
    }
  })
})
