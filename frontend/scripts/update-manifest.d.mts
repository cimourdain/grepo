/** The manifest the app's updater reads. */
export interface UpdateManifest {
  version: string
  notes: string
  pub_date: string
  platforms: Record<string, { signature: string; url: string }>
}

/** Builds the manifest from the signature files of a release. */
export function buildManifest(release: {
  version: string
  tag: string
  repository: string
  notes: string
  date: string
  signatures: Record<string, string>
}): UpdateManifest
