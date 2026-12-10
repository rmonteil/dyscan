import { createApp } from 'vue'
import App from './App.vue'
import { i18n, initialLocale } from './i18n'
import './style.css'

document.documentElement.lang = initialLocale

createApp(App).use(i18n).mount('#app')
