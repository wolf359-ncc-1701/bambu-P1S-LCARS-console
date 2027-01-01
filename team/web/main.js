import { createApp } from 'vue'
import { createI18n } from 'vue-i18n'
import App from './App.vue'
import './team.css'
const app = createApp(App)
app.use(createI18n({ legacy:false, locale:'zh', messages:{ zh:{ x:{ al_reset:'复位' } } } }))
app.mount('#app')
