/**
 * The name and icon the page shows: those of a development run under the dev server
 * (`task run-dev`), of a local build (`task build-*`), or the release's.
 *
 * @example
 * <img :src="appIcon" alt="" /> {{ appName }}
 */
import releaseIcon from '../../../../resources/app-icon.svg'
import devIcon from '../../../../resources/app-icon-dev.svg'
import localIcon from '../../../../resources/app-icon-local.svg'
import { appDisplayName } from '../../shared/app-identity'

const dev = import.meta.env.MODE === 'development'

/** The name to show. */
export const appName = appDisplayName(dev ? 'dev' : __LOCAL_BUILD__ ? 'local' : 'release')

/** The icon's address. */
export const appIcon = dev ? devIcon : __LOCAL_BUILD__ ? localIcon : releaseIcon
