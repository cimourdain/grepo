// The tests run as a release: a global rather than a Vite `define`, so one can stub it.
Object.assign(globalThis, { __LOCAL_BUILD__: false })
