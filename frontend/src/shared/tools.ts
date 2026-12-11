/**
 * The tools of Settings → Tools: what the buttons of the repositories and the pull requests open
 * them with. VS Code is supported by the app (enabled by default; it can be disabled, and tells
 * how several repositories are opened); custom tools run a command of the user's on a repository.
 *
 * @example
 * toolActions(DEFAULT_TOOLS) // [{ action: 'vscode', label: 'VS Code', builtin: true, … }]
 */

/** How VS Code opens several repositories. */
export const workspaceModes = ['never', 'multiple', 'always'] as const

/** One of those modes. */
export type WorkspaceMode = (typeof workspaceModes)[number]

/** What each mode is called in Settings. */
export const workspaceModeLabels: Readonly<Record<WorkspaceMode, string>> = {
  never: 'Never',
  multiple: 'Only Multiple',
  always: 'Always'
}

/** What each mode does, as Settings explains it. */
export const workspaceModeHints: Readonly<Record<WorkspaceMode, string>> = {
  never: 'Each repository opens in a window of its own, with one command per repository.',
  multiple:
    'A repository opens in a plain window; several repositories open together in one window, through a workspace.',
  always: 'Repositories open in a workspace, even a single one.'
}

/** The longest name of a custom tool. */
export const TOOL_NAME_MAX_LENGTH = 40

/** The placeholders a custom tool's command can use. */
export const toolPlaceholders = [
  { token: '{path}', meaning: 'the repository’s local path' },
  { token: '{name}', meaning: 'the repository’s name' },
  { token: '{org}', meaning: 'the repository’s GitHub organization (empty without a remote)' }
] as const

/** The settings of the supported VS Code tool. */
export interface VsCodeTool {
  enabled: boolean
  workspaceMode: WorkspaceMode
}

/** A tool the user defined. */
export interface CustomTool {
  /** Its unique identifier: the action of its buttons is `tool:<id>`. */
  id: string
  name: string
  /** An image address (`https:`) or a local file path; empty for none. */
  icon: string
  /** The command, run through the shell in the repository's folder, with the placeholders. */
  command: string
}

/** The tools. */
export interface ToolsConfig {
  vscode: VsCodeTool
  custom: CustomTool[]
}

/** The tools before the user changes anything. */
export const DEFAULT_TOOLS: Readonly<ToolsConfig> = {
  vscode: { enabled: true, workspaceMode: 'multiple' },
  custom: []
}

/** A button the pages show for a tool. */
export interface ToolAction {
  /** The action it runs: `vscode`, or `tool:<id>`. */
  action: string
  label: string
  /** Whether the app supports it (VS Code), whose icon is its own. */
  builtin: boolean
  /** A custom tool's icon (address or path); empty for none. */
  icon: string
}

/**
 * Lists the buttons of the enabled tools, VS Code first.
 *
 * @param tools - the tools.
 */
export function toolActions(tools: ToolsConfig): ToolAction[] {
  const actions: ToolAction[] = []
  if (tools.vscode.enabled) {
    actions.push({ action: 'vscode', label: 'VS Code', builtin: true, icon: '' })
  }
  for (const tool of tools.custom) {
    actions.push({ action: `tool:${tool.id}`, label: tool.name, builtin: false, icon: tool.icon })
  }
  return actions
}

/**
 * Tells whether an icon is an address, as opposed to a local path.
 *
 * @param icon - what the user typed.
 */
export function isIconUrl(icon: string): boolean {
  return /^https?:\/\//i.test(icon.trim())
}

/**
 * Reads tools sent by the app.
 *
 * @param value - the value (untrusted).
 * @returns valid tools: what is wrong is dropped or defaulted.
 */
export function parseTools(value: unknown): ToolsConfig {
  const source = (value ?? {}) as { vscode?: Partial<VsCodeTool>; custom?: unknown }
  const mode = source.vscode?.workspaceMode
  const custom: CustomTool[] = []
  if (Array.isArray(source.custom)) {
    for (const item of source.custom as Array<Partial<CustomTool>>) {
      if (typeof item?.id !== 'string' || item.id === '' || custom.some((t) => t.id === item.id)) {
        continue
      }
      custom.push({
        id: item.id,
        name: typeof item.name === 'string' ? item.name : '',
        icon: typeof item.icon === 'string' ? item.icon : '',
        command: typeof item.command === 'string' ? item.command : ''
      })
    }
  }
  return {
    vscode: {
      enabled: source.vscode?.enabled !== false,
      workspaceMode: workspaceModes.includes(mode as WorkspaceMode)
        ? (mode as WorkspaceMode)
        : 'multiple'
    },
    custom
  }
}

/**
 * Checks a custom tool.
 *
 * @param tool - the tool.
 * @param others - the other tools' names, in lower case.
 * @returns what is wrong with it, empty when it is valid.
 */
export function validateCustomTool(tool: CustomTool, others: readonly string[]): string {
  const name = tool.name.trim()
  if (name === '') return 'Give the tool a name.'
  if (others.includes(name.toLowerCase()) || ['vs code', 'vscode'].includes(name.toLowerCase())) {
    return `A tool is already named “${name}”.`
  }
  if (tool.command.trim() === '') return 'Give the tool a command.'
  return ''
}

/**
 * Checks the tools as the app does before saving them.
 *
 * @param tools - the tools.
 * @returns what is wrong, empty when they are valid.
 */
export function validateTools(tools: ToolsConfig): string {
  const names: string[] = []
  for (const tool of tools.custom) {
    const problem = validateCustomTool(tool, names)
    if (problem) return problem
    names.push(tool.name.trim().toLowerCase())
  }
  return ''
}
