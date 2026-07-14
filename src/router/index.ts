import { createRouter, createWebHistory } from 'vue-router'

/**
 * 路由：首页、创作工作台、自由创作（后两者可独立在新标签页打开）
 */
const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
    },
    {
      path: '/studio',
      name: 'studio',
      component: () => import('@/views/StudioPage.vue'),
    },
    {
      path: '/studio/free',
      name: 'free-create',
      component: () => import('@/views/FreeCreatePage.vue'),
    },
    {
      path: '/studio/projects/:id',
      name: 'project-workspace',
      component: () => import('@/views/ProjectWorkspacePage.vue'),
    },
  ],
})

export default router
