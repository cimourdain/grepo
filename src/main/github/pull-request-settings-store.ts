/**
 * Saves the pull request settings (`github-pull-request-settings.json` in the configuration
 * folder): the background fetch's query and frequency.
 */
import {
  parsePullRequestSettings,
  validatePullRequestSettings,
  type PullRequestSettings
} from '../../shared/github-pull-request-settings'
import type { Outcome } from '../../shared/ipc-contract'
import type { ConfigLocation } from '../config/config-location'
import { readJsonFile, writeJsonFile } from '../config/json-file'

export class PullRequestSettingsStore {
  /** @param location - where the configuration lives. */
  constructor(private readonly location: ConfigLocation) {}

  /** The saved settings, the defaults for what was never saved. */
  read(): PullRequestSettings {
    return parsePullRequestSettings(
      readJsonFile<unknown>(this.location.file('github-pull-request-settings.json'), {})
    )
  }

  /**
   * Saves settings the page sent (untrusted) if they are valid.
   *
   * @param value - the settings.
   */
  write(value: unknown): Outcome {
    const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<
      string,
      unknown
    >
    const settings = parsePullRequestSettings(raw)
    const problem = validatePullRequestSettings({
      query: typeof raw.query === 'string' ? raw.query : '',
      refreshMinutes: settings.refreshMinutes
    })
    if (problem !== '') return { success: false, message: problem }
    writeJsonFile(this.location.file('github-pull-request-settings.json'), settings)
    return { success: true }
  }
}
