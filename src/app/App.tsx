import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { QuatLike, Vec3Like } from 'gl-matrix'
import type { Transform } from '../lib/core/component'
import { Entity } from '../lib/core/entity'
import { createRendererEngine, Renderer } from '../lib/engine/renderer'
import { fetchGLTF, getEntityByName, getEntityByNameOrThrow } from '../lib/loaders/gltf'
import { ResizeSystem } from '../lib/systems/resize'
import { eulerToQuat } from '../lib/utils'

const MODELS_URL = new URL('/models/minifarmia/minifarmia.gltf', import.meta.url)

// Environment

const MAPPING = {
  '0': 'tile_grass',
  S: 'tile_soil',
  E: 'tile_soil_edge',
}
type TileKey = keyof typeof MAPPING

function getGrassGrid(n: number): TileKey[][] {
  const grid: TileKey[][] = []
  for (let i = 0; i < n; i++) {
    grid.push([])
    for (let j = 0; j < n; j++) {
      grid[i].push('0')
      // if ((i + j) % 3 === 0) {
      // } else {
      //   grid[i].push('S')
      // }
    }
  }
  return grid
}

const TILE_SIZE = 2

const GRID_SIZE = 50
const GRID_CENTER = Math.floor(GRID_SIZE / 2)
const GRID: TileKey[][] = getGrassGrid(GRID_SIZE)

GRID[0][0] = 'E'

GRID[GRID_CENTER][GRID_CENTER] = 'E'

function getEnvironment(scene: Entity[]): Entity[] {
  const entities: Entity[] = []
  const w = GRID.length
  const h = GRID[0].length

  for (let x = 0; x < h; x++) {
    for (let z = 0; z < w; z++) {
      const node = getEntityByName(scene, MAPPING[GRID[x][z]])
      if (!node) {
        continue
      }

      const model = node.getComponentOfTypeOrThrow('model')

      const transform: Transform = {
        kind: 'transform',
        translation: [
          //
          z * TILE_SIZE,
          0,
          x * TILE_SIZE,
        ],
        rotation: [0, 0, 0, 0],
        scale: [1, 1, 1],
      }

      entities.push(new Entity({ components: [model, transform] }))
    }
  }

  return entities
}

// CAMERA --------------------------------------------------------------------

const CAMERA_HEIGHT = 17.5
const CAMERA_PITCH = 56 // degrees - looking down toward the ground
const CAMERA_YAW = 180 // degrees - facing south
const CAMERA_ROLL = 145 // degrees - camera tilt
const CAMERA_ANGLE: QuatLike = eulerToQuat(CAMERA_PITCH, CAMERA_YAW, CAMERA_ROLL)

function getCameraTranslation(xPercent: number, yPercent: number): Vec3Like {
  return [
    yPercent * GRID_SIZE * TILE_SIZE, //
    CAMERA_HEIGHT,
    (1 - xPercent) * GRID_SIZE * TILE_SIZE, //
  ]
}

// OBJECTS -------------------------------------------------------------------

function getSubject(scene: Entity[]): Entity[] {
  const subject = new Entity({
    components: [
      {
        kind: 'transform',
        translation: [GRID_CENTER * TILE_SIZE, 0, GRID_CENTER * TILE_SIZE], //
        rotation: [0, 0, 0, 0],
        scale: [1, 1, 1],
      },
    ],
  })

  // const leftHand = getEntityByNameOrThrow(scene, 'roka_leva.001')
  //   .addComponent({
  //     kind: 'parent',
  //     entity: subject,
  //   })
  //   .removeComponentsOfType('transform')

  // const rightHand = getEntityByNameOrThrow(scene, 'roka_desna.001').addComponent({
  //   kind: 'parent',
  //   entity: subject,
  // })
  // const leftFoot = getEntityByNameOrThrow(scene, 'noga_leva.001').addComponent({
  //   kind: 'parent',
  //   entity: subject,
  // })
  // const rightFoot = getEntityByNameOrThrow(scene, 'noga_desna.001').addComponent({
  //   kind: 'parent',
  //   entity: subject,
  // })
  const body = getEntityByNameOrThrow(scene, 'trup.001').addComponent({
    kind: 'parent',
    entity: subject,
  })
  const head = getEntityByNameOrThrow(scene, 'glava.001').addComponent({
    kind: 'parent',
    entity: subject,
  })

  const entities: Entity[] = [
    //
    // subject,
    // leftHand,
    // rightHand,
    // leftFoot,
    // rightFoot,
    body,
    head,
  ]

  return entities
}

