import { SubmitFlow, type Api } from './SubmitFlow'

let attempt = 0
const flakyApi: Api = (signal) => new Promise((resolve, reject) => {
  const t = setTimeout(() => (++attempt % 2 === 1 ? reject(new Error('boom')) : resolve()), 800)   // fails on odd attempts so Retry is visible
  signal.addEventListener('abort', () => clearTimeout(t))
})

export function App() {
  return <main><h1>FlowGate</h1><SubmitFlow api={flakyApi} /></main>
}
