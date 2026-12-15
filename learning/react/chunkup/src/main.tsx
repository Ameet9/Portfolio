import { createRoot } from 'react-dom/client'
import { Uploader } from './components/Uploader'

// ?chunk=262144 picks a smaller chunk size so a modest file still shows many chunks (bounded: 64 KiB to 8 MiB)
const raw = Number(new URLSearchParams(location.search).get('chunk'))
const chunkSize = Number.isInteger(raw) && raw >= 64 * 1024 && raw <= 8 * 1024 * 1024 ? raw : undefined

createRoot(document.getElementById('root')!).render(<Uploader chunkSize={chunkSize} />)