// APP -----------------------------------------------------------------------

export const App = () => {
  const [canvas, _setCanvas] = useState<HTMLCanvasElement | null>(null)
  const setCanvas = useCallback(
    (canvas: HTMLCanvasElement) => {
      console.log('SET CANVAS', canvas)
      _setCanvas(canvas)
    },
    [_setCanvas],
  )
  const [engine, setEngine] = useState<Renderer | null>(null)
  const [scene, setScene] = useState<Entity[] | null>(null)

  const [aspect, setAspect] = useState<number>(1.7777777777777777)
  const [[x, y], setCameraTranslation] = useState<[number, number]>([0.5, 0.5])

  const hasStartedInitRef = useRef<boolean>(false)

  // LOAD --------------------------------------------------------------------

  useEffect(() => {
    if (canvas == null || hasStartedInitRef.current) {
      // NOTE: This means we have already started initialization.
      return
    }
    hasStartedInitRef.current = true

    void Promise.all([
      //
      createRendererEngine({ canvas }),
      fetchGLTF(MODELS_URL),
    ]).then(([engine, gltf]) => {
      const scene = gltf.loadScene()

      setEngine(engine)
      setScene(scene)
    })
  }, [canvas])

  // RESIZE ------------------------------------------------------------------

  useEffect(() => {
    if (!canvas) {
      return
    }

    const resizeSystem = new ResizeSystem({
      canvas,
      resize: ({ displaySize }) => {
        setAspect(displaySize.width / displaySize.height)
      },
    })

    resizeSystem.start()

    return () => {
      resizeSystem.stop()
    }
  }, [canvas])

  // GRID --------------------------------------------------------------------

  const grid = useMemo(() => {
    if (scene == null) {
      return []
    }

    const environment = getEnvironment(scene)
    const subject = getSubject(scene)

    return [...environment, ...subject]
  }, [scene])

  // RENDER ------------------------------------------------------------------

  useEffect(() => {
    if (!canvas || !engine) {
      return
    }

    // View

    const light = new Entity({
      components: [
        {
          kind: 'light',
          color: [255, 255, 255],
          direction: [1, 1, 1],
        },
      ],
    })

    const camera = new Entity({
      components: [
        {
          kind: 'camera',
          aspect: aspect,
          fovy: 0.6,
          near: 0.1,
          far: 1000,
        },
        {
          kind: 'transform',
          translation: getCameraTranslation(x + 0.1, y + 0.1),
          rotation: CAMERA_ANGLE,
          scale: [1, 1, 1],
        },
      ],
    })

    // Render

    let frameId: number | undefined = undefined

    const frame = () => {
      engine.render(grid, camera, light)

      frameId = requestAnimationFrame(frame)
    }

    frameId = requestAnimationFrame(frame)

    return () => {
      if (frameId) {
        cancelAnimationFrame(frameId)
      }
    }
  }, [aspect, canvas, engine, grid, x, y])

  // MINIMAP -----------------------------------------------------------------

  const [isMinimapActive, setIsMinimapActive] = useState(false)

  const handleToggleMinimap = useCallback(() => {
    setIsMinimapActive(!isMinimapActive)
  }, [isMinimapActive])

  const handleMoveCameraToMouse = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isMinimapActive) {
        return
      }

      const rect = event.currentTarget.getBoundingClientRect()

      const xPercent = (event.clientX - rect.left) / rect.width
      const yPercent = (event.clientY - rect.top) / rect.height

      setCameraTranslation([xPercent, yPercent])
    },
    [isMinimapActive],
  )

  return (
    <Fragment>
      <div className="game">
        <canvas ref={setCanvas}></canvas>
      </div>

      <div className="controls">
        <div className="minimap" onClick={handleToggleMinimap} onMouseMove={handleMoveCameraToMouse}></div>
      </div>
    </Fragment>
  )
}
