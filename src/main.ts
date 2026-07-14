import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import './assets/styles/main.css'

/** 应用入口 — 挂载根组件与路由 */
createApp(App).use(router).mount('#app')
