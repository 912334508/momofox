import { createRouter, createWebHistory } from 'vue-router'

/**
 * 路由：首页、鉴权、创作工作台、自由创作（后两者可独立在新标签页打开）
 */
const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { blockBrowserBack: true },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/AuthView.vue'),
      meta: { hideParticles: true },
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('@/views/AuthView.vue'),
      meta: { hideParticles: true },
    },
    {
      path: '/terms',
      name: 'terms',
      component: () => import('@/views/LegalView.vue'),
      meta: { hideParticles: true },
    },
    {
      path: '/privacy',
      name: 'privacy',
      component: () => import('@/views/LegalView.vue'),
      meta: { hideParticles: true },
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
      path: '/studio/canvas',
      name: 'canvas',
      component: () => import('@/views/CanvasPage.vue'),
      meta: { hideParticles: true },
    },
    {
      path: '/studio/projects/:id/storyboard',
      name: 'storyboard-editor',
      component: () => import('@/views/StoryboardPage.vue'),
      meta: { hideParticles: true },
    },
    {
      path: '/studio/projects/:id',
      name: 'project-workspace',
      component: () => import('@/views/ProjectWorkspacePage.vue'),
    },
  ],
})

export default router
