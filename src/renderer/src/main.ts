/**
 * Vue application entry point for the page: gives it `window.api` (the Rust app's commands), restores the last theme before mounting,
 * so the first frame already shows it, mounts `App` with the router, then reads the saved theme.
 */
import './styles/global-reset.css'
import './styles/scrollbars.css'

import { createApp } from 'vue'

import App from './App.vue'
import { installTauriApi } from './api/tauri-api'
import { appName } from './app-identity'
import { router } from './router'
import { applySavedTheme, restoreLastTheme } from './themes/apply-theme'

installTauriApi()
// The window's title follows the page's.
document.title = appName
restoreLastTheme()
createApp(App).use(router).mount('#app')
void applySavedTheme()
