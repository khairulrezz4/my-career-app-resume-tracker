import { createClient } from '@supabase/supabase-js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { createApi } from './api'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('The root element is missing.')
const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
createRoot(root).render(
  <StrictMode>
    <App client={client} api={createApi(client)} />
  </StrictMode>,
)
