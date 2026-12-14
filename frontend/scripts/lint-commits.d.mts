/** The commitlint packages the check installs. */
export const packages: string[]

/** The arguments of commitlint checking the commits after a base. */
export function commitlintArgs(config: string, cwd: string, base: string): string[]
