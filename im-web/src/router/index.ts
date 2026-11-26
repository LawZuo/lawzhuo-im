import { createRouter, createWebHashHistory } from 'vue-router'
import LoginView from '@/views/LoginView.vue'
import ImView from '@/views/ImView.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/im' },
    { path: '/login', name: 'login', component: LoginView },
    { path: '/im', name: 'im', component: ImView }
  ]
})

export default router
