<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import NavIcon from '@/components/shared/NavIcon.vue'

const emit = defineEmits<{
  add: []
  assets: []
  help: []
}>()

const { t } = useI18n()
</script>

<template>
  <aside class="ff-left-rail">
    <button
      type="button"
      class="ff-add-main"
      :title="t('canvas.addNode')"
      @click="emit('add')"
    >
      <NavIcon name="plus" />
    </button>
    <button
      type="button"
      class="ff-rail-btn"
      :title="t('canvas.assetsFolder')"
      @click="emit('assets')"
    >
      <NavIcon name="folder" />
    </button>
    <button
      type="button"
      class="ff-rail-btn"
      :title="t('canvas.help')"
      @click="emit('help')"
    >
      <NavIcon name="help" />
    </button>
  </aside>
</template>

<style scoped>
.ff-left-rail {
  position: absolute;
  left: 16px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 25;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  padding: 14px 10px 28px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--sidebar-bg) 92%, transparent);
  backdrop-filter: blur(14px);
  box-shadow: 0 12px 32px var(--shadow);
}
.ff-add-main {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  display: grid;
  place-items: center;
  color: #fff;
  background: var(--nav-item-active);
  box-shadow: 0 6px 18px var(--nav-item-shadow);
  transition: transform 0.15s ease, filter 0.15s ease, box-shadow 0.15s ease;
}
.ff-add-main:hover {
  filter: brightness(1.08);
  transform: scale(1.04);
  box-shadow: 0 8px 22px var(--nav-item-shadow);
}
.ff-add-main:active {
  transform: scale(0.96);
}
.ff-rail-btn {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--text2);
  cursor: pointer;
  display: grid;
  place-items: center;
}
.ff-rail-btn:hover {
  background: var(--card);
  color: var(--text);
}
</style>
