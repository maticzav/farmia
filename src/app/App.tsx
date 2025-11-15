import { useEffect, useRef, useState } from 'react'
import { Engine } from '../lib/engine'

export const App = () => {
  const [x, setX] = useState(0)

  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const engineRef = useRef<Engine>(null)

  useEffect(() => {
    if (canvas == null) {
      return
    }

    createEngine().then((engine) => {
      engineRef.current = engine

      const frame = () => {
        engine.render()

        requestAnimationFrame(frame)
      }

      requestAnimationFrame(frame)
    })
  }, [canvas])

  return (
    <>
      <div className="card">
        <button onClick={() => setX((x) => x + 10)}>x is {x}</button>
        <p>
          Edit <code>src/App.tsx</code> and save to test HMR
        </p>
      </div>

      <canvas ref={setCanvas} width="512" height="512"></canvas>
    </>
  )
}
