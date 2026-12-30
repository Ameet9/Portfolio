/**
 * The mechanism Suspense relies on, in ~20 lines.
 *
 * A component that is not ready THROWS A PROMISE from render. React catches it, shows the nearest
 * <Suspense fallback>, waits for the promise, then renders the component again. When it is ready the
 * component just returns the data; when it failed it throws the Error, which an Error Boundary catches.
 */
export interface Resource<T> {
  read(): T
}

export function wrapPromise<T>(promise: Promise<T>): Resource<T> {
  let status: 'pending' | 'success' | 'error' = 'pending'
  let result: T
  let error: unknown
  const suspender = promise.then(
    (value) => {
      status = 'success'
      result = value
    },
    (e: unknown) => {
      status = 'error'
      error = e
    },
  )
  return {
    read() {
      if (status === 'pending') throw suspender // <- the whole trick
      if (status === 'error') throw error
      return result
    },
  }
}

/** Start fetching NOW (not when a component renders) and return something a component can read(). */
export function createResource<T>(fetcher: () => Promise<T>): Resource<T> {
  return wrapPromise(fetcher())
}
