import '@fontsource-variable/fraunces/index.css'
import '@fontsource-variable/noto-sans-sc/index.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<App />)
}
