// VitePress theme for the Rohy documentation.
//
// The default theme is used unchanged for the documentation the app serves
// (its Help drawer). The website build (ROHY_SITE_BUILD=1, see ../config.mjs)
// sets __ROHY_SITE__, and only then does the documentation take saqr.me's
// header, footer, type and colours, because the website is served inside
// saqr.me at /rohy/.
/* global __ROHY_SITE__ -- defined by the VitePress config (vite.define) */
import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import SiteChrome from './SiteChrome.vue';
import './site.css';

export default {
    extends: DefaultTheme,
    Layout() {
        if (!__ROHY_SITE__) return h(DefaultTheme.Layout);
        return h(DefaultTheme.Layout, null, {
            'layout-top': () => h(SiteChrome, { part: 'header' }),
            'nav-bar-content-before': () => h(SiteChrome, { part: 'links' }),
            'nav-screen-content-before': () => h(SiteChrome, { part: 'links-screen' }),
            'layout-bottom': () => h(SiteChrome, { part: 'footer' }),
        });
    },
};
