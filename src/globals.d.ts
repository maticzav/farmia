// src/vite-env.d.ts (or a globals.d.ts)
declare module '*.wgsl' {
  const content: string
  export default content
}
