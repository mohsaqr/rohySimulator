<script setup>
// saqr.me's own header and footer, copied by website/theme/sync-saqrme.mjs.
// saqr.me's /assets/site.js makes the header's menus work. It binds to the
// elements it finds when it runs, so it is loaded once the header is mounted:
// loaded in the head it would bind to the server-rendered copy that Vue
// replaces. saqr.me's search dialog is left out here, so Ctrl+K and the bar's
// search field both open the documentation's own search.
import { onMounted } from 'vue';
import header from '../../../website/theme/saqrme-header.html?raw';
import footer from '../../../website/theme/saqrme-footer.html?raw';

const props = defineProps({ part: { type: String, required: true } });

onMounted(() => {
  if (props.part !== 'header' || document.querySelector('script[data-saqrme-site]')) return;
  const script = document.createElement('script');
  script.src = '/assets/site.js';
  script.dataset.saqrmeSite = '';
  document.body.appendChild(script);
});

// The website's own pages, as plain links: VitePress would prefix nav links
// with the documentation's base (/rohy/docs/).
const pages = [
  ['Overview', 'index.html'], ['Features', 'features.html'], ['Modules', 'modules.html'],
  ['Components', 'components.html'], ['Rooms', 'rooms.html'], ['Screenshots', 'screenshots.html'],
  ['About', 'about.html'],
].map(([text, page]) => ({ text, href: `/rohy/${page}` }));
</script>

<template>
  <div v-if="part === 'header'" class="saqr-top" v-html="header" />
  <nav v-else-if="part === 'links'" class="rohy-site-links" aria-label="Rohy">
    <a v-for="p in pages" :key="p.href" :href="p.href">{{ p.text }}</a>
  </nav>
  <nav v-else-if="part === 'links-screen'" class="rohy-site-links-screen" aria-label="Rohy">
    <a v-for="p in pages" :key="p.href" :href="p.href">{{ p.text }}</a>
  </nav>
  <div v-else class="saqr-bottom" v-html="footer" />
</template>
