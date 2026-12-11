import { describe, expect, it } from 'vitest'

import { actionLabel, parseRepositoryAction } from './repository-actions'
import {
  DEFAULT_TOOLS,
  parseTools,
  toolActions,
  validateCustomTool,
  validateTools,
  type ToolsConfig
} from './tools'

const zed = { id: 'z', name: 'Zed', icon: '', command: 'zed {path}' }

describe('tools', () => {
  it('start with VS Code enabled for several repositories, and no custom tool', () => {
    expect(parseTools(undefined)).toEqual(DEFAULT_TOOLS)
    expect(DEFAULT_TOOLS.vscode).toEqual({ enabled: true, workspaceMode: 'multiple' })
  })

  it('keep what is valid and drop what is not', () => {
    const tools = parseTools({
      vscode: { enabled: false, workspaceMode: 'sometimes' },
      custom: [zed, { ...zed, name: 'dup' }, { id: '', name: 'none' }, 'nonsense']
    })
    expect(tools.vscode).toEqual({ enabled: false, workspaceMode: 'multiple' })
    expect(tools.custom).toEqual([zed])
  })

  it('give a button per enabled tool, VS Code first', () => {
    const tools: ToolsConfig = { vscode: { enabled: true, workspaceMode: 'never' }, custom: [zed] }
    expect(toolActions(tools).map((tool) => [tool.action, tool.label, tool.builtin])).toEqual([
      ['vscode', 'VS Code', true],
      ['tool:z', 'Zed', false]
    ])
    tools.vscode.enabled = false
    expect(toolActions(tools).map((tool) => tool.action)).toEqual(['tool:z'])
  })

  it('check a custom tool', () => {
    expect(validateCustomTool({ ...zed, name: ' ' }, [])).toBe('Give the tool a name.')
    expect(validateCustomTool({ ...zed, command: ' ' }, [])).toBe('Give the tool a command.')
    expect(validateCustomTool(zed, ['zed'])).toBe('A tool is already named “Zed”.')
    expect(validateCustomTool({ ...zed, name: 'vs code' }, [])).toContain('already named')
    expect(validateCustomTool(zed, [])).toBe('')
    expect(validateTools({ ...DEFAULT_TOOLS, custom: [zed, { ...zed, id: 'y' }] })).toContain(
      'already named'
    )
  })

  it('accept an https address or a file as an icon, not another address', () => {
    expect(validateCustomTool({ ...zed, icon: 'https://example.com/a.png' }, [])).toBe('')
    expect(validateCustomTool({ ...zed, icon: '/home/me/a.png' }, [])).toBe('')
    expect(validateCustomTool({ ...zed, icon: 'http://example.com/a.png' }, [])).toBe(
      'The icon must be an https:// address or a file.'
    )
  })
})

describe('repository actions', () => {
  it('name the actions, a custom tool by its name', () => {
    const tools: ToolsConfig = { ...DEFAULT_TOOLS, custom: [zed] }
    expect(actionLabel('vscode')).toBe('VS Code')
    expect(actionLabel('tool:z', tools)).toBe('Zed')
    expect(actionLabel('tool:gone', tools)).toBe('Tool')
  })

  it('read an action of the page', () => {
    expect(parseRepositoryAction('tool:z')).toBe('tool:z')
    expect(parseRepositoryAction('tool:')).toBeNull()
    expect(parseRepositoryAction('rm')).toBeNull()
    expect(parseRepositoryAction(1)).toBeNull()
  })
})
