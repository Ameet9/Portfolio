import { memo, useRef } from 'react'
import { createStore, shallowEqual, useStore } from '../lib/tinystore'

interface S { a: number; b: number; name: string }
export const store = createStore<S>({ a: 0, b: 0, name: 'Ada' })

function useRenders() { const r = useRef(0); r.current += 1; return r.current }

const A = memo(function A() {
  const a = useStore(store, (s) => s.a)
  return <p>A = {a} <small data-testid="renders-a">renders: {useRenders()}</small></p>
})
const B = memo(function B() {
  const b = useStore(store, (s) => s.b)
  return <p>B = {b} <small data-testid="renders-b">renders: {useRenders()}</small></p>
})
const Name = memo(function Name() {
  const { name } = useStore(store, (s) => ({ name: s.name }), shallowEqual)     // object selector, still stable
  return <p>Name: {name} <small data-testid="renders-name">renders: {useRenders()}</small></p>
})

export function App() {
  return (
    <main>
      <h1>TinyStore</h1>
      <button onClick={() => store.setState((s) => ({ a: s.a + 1 }))}>A++</button>{' '}
      <button onClick={() => store.setState((s) => ({ b: s.b + 1 }))}>B++</button>{' '}
      <button onClick={() => store.setState({ name: 'Grace' })}>rename</button>
      <A /><B /><Name />
      <p>Click A++: only A's render counter moves.</p>
    </main>
  )
}
