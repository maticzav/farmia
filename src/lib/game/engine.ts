import { Entity } from '../core/entity'
import { ForceMap } from '../collections/forcemap'
import type { Grid, Tile } from './types'
import { BASIC_LAYOUT } from './layouts'
import type { Renderer } from '../engine/renderer'
import { mat4, vec3, type QuatLike, type Vec2Like, type Vec3Like } from 'gl-matrix'
import { getCameraProjectionMatrix, getTransformMatrix } from '../core/component'
import { ExhaustiveSwitchCheck } from '../types'
import { lookAtRotation } from '../utils'
import { getGridDimensions } from './utils'

const TILE_SIZE = 2

const CAMERA_OFFSET = 8 * TILE_SIZE

const CAMERA_HEIGHT = 17.5

const UP: Vec3Like = [0, 1, 0]

export class GameEngine {
  private _renderer: Renderer

  /**
   * Contains loaded scene entities from the gltf file.
   */
  private _assets = new ForceMap<string, Entity>()

  private _pointer: Vec2Like | null

  /**
   * Translation of the camera in the
   */
  private _cTranslation: Vec3Like
  private _cRotation: QuatLike
  private _cAspect: number

  /**
   * Repesents the state of the game.
   */
  private _grid: Grid

  /**
   * The number of coins collected.
   */
  private _coins = 0

  /**
   * The ID of the current frame.
   */
  private _frameId: number | undefined = undefined

  private _epoch: number

  constructor({ assets, renderer }: { assets: ForceMap<string, Entity>; renderer: Renderer }) {
    this._assets = assets
    this._renderer = renderer

    this._grid = BASIC_LAYOUT
    this._coins = 0

    this._pointer = null

    const [width, height] = getGridDimensions(this._grid, TILE_SIZE)

    this._cTranslation = [width / 2 + CAMERA_OFFSET, CAMERA_HEIGHT, height / 2 + CAMERA_OFFSET]
    this._cRotation = lookAtRotation(
      //
      [CAMERA_OFFSET, CAMERA_HEIGHT, CAMERA_OFFSET],
      [0, 0, 0],
      UP,
    )

    this._cAspect = width / height

    this._epoch = performance.now()
  }

  /**
   * Starts the game loop.
   * @returns A function to stop the game.
   */
  public start(): () => void {
    console.log('start')

    this._frameId = requestAnimationFrame(this.tick.bind(this))

    return () => {
      if (this._frameId) {
        cancelAnimationFrame(this._frameId)
      }
    }
  }

  private tick() {
    const now = performance.now()
    const delta = now - this._epoch

    const eLight = new Entity({
      components: [
        {
          kind: 'light',
          color: [255, 255, 255],
          direction: [1, 1, 1],
        },
      ],
    })

    //

    const eCamera = new Entity({
      components: [
        {
          kind: 'camera',
          aspect: this._cAspect,
          fovy: 0.6,
          near: 0.1,
          far: 1000,
        },
        {
          kind: 'transform',
          translation: this._cTranslation,
          rotation: this._cRotation,
          scale: [1, 1, 1],
        },
      ],
    })

    const ePointer = this._getPointer()
    const eSubject = this._getSubject()
    const eEnvironment = this._getEnvironmentEntities()

    const entities = [
      //

      ...eSubject,
      ...eEnvironment,
    ]

    if (ePointer) {
      entities.push(ePointer)
    }

    // console.log(entities)

    this._renderer.render(entities, eCamera, eLight)

    this._frameId = requestAnimationFrame(this.tick.bind(this))
  }

  // Update ------------------------------------------------------------------

  /**
   * Calculates the x, z coordinates in the y=0 ground plane where
   * a ray from the camera through the mouse position intersects.
   */
  public handlePointerMove([x, y]: [number, number]): void {
    // 1. Convert mouse position [0,1] to NDC [-1,1]
    const ndcX = x * 2 - 1
    const ndcY = 1 - y * 2 // flip Y (screen Y down, NDC Y up)

    // 2. Create near and far points in clip/NDC space
    const nearPoint: Vec3Like = [ndcX, ndcY, 0]
    const farPoint: Vec3Like = [ndcX, ndcY, 1]

    // 3. Build inverse view-projection matrix
    const projectionMatrix = getCameraProjectionMatrix({
      kind: 'camera',
      aspect: this._cAspect,
      fovy: 0.6,
      near: 0.1,
      far: 1000,
    })

    const cameraTransformMatrix = getTransformMatrix({
      kind: 'transform',
      translation: this._cTranslation,
      rotation: this._cRotation,
      scale: [1, 1, 1],
    })

    // View matrix is inverse of camera transform (world → camera)

    const viewMatrix = mat4.invert(mat4.create(), cameraTransformMatrix)
    if (!viewMatrix) {
      return
    }

    const viewProjection = mat4.multiply(mat4.create(), projectionMatrix, viewMatrix)
    const invViewProjection = mat4.invert(mat4.create(), viewProjection)
    if (!invViewProjection) {
      return
    }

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

    this._pointer = [intersectionX, intersectionZ]
  }

