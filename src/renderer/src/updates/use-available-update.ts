/**
 * The newer release the main process knows of, kept up to date while the component lives: what the
 * sidebar's "update" tag and the About page show.
 *
 * @example
 * const update = useAvailableUpdate()
 * update.value?.latestVersion // '0.3.0', or `undefined` when up to date
 */
import { onMounted, onUnmounted, ref, type Ref } from 'vue'

import type { AvailableUpdate } from '../../../shared/app-update'
import type { IpcApi } from '../../../shared/ipc-contract'

/** Reads the known newer release, then follows it. */
export function useAvailableUpdate(): Ref<AvailableUpdate | null> {
  const update = ref<AvailableUpdate | null>(null)
  let stopFollowing: (() => void) | undefined

  onMounted(async () => {
    const api = (window as { api?: IpcApi }).api
    let changed = false
    stopFollowing = api?.onAvailableUpdateChanged?.((value) => {
      changed = true
      update.value = value
    })
    try {
      const known = (await api?.getAvailableUpdate?.()) ?? null
      // A change received meanwhile is more recent than this answer.
      if (!changed) update.value = known
    } catch {
      // No tag: the About page's button still checks.
    }
  })
  onUnmounted(() => stopFollowing?.())

  return update
}
