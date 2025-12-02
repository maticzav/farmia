import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { mat4, vec3, type QuatLike, type Vec2Like, type Vec3Like } from 'gl-matrix'
import { getCameraProjectionMatrix, getTransformMatrix, type Transform } from '../lib/core/component'
import { Entity } from '../lib/core/entity'
import { createRendererEngine, Renderer } from '../lib/engine/renderer'
import { fetchGLTF, getEntityByName, getEntityByNameOrThrow } from '../lib/loaders/gltf'
import { ResizeSystem } from '../lib/systems/resize'
import { lookAtRotation } from '../lib/utils'

const MODELS_URL = new URL('/models/farmia/farmia.gltf', import.meta.url)
// const MODELS_URL = new URL('/models/minifarmia/minifarmia.gltf', import.meta.url)
const TILE_SIZE = 2

const CAMERA_OFFSET = 8 * TILE_SIZE

const CAMERA_HEIGHT = 17.5

// Environment

const MAPPING = {
  '0': 'tile_grass',
  W0: 'tile_reka_edge',
  W: 'tile_reka',
  S: 'tile_soil',
  E: 'tile_soil_edge',
}
type TileKey = keyof typeof MAPPING

const GRID: TileKey[][] = [
  ['W', 'W0', '0', '0', '0'],
  ['W', 'W0', '0', '0', '0'],
  ['W', 'W0', '0', '0', '0'],
  ['W', 'W0', '0', '0', '0'],
  ['W', 'W0', '0', '0', '0'],
]

const GRID_SIZE = GRID.length
const GRID_CENTER = Math.floor(GRID_SIZE / 2)

function getEnvironment(scene: Entity[]): Entity[] {
  const entities: Entity[] = []
  const w = GRID.length
  const h = GRID[0].length

  for (let z = 0; z < h; z++) {
    for (let y = 0; y < w; y++) {
      const node = getEntityByName(scene, MAPPING[GRID[z][y]])
      if (!node) {
        continue
      }

      const model = node.getComponentOfTypeOrThrow('model')

      const transform: Transform = {
        kind: 'transform',
        translation: [
          //
          y * TILE_SIZE,
          0,
          // isActive ? 0.2 : 0,
          z * TILE_SIZE,
        ],
        rotation: [0, 0, 0, 0],
        scale: [1, 1, 1],
      }

      entities.push(new Entity({ components: [model, transform] }))
    }
  }

  return entities
}

function getPointerGrid(scene: Entity[], { pointerGroundSpace }: { pointerGroundSpace: Vec2Like }): Entity {
  const carrot = getEntityByNameOrThrow(scene, 'K3').clone()

  const transform = carrot.getComponentOfTypeOrThrow('transform')

  return carrot.removeComponentsOfType('transform').addComponent({
    kind: 'transform',
    translation: [pointerGroundSpace[0], 0, pointerGroundSpace[1]],
    rotation: transform.rotation,
    scale: transform.scale,
  })
}

// OBJECTS -------------------------------------------------------------------

