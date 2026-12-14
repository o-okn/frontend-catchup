import './style.css'
import { startApp } from './app.ts'
import { createApi, defaultApiUrl } from './lib/api.ts'

const root = document.querySelector<HTMLDivElement>('#app')
if (!root) throw new Error('#app がありません')

void startApp(root, createApi(import.meta.env.VITE_API_URL ?? defaultApiUrl))
