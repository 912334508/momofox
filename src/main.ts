import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import i18n from './i18n'
import './assets/styles/main.css'

/** 应用入口 — 挂载根组件、路由与多语言 */
createApp(App).use(router).use(i18n).mount('#app')
