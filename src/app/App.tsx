import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { Entity } from '../lib/core/entity'
import { createRendererEngine, Renderer } from '../lib/engine/renderer'
import { fetchGLTF, getEntityByName } from '../lib/loaders/gltf'
import { ResizeSystem } from '../lib/systems/resize'
import type { Camera, Transform } from '../lib/core/component'

const MAPPING = {
  '0': 'tile_grass',
  S: 'tile_soil',
  E: 'tile_soil_edge',
}

type TileKey = keyof typeof MAPPING

const GRID: TileKey[][] = [
  ['E', 'E', 'E', 'E', 'E'],
  ['S', '0', '0', '0', 'E'],
  ['E', '0', '0', '0', 'S'],
  ['S', '0', '0', '0', 'S'],
  ['E', 'E', 'E', 'E', 'E'],
]

export const App = () => {
  const [paused, setPaused] = useState(false)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [engine, setEngine] = useState<Renderer | null>(null)
  const [scene, setScene] = useState<Entity[]>([])

  const [cameraComponent, setCameraComponent] = useState<Camera | null>(null)
  const [cameraTransform, setCameraTransform] = useState<Transform | null>(null)

  const hasStartedInitRef = useRef<boolean>(false)

  // LOAD --------------------------------------------------------------------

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

      const cEntity = scene.find((entity) => entity.getComponentOfType('camera'))
      const cCameraComponent = cEntity?.getComponentOfType('camera')
      const cTransformComponent = cEntity?.getComponentOfType('transform')

      if (cCameraComponent) {
        setCameraComponent(cCameraComponent)
      } else {
        setCameraComponent({
          kind: 'camera',
          aspect: 1.7777777777777777,
          fovy: 1,
          near: 0.1,
          far: 1000,
        })
      }
      if (cTransformComponent) {
        setCameraTransform(cTransformComponent)
      } else {
        setCameraTransform({
          kind: 'transform',
          translation: [0, 3, 10],
          rotation: [0, 0, 0, 0],
          scale: [1, 1, 1],
        })
      }

      setScene(scene)
    })
  }, [canvas])

  // UPDATE ------------------------------------------------------------------

  const handleMoveCameraLeft = useCallback(() => {
    if (!cameraTransform) {
      return
    }
    setCameraTransform({
      ...cameraTransform,
      translation: [cameraTransform.translation[0] - 1, cameraTransform.translation[1], cameraTransform.translation[2]],
    })
  }, [cameraTransform])

  const handleMoveCameraRight = useCallback(() => {
    if (!cameraTransform) {
      return
    }
    setCameraTransform({
      ...cameraTransform,
      translation: [cameraTransform.translation[0] + 1, cameraTransform.translation[1], cameraTransform.translation[2]],
    })
  }, [cameraTransform])

  // RESIZE ------------------------------------------------------------------

  useEffect(() => {
    if (!canvas) {
      return
    }

    const resizeSystem = new ResizeSystem({
      canvas,
      resize: ({ displaySize }) => {
        if (cameraComponent) {
          setCameraComponent({ ...cameraComponent, aspect: displaySize.width / displaySize.height })
        }
      },
    })

    resizeSystem.start()

    return () => {
      resizeSystem.stop()
    }
  }, [canvas, cameraComponent])

  // GRID --------------------------------------------------------------------

  const grid = useMemo(() => {
    console.log(scene)

    const entities: Entity[] = []

    const w = GRID.length
    const h = GRID[0].length

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const node = getEntityByName(scene, MAPPING[GRID[y][x]])
        if (!node) {
          continue
        }

        const model = node.getComponentOfTypeOrThrow('model')
        const transform = node.getComponentOfTypeOrThrow('transform')

        const newTransform: Transform = {
          kind: 'transform',
          translation: [
            //
            -x * 2 + ((w - 1) * 2) / 2,
            transform.translation[1],
            -y * 2 + ((h - 1) * 2) / 2,
          ],
          rotation: [0, 0, 0, 0],
          scale: [1, 1, 1],
        }

        entities.push(new Entity({ components: [model, newTransform] }))
      }
    }

    return entities
  }, [scene])

  // RENDER ------------------------------------------------------------------

  useEffect(() => {
    if (paused) {
      return
    }

    if (!canvas || !engine || !cameraComponent || !cameraTransform) {
      return
    }

    // View

    const light = new Entity({
      components: [{ kind: 'light', color: [255, 255, 255], direction: [1, 1, 1] }],
    })

    const camera = new Entity({
      components: [cameraComponent, cameraTransform],
    })

    // Render

    let frameId: number | undefined = undefined

    const frame = () => {
      console.log(grid)
      engine.render(grid, camera, light)

      frameId = requestAnimationFrame(frame)
    }

    frameId = requestAnimationFrame(frame)

    return () => {
      if (frameId) {
        cancelAnimationFrame(frameId)
      }
    }
  }, [canvas, engine, grid, cameraComponent, cameraTransform, paused])

  return (
    <Fragment>
      <div className="game">
        <canvas ref={setCanvas}></canvas>
      </div>

      <div className="controls">
        <div className="card">
          <button onClick={handleMoveCameraLeft}>LEFT</button>
          {cameraTransform?.translation[0]}
          <button onClick={handleMoveCameraRight}>RIGHT</button>
          <p>
            Edit <code>src/App.tsx</code> and save to test HMR
          </p>
        </div>

        <button
          onClick={() => {
            setPaused(!paused)
          }}
        >
          {paused ? 'Play' : 'Pause'}
        </button>
      </div>
    </Fragment>
  )
}
