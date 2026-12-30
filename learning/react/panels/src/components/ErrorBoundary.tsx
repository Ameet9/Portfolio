import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  /** Rendered instead of the children after an error. `retry` clears the error and asks the parent for a NEW resource. */
  fallback: (error: Error, retry: () => void) => ReactNode
  onRetry?: () => void
  children: ReactNode
}
interface State {
  error: Error | null
}

/**
 * Must be a class: React has no hook for getDerivedStateFromError / componentDidCatch (a deliberate gap).
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('panel failed:', error.message, info.componentStack?.split('\n')[1]?.trim())
  }

  retry = () => {
    this.props.onRetry?.() // parent swaps in a fresh resource first...
    this.setState({ error: null }) // ...then we render children again
  }

  render() {
    return this.state.error ? this.props.fallback(this.state.error, this.retry) : this.props.children
  }
}