  public handlePointerDown(): void {
    if (!this._pointer) {
      return
    }

    const [x, z] = this._pointer

    const [xidx, zidx] = this._getTileIndexForPosition([x, 0, z])

    this._grid[zidx][xidx] = { kind: 'water' }
  }

  public handlePointerExit(): void {
    this._pointer = null
  }

  public handleKeyPress(key: string) {
    return
  }

  public handleAspectChange(aspect: number) {
    this._cAspect = aspect
  }

  public handleMoveCameraToMouse([x, y]: [number, number]) {
    const [width, height] = getGridDimensions(this._grid, TILE_SIZE)

    const transX = x * width + 10
    const transZ = y * height + 10

    this._cTranslation = [transX, CAMERA_HEIGHT, transZ]

    console.log(`[${x}, ${y}] -> [${transX}, ${transZ}]`)
  }

  // Utilities ---------------------------------------------------------------

  private _getPointer(): Entity | undefined {
    if (!this._pointer) {
      return undefined
    }

    const [x, z] = this._pointer

    const carrot = this._assets.getOrThrow('K3').clone()

    const transform = carrot.getComponentOfTypeOrThrow('transform')

    return carrot.removeComponentsOfType('transform').addComponent({
      kind: 'transform',
      translation: [x, 0, z],

      rotation: transform.rotation,
      scale: transform.scale,
    })
  }

  private _getSubject() {
    const [width, height] = getGridDimensions(this._grid, TILE_SIZE)

    const subject = new Entity({
      components: [
        {
          kind: 'transform',
          translation: [width / 2, 0, height / 2], //
          rotation: [0, 1, 0, 0],
          scale: [0.5, 0.5, 0.5],
        },
      ],
    })

    const leftHand = this._assets.getOrThrow('roka_leva.001')
    const rightHand = this._assets.getOrThrow('roka_desna.001')
    const leftFoot = this._assets.getOrThrow('noga_leva.001')
    const rightFoot = this._assets.getOrThrow('noga_desna.001')
    const body = this._assets.getOrThrow('trup.001')
    const head = this._assets.getOrThrow('glava.001')

    const entities: Entity[] = [
      //
      subject,
    ]
    const children = [leftHand, rightHand, leftFoot, rightFoot, body, head]

    for (const child of children) {
      child.addComponent({ kind: 'parent', entity: subject })
      entities.push(child)
    }

    return entities
  }

  private _getEnvironmentEntities() {
    // NOTE: We assume the grid is a rectangle.
    const height = this._grid.length
    const width = this._grid[0].length

    const environment: Entity[] = []

    // NOTE: World coordinate system is right-handed y-up.
    for (let z = 0; z < height; z++) {
      for (let x = 0; x < width; x++) {
        const def = this._grid[z][x]

        // NOTE: We move the origin to the top-left corner of the grid.

        const position = this._getPositionForTile(x, z)

        // TODO: Respect the orientation of the tile!

        let entity: Entity

        switch (def.kind) {
          case 'grass':
            // NOTE: Grass is either surrounded by grass or it has water on one side.
            entity = this._assets.getOrThrow('tile_grass').clone()

            break
          case 'water':
            entity = this._assets.getOrThrow('tile_reka').clone()

            break
          case 'soil':
            entity = this._assets.getOrThrow('tile_soil').clone()

            break
          case 'house':
            entity = this._assets.getOrThrow('tile_grass').clone()

            break
          default:
            throw new ExhaustiveSwitchCheck(def)
        }

        const transform = entity.getComponentOfTypeOrThrow('transform')

        entity.removeComponentsOfType('transform').addComponent({
          kind: 'transform',
          translation: position,
          rotation: transform.rotation,
          scale: transform.scale,
        })

        // const tile = new Entity({
        //   components: [
        //     {
        //       kind: 'transform',
        //       translation: [transX, 0, transZ],
        //       rotation: [0, 0, 0, 0],
        //       scale: [1, 1, 1],
        //     },
        //   ],
        // })

        // for (const entity of entities) {
        //   tile.addComponent({ kind: 'parent', entity })
        // }

        environment.push(entity)
      }
    }

    return environment
  }

  private _getPositionForTile(xidx: number, zidx: number): Vec3Like {
    const transX = xidx * TILE_SIZE
    const transZ = zidx * TILE_SIZE

    return [transX, 0, transZ]
  }

  private _getTileIndexForPosition(position: Vec3Like): [number, number] {
    // NOTEL W
    const xidx = Math.floor((position[0] + 0.5 * TILE_SIZE) / TILE_SIZE)
    const zidx = Math.floor((position[2] + 0.5 * TILE_SIZE) / TILE_SIZE)

    return [xidx, zidx]
  }
}
