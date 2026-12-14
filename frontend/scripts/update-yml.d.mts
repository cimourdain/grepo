/** A manifest of a system and the package it describes (`%` is the version). */
export const manifests: { manifest: string; file: string }[]

/** Builds the text of an update manifest (`latest-linux.yml`, `latest.yml`). */
export function buildYml(release: {
  version: string
  file: string
  sha512: string
  size: number
  date: string
}): string
