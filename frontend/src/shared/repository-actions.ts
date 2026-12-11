/**
 * The actions the Repos and Pull Requests pages run on repositories, and what each reported.
 * An action is `git` (the repository's page on its git provider), `circleci`, `vscode`, `all`
 * (those and every enabled tool) or
 * `tool:<id>` (a custom tool of Settings → Tools).
 *
 * @example
 * actionLabel('tool:abc', tools) // the custom tool's name
 */
import type { ToolsConfig } from './tools'

/** The page buttons that open a page of the repository. */
export const pageActions = ['git', 'circleci'] as const

/** The action running every button. */
export const ALL_ACTION = 'all'

/** An action: `git`, `circleci`, `vscode`, `all` or `tool:<id>`. */
export type RepositoryActionChoice = string

const fixedLabels: Readonly<Record<string, string>> = {
  git: 'Git provider',
  circleci: 'Circleci',
  vscode: 'VS Code',
  all: 'All'
}

/**
 * Names an action.
 *
 * @param action - the action.
 * @param tools - the tools, to name a custom one.
 */
export function actionLabel(action: string, tools?: ToolsConfig): string {
  const fixed = fixedLabels[action]
  if (fixed) return fixed
  const id = action.startsWith('tool:') ? action.slice('tool:'.length) : ''
  return tools?.custom.find((tool) => tool.id === id)?.name || 'Tool'
}

/**
 * Parses an action sent by the page.
 *
 * @param value - the value (untrusted).
 * @returns the action, `null` when it isn't one.
 */
export function parseRepositoryAction(value: unknown): RepositoryActionChoice | null {
  if (typeof value !== 'string') return null
  return value in fixedLabels || (value.startsWith('tool:') && value.length > 5) ? value : null
}

/** What happened to one repository for one action. */
export interface RepositoryActionOutcome {
  /** The action run (`all` is reported action by action). */
  action: string
  /** The repository's folder name (or the path, for one the app doesn't know). */
  repository: string
  status: 'done' | 'skipped' | 'failed'
  /** Why it was skipped or failed; empty when done. */
  message: string
}
