<script setup>
import { computed, onMounted } from 'vue';
import { useData } from 'vitepress';
import header from '../../../website/theme/saqrme-header.html?raw';
import footer from '../../../website/theme/saqrme-footer.html?raw';
import { projectNav, projectFooter } from '../../../website/navigation.mjs';

const props = defineProps({ part: { type: String, required: true } });
const { page } = useData();
// Which entry of the Rohy menu a documentation page belongs to (keys in website/navigation.mjs).
const PAGES = { 'INSTALL.md': 'install', 'ADMIN_FIRST_RUN.md': 'first-run', 'UPDATING.md': 'update', 'DEPLOY.md': 'deploy', 'licence.md': 'licence' };
const SECTIONS = ['trainee', 'educator', 'admin', 'operator', 'integrator', 'tutorials', 'reference'];
const current = computed(() => {
  const path = page.value.relativePath;
  const section = SECTIONS.find((name) => path.startsWith(`${name}/`));
  return PAGES[path] ?? (section ? `docs-${section}` : 'docs');
});

// Bind the host menus once, after hydration. The search shortcut remains
// available to VitePress's local index in the documentation.
onMounted(() => {
  if (props.part !== 'header' || document.querySelector('script[data-saqrme-site]')) return;
  const script = document.createElement('script');
  script.src = '/assets/site.js';
  script.dataset.saqrmeSite = '';
  document.body.appendChild(script);
});
</script>

<template>
  <!-- vp-raw keeps links outside /rohy/docs/ out of VitePress's router. -->
  <div v-if="part === 'header'" class="vp-raw site-top">
    <div v-html="header" />
    <div v-html="projectNav(current)" />
  </div>
  <div v-else-if="part === 'note'" v-html="projectFooter" />
  <div v-else class="vp-raw site-bottom" v-html="footer" />
</template>
