import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { SignupForm } from './SignupForm'

function App() {
  const [done, setDone] = useState<string | null>(null)
  return (
    <main style={{ maxWidth: 420, margin: '2rem auto', fontFamily: 'system-ui' }}>
      <h1>Sign up</h1>
      <p>Taken usernames: alex, admin, root, ameet.</p>
      <SignupForm onDone={(v) => setDone(`Welcome, ${v.name}!`)} />
      {done && <p role="alert">{done}</p>}
      <style>{`.field{margin:.75rem 0}label{display:block;font-weight:600}input{width:100%;padding:.4rem}
        .msg{min-height:1.2em;font-size:.85rem;color:#b3261e}input[aria-invalid=true]{border-color:#b3261e}
        .unsaved{color:#5a6578;font-size:.85rem}button{margin-right:.5rem}`}</style>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
