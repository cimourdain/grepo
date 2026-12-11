/**
 * The login state of a git profile the Settings page shows. The token itself never leaves the main
 * process.
 */

/** Who is logged in to a git service. */
export interface GitLoginState {
  loggedIn: boolean
  /** The account's login name; empty when logged out. */
  login: string
  /** The account's display name, when it has one. */
  name: string
  /** Whether the saved token is encrypted with the system's keyring (else file permissions only). */
  encrypted: boolean
}

/** The result of a login attempt. */
export type GitLoginResult =
  { success: true; state: GitLoginState } | { success: false; message: string }

/** What a logged-out user looks like. */
export const LOGGED_OUT: Readonly<GitLoginState> = {
  loggedIn: false,
  login: '',
  name: '',
  encrypted: false
}
