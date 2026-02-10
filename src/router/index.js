import { createRouter, createWebHistory, createWebHashHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'
import HomeView2 from '../views/Homeview2.vue'
import HomeViewWs from '../views/HomeViewWs.vue'

import wb from '../views/Webscoket.vue'



const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: wb,
    },
    {
      path: '/wb',
      name: 'wb',
      component: wb,
    },
  ]
})

export default router
