import { Fragment, useEffect, useRef, useState } from 'react'

import { Entity } from '../lib/core/entity'
import { createRendererEngine, Renderer } from '../lib/engine/renderer'
import { fetchGLTF } from '../lib/loaders/gltf'
import { ResizeSystem } from '../lib/systems/resize'

export const App = () => {
  const [translationX, setTranslationX] = useState(0)

  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [engine, setEngine] = useState<Renderer | null>(null)
  const [scene, setScene] = useState<Entity[]>([])

  const hasStartedInitRef = useRef<boolean>(false)

  useEffect(() => {
    if (canvas == null) {
      return
    }

    if (hasStartedInitRef.current) {
      // NOTE: This means we have already started initialization.
      return
    }
    hasStartedInitRef.current = true

    const modelUrl = new URL('/models/mini/mini.gltf', import.meta.url)
    // const modelUrl = new URL('/models/monkey/monkey.gltf', import.meta.url)

    void Promise.all([
      //
      createRendererEngine({ canvas }),
      fetchGLTF(modelUrl),
    ]).then(([engine, gltf]) => {
      setEngine(engine)

      const scene = gltf.loadScene()

      let camera = scene.find((entity) => entity.getComponentOfType('camera'))
      if (!camera) {
        camera = new Entity({
          components: [
            {
              kind: 'camera',
              aspect: 1.7777777777777777,
              fovy: 1,
              near: 0.1,
              far: 1000,
            },
            {
              kind: 'transform',
              translation: [0, 8, 30],
              rotation: [0, 0, 0, 0],
              scale: [1, 1, 1],
            },
          ],
        })

        scene.push(camera)
      }

      setScene(scene)
    })
  }, [canvas])

  useEffect(() => {
    if (!canvas || !engine) {
      return
    }

    const camera = scene.find((entity) => entity.getComponentOfType('camera'))
    if (!camera) {
      throw new Error('Missing camera in the scene!')
    }

    const cTransform = camera.getComponentOfType('transform')
    if (cTransform) {
      cTransform.translation = [
        cTransform.translation[0] + translationX,
        cTransform.translation[1],
        cTransform.translation[2],
      ]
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

    let frameId: number | undefined = undefined

    const frame = () => {
      engine.render(scene, camera, light)

      frameId = requestAnimationFrame(frame)
    }

    frameId = requestAnimationFrame(frame)

    return () => {
      resizeSystem.stop()

      if (frameId) {
        cancelAnimationFrame(frameId)
      }
    }
  }, [canvas, engine, scene, translationX])

  return (
    <Fragment>
      <div className="game">
        <canvas ref={setCanvas}></canvas>
      </div>

      <div className="controls">
        <div className="card">
          <button
            onClick={() => {
              console.log('LEFT', translationX)
              setTranslationX(translationX - 1)
            }}
          >
            LEFT
          </button>
          {translationX}
          <button
            onClick={() => {
              console.log('RIGHT', translationX)
              setTranslationX(translationX + 1)
            }}
          >
            RIGHT
          </button>
          <p>
            Edit <code>src/App.tsx</code> and save to test HMR
          </p>
        </div>
      </div>
    </Fragment>
  )
}