function getSubject(scene: Entity[]): Entity[] {
  const subject = new Entity({
    components: [
      {
        kind: 'transform',
        translation: [0, 0, 0], //
        rotation: [0, 1, 0, 0],
        scale: [1, 1, 1],
      },
    ],
  })

  const leftHand = getEntityByNameOrThrow(scene, 'roka_leva.001').addComponent({
    kind: 'parent',
    entity: subject,
  })

  const rightHand = getEntityByNameOrThrow(scene, 'roka_desna.001').addComponent({
    kind: 'parent',
    entity: subject,
  })
  const leftFoot = getEntityByNameOrThrow(scene, 'noga_leva.001').addComponent({
    kind: 'parent',
    entity: subject,
  })
  const rightFoot = getEntityByNameOrThrow(scene, 'noga_desna.001').addComponent({
    kind: 'parent',
    entity: subject,
  })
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
    subject,
    leftHand,
    rightHand,
    leftFoot,
    rightFoot,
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

  // CAMERA ------------------------------------------------------------------

  const camera = useMemo(() => {
    const translation: Vec3Like = [
      (1 - x) * GRID_SIZE * TILE_SIZE - CAMERA_OFFSET, //
      CAMERA_HEIGHT,
      (1 - y) * GRID_SIZE * TILE_SIZE - CAMERA_OFFSET, //
    ]
    const tile: Vec3Like = [translation[0] + CAMERA_OFFSET, 0, translation[2] + CAMERA_OFFSET]

    const rotation = lookAtRotation(translation, tile)

    return { rotation, translation: translation }
  }, [x, y])

  // Controls ----------------------------------------------------------------

  const [pointerPosition, setPointerPosition] = useState<[number, number]>([0, 0])

  const handlePointerMove = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.border = '1px solid red'
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height

    setPointerPosition([x, y])
  }, [])

  /**
   * Calculates the x, z coordinates in the y=0 ground plane where
   * a ray from the camera through the mouse position intersects.
   */
  const pointerGroundSpace: Vec2Like = useMemo(() => {
    // 1. Convert mouse position [0,1] to NDC [-1,1]
    const ndcX = pointerPosition[0] * 2 - 1
    const ndcY = 1 - pointerPosition[1] * 2 // flip Y (screen Y down, NDC Y up)

    // 2. Create near and far points in clip/NDC space
    const nearPoint: Vec3Like = [ndcX, ndcY, 0]
    const farPoint: Vec3Like = [ndcX, ndcY, 1]

    // 3. Build inverse view-projection matrix
    const projectionMatrix = getCameraProjectionMatrix({
      kind: 'camera',
      aspect: aspect,
      fovy: 0.6,
      near: 0.1,
      far: 1000,
    })

    const cameraTransformMatrix = getTransformMatrix({
      kind: 'transform',
      translation: camera.translation,
      rotation: camera.rotation,
      scale: [1, 1, 1],
    })

    // View matrix is inverse of camera transform (world → camera)
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const viewMatrix = mat4.invert(mat4.create(), cameraTransformMatrix)!
    const viewProjection = mat4.multiply(mat4.create(), projectionMatrix, viewMatrix)
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const invViewProjection = mat4.invert(mat4.create(), viewProjection)!

    // 4. Unproject near and far points to world space
    const nearWorld = vec3.transformMat4(vec3.create(), nearPoint, invViewProjection)
    const farWorld = vec3.transformMat4(vec3.create(), farPoint, invViewProjection)

    // 5. Calculate ray origin and direction in world space
    const rayOrigin = nearWorld
    const rayDirection = vec3.subtract(vec3.create(), farWorld, nearWorld)

    // 6. Intersect with y=0 plane: t = -rayOrigin.y / rayDirection.y
    const t = -rayOrigin[1] / rayDirection[1]

    // 7. Calculate intersection point
    const intersectionX = rayOrigin[0] + t * rayDirection[0]
    const intersectionZ = rayOrigin[2] + t * rayDirection[2]

    return [intersectionX, intersectionZ]
  }, [pointerPosition, camera, aspect])

  console.log(pointerPosition, pointerGroundSpace)

  // GRID --------------------------------------------------------------------

  const environment = useMemo(() => {
    if (scene == null) {
      return []
    }

    const subject = getSubject(scene)
    const environment = getEnvironment(scene)

    return [...environment, ...subject]
  }, [scene])

  const grid = useMemo(() => {
    if (scene == null) {
      return []
    }

    const pointerGrid = getPointerGrid(scene, { pointerGroundSpace })

    return [...environment, pointerGrid]
  }, [environment, pointerGroundSpace, scene])

  // RENDER ------------------------------------------------------------------

  useEffect(() => {
    if (!canvas || !engine) {
      return
    }

    // View

    const eLight = new Entity({
      components: [
        {
          kind: 'light',
          color: [255, 255, 255],
          direction: [-1, 1, -1],
        },
      ],
    })

    //

    const eCamera = new Entity({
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
          translation: camera.translation,
          rotation: camera.rotation,
          scale: [1, 1, 1],
        },
      ],
    })

    // Render

    let frameId: number | undefined = undefined

    const frame = () => {
      engine.render(grid, eCamera, eLight)

      frameId = requestAnimationFrame(frame)
    }

    frameId = requestAnimationFrame(frame)

    return () => {
      if (frameId) {
        cancelAnimationFrame(frameId)
      }
    }
  }, [aspect, canvas, engine, grid, camera])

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
      <div className="game" onMouseMove={handlePointerMove}>
        <canvas ref={setCanvas}></canvas>
      </div>

      <div className="controls">
        <div className="minimap" onClick={handleToggleMinimap} onMouseMove={handleMoveCameraToMouse}></div>
      </div>
    </Fragment>
  )
}
