import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/batch', name: 'batch', component: () => import('@/views/BatchView.vue') },
    {
      path: '/documents/:id',
      name: 'document',
      component: () => import('@/views/DocumentView.vue'),
      props: true,
    },
    { path: '/privacy', name: 'privacy', component: () => import('@/views/PrivacyView.vue') },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
})
