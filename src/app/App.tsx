import { useEffect, useRef, useState } from 'react'
import { createRendererEngine, Renderer } from '../lib/engine/renderer'
import { fetchGLTF } from '../lib/loaders/gltf'
import { Entity } from '../lib/core/entity'
import { ResizeSystem } from '../lib/systems/resize'

export const App = () => {
  const [x, setX] = useState(0)

  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const engineRef = useRef<Renderer>(null)
  const setupRef = useRef<boolean>(false)

  useEffect(() => {
    if (canvas == null) {
      return
    }

    if (setupRef.current) {
      // NOTE: This means we have already started initialization.
      return
    }
    setupRef.current = true

    const modelUrl = new URL('/models/monkey/monkey.gltf', import.meta.url)

    void Promise.all([
      //
      createRendererEngine({ canvas }),
      fetchGLTF(modelUrl),
    ]).then(([engine, gltf]) => {
      engineRef.current = engine

      const entities = gltf.loadScene()
      const camera = entities.find((entity) => entity.getComponentOfType('camera'))

      if (!camera) {
        throw new Error(`Missing camera in scene!`)
      }

      const light = new Entity({
        components: [
          {
            kind: 'light',
            color: [255, 255, 255],
            direction: [1, 1, 1],
          },
        ],
      })

      const resizeSystem = new ResizeSystem({
        canvas,
        resize: ({ displaySize }) => {
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          camera.getComponentOfType('camera')!.aspect = displaySize.width / displaySize.height
        },
      })
      resizeSystem.start()

      const frame = () => {
        engine.render(entities, camera, light)

        requestAnimationFrame(frame)
      }

      requestAnimationFrame(frame)
    })
  }, [canvas])

  return (
    <>
      <div className="card">
        <button
          onClick={() => {
            setX((x) => x + 10)
          }}
        >
          x is {x}
        </button>
        <p>
          Edit <code>src/App.tsx</code> and save to test HMR
        </p>
      </div>

      <canvas ref={setCanvas} width="512" height="512"></canvas>
    </>
  )
}
