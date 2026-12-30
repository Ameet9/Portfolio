import { createRoot } from 'react-dom/client'
import { Dashboard } from './components/Dashboard'
import { behaviourFromQuery } from './lib/api'

// ?fail=orders,health  forces failures;  ?slow=users:5000  makes one widget slow
createRoot(document.getElementById('root')!).render(
  <main style={{ fontFamily: 'system-ui', padding: 24 }}>
    <h1>Panels</h1>
    <Dashboard behaviour={behaviourFromQuery(window.location.search)} />
  </main>,
)
