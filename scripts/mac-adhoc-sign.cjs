/**
 * electron-builder `afterPack` hook: signs the macOS app ad hoc (identity `-`). The project has no
 * Apple developer certificate, and Apple Silicon refuses a downloaded app whose bundle signature
 * doesn't match its content ("Grepo is damaged"). Nothing is done on other systems.
 *
 * @example
 * // electron-builder.yml
 * afterPack: ./scripts/mac-adhoc-sign.cjs
 */
/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/explicit-function-return-type -- plain CommonJS, loaded by electron-builder as is */
const { execFileSync } = require('node:child_process')
const { join } = require('node:path')

/**
 * Signs the packaged app.
 *
 * @param context - electron-builder's pack context.
 * @param run - runs a command (`execFileSync` by default).
 */
function signAdHoc(context, run = execFileSync) {
  if (context.electronPlatformName !== 'darwin') return
  const appPath = join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`)
  run('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' })
}

exports.default = (context) => signAdHoc(context)
exports.signAdHoc = signAdHoc
