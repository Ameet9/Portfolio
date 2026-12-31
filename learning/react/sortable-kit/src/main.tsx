import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SortableList, type Item } from './SortableList'

function App() {
  const [items, setItems] = useState<Item[]>(['Write tests', 'Ship it', 'Review', 'Deploy', 'Celebrate'].map((label, i) => ({ id: String(i), label })))
  return <main style={{ fontFamily: 'system-ui' }}><h1>SortableKit</h1><SortableList items={items} onChange={setItems} /></main>
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
