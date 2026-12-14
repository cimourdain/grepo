/** The sections of the Settings page, in the order of their submenu in the sidebar. */
export const settingsSections = [
  { key: 'general', label: 'General' },
  { key: 'git', label: 'Git' },
  { key: 'tools', label: 'Tools' },
  { key: 'renaming-rules', label: 'Renaming rules' },
  { key: 'tags', label: 'Tags' },
  { key: 'view', label: 'View' },
  { key: 'theme', label: 'Theme' },
  { key: 'updates', label: 'Updates' },
  { key: 'import-export', label: 'Import/Export' }
] as const

/** The key of a Settings section. */
export type SettingsSectionKey = (typeof settingsSections)[number]['key']

/**
 * Returns the section an address names.
 *
 * @param tab - the `:tab` of `/settings/:tab?`, if any.
 * @returns that section's key, `general` when absent or unknown.
 */
export function settingsSectionOf(tab: unknown): SettingsSectionKey {
  // The Git section was once the Github one.
  if (tab === 'github') return 'git'
  // The Rules section was split in two: the naming rules came first.
  if (tab === 'rules') return 'renaming-rules'
  return settingsSections.find((section) => section.key === tab)?.key ?? 'general'
}
