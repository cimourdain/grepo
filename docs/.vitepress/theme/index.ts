/**
 * VitePress theme of the documentation site: the default theme, with the home page's hero showing
 * the main features before its action links, and a screenshot of the app beside them
 * (`HeroFeatures.vue`, `HeroScreenshot.vue`, `custom.css`), and a click on an image enlarging it
 * full-screen (`ImageZoom.vue`).
 */
import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'

import HeroFeatures from './HeroFeatures.vue'
import HeroScreenshot from './HeroScreenshot.vue'
import ImageZoom from './ImageZoom.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  Layout: () =>
    h(DefaultTheme.Layout, null, {
      'home-hero-info-after': () => h(HeroFeatures),
      'home-hero-image': () => h(HeroScreenshot),
      'layout-bottom': () => h(ImageZoom)
    })
}
