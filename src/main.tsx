import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { SesionProvider } from './compartido/sesion/SesionContext'
import './compartido/estilos/index.css'

// Safari del iPhone no aplica `:active` al tocar si la página no escucha `touchstart`. Sin esto, los botones no
// bajan ni se oscurecen cuando se aprietan (ST-40). El oyente no hace nada.
document.addEventListener('touchstart', () => {}, { passive: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SesionProvider>
        <App />
      </SesionProvider>
    </BrowserRouter>
  </StrictMode>,
)
