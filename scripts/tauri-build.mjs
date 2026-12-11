// Runs `tauri build` with the arguments it is given. A local build (`GREPO_BUILD=local`, set by the
// Makefile) is packaged with `src/backend/tauri.local.conf.json`: the light blue icon and the name
// the system shows suffixed. The CI doesn't set the variable, so it builds releases.
import { spawnSync } from 'node:child_process'

const local = process.env['GREPO_BUILD'] === 'local'
const args = [
  'tauri',
  'build',
  ...(local ? ['--config', 'src/backend/tauri.local.conf.json'] : []),
  ...process.argv.slice(2)
]
const result = spawnSync('pnpm', ['exec', ...args], {
  stdio: 'inherit',
  shell: process.platform === 'win32'
})
process.exit(result.status ?? 1)
