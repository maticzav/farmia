import { mat4, quat, vec3, type QuatLike, type Vec3Like } from 'gl-matrix'

import { astar, type Point } from '../algorithms/astar'
import { ForceMap } from '../collections/forcemap'
import { getCameraProjectionMatrix, getTransformMatrix, type Camera, type Transform } from '../core/component'
import { Entity } from '../core/entity'
import { getEntityDescendants } from '../core/scene'
import { UP, type Renderer } from '../engine/renderer'
import { argmax, conv } from '../math/img'
import { ExhaustiveSwitchCheck } from '../types'
import { eulerToQuat, lookAtRotation } from '../utils'
import { SEED_ASSETS_MAP } from './assets'
import {
  DAY_CYCLE_DURATION,
  DEFAULT_PLAYER,
  GROWTH_TIMES,
  GTU_TO_SECONDS,
  PLANT_COIN_VALUES,
  SEED_PRICE,
} from './constants'
import { parseGrid, type Grid, type Plant, type Seed, type Tile } from './grid'
import { blenderToWorldTranslation } from './utils'

const DEBUG = false

const TILE_SIZE = 2
const MAX_INTERACTION_DISTANCE = 5

const BASIC_LAYOUT = `
________________________________________________________
________________________________________________________
________________________________________________________
________________________________________________________
________________________________________________________
________________________________________________________
________________________________________________________
________________________________________________________
________________________________________________________
________________________________________________________
__________________HHHHHFFFFFFFFFFFFFFF__________________
__________________HHHHH______________F__________________
__________________HHHHH__S_S_S_S_S_S_F__________________
__________________HHHHH__S_S_S_S_S_S_F__________________
__________________F______S_S_S_S_S_S_F__________________
__________________F______S_S_S_S_S_S_F__________________
__________________F______S_S_S_S_S_S_F__________________
__________________F__X___S_S_S_S_S_S_F__________________
__________________F______S_S_S_S_S_S_F__________________
__________________F______S_S_S_S_S_S_F__________________
__________________F__________________F__________________
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW
`
const PANNING_BOUNDS_X = [55, 85]
const PANNING_BOUNDS_Z = [55, 65]

const CAMERA_CONFIG = { angle: 45, height: 1, scale: 30 }

/**
 * Number of pixels from the edge of the screen to consider that the user is moving the camera around.
 */
const EDGE_THRESHOLD = 0.15

const CAMERA_FOVY = 0.5
const CAMERA_NEAR = 0.1
const CAMERA_FAR = 1000

const WALK_SPEED = 0.008

const CAMERA_SPEED = 0.005 * TILE_SIZE

//

// Observers -----------------------------------------------------------------

type GameEvent = 'player_changed' | 'hud_changed' | 'tick'

type Listener = (event: GameEvent) => void

/**
 * A map of seed types to the number of seeds in the inventory.
 *
 * @description This can be used anything indexed by a seed type.
 */
export type Inventory = Record<Seed, number>

export interface Player {
  /**
   * The number of seeds in the inventory.
   */
  seeds: Inventory

  /**
   * The number of coins the player has.
   */
  coins: number
}

export interface HUD {
  activeSeed: Seed
}

//

export class GameEngine {
  /**
   * The renderer instance.
   */
  private _renderer: Renderer

  private _subject: Entity[]
  private _environment: Entity[]
  private _light: Entity
  private _camera: Entity

  /**
   * Contains loaded scene entities from the gltf file.
   */
  private _assets = new ForceMap<string, Entity>()

  private _pointer: Vec3Like | null

  /**
   * Translation of the camera in the
   */
  private _cTranslation: Vec3Like
  private _cConfig: CameraConfig
  private _cCamera: Camera

  /**
   * Repesents the state of the game.
   */
  private _grid: Grid

  /**
   * The number of coins collected.
   */
  private _player: Player

  private _hud: HUD

  /**
   * The ID of the current frame.
   */
  private _frameId: number | undefined = undefined

  private _epoch: number
  private _lastFrameTime: number

  private _wTranslation: Vec3Like
  private _wPath: Point[]
  private _wRotation: QuatLike

  private _keys: Record<string, boolean>
  private _panning: [number, number] | null

  private _subscribers: Record<GameEvent, Set<Listener>>

  constructor({ assets, renderer, aspect }: { assets: ForceMap<string, Entity>; renderer: Renderer; aspect: number }) {
    this._assets = assets
    this._renderer = renderer

    // Subscribers

    this._subscribers = {
      player_changed: new Set(),
      hud_changed: new Set(),
      tick: new Set(),
    }

    // Layout

    const { grid, player } = parseGrid(BASIC_LAYOUT, { tileSize: TILE_SIZE })

    this._grid = grid

    // Interaction

    this._pointer = null
    this._keys = {}
    this._panning = null

    // Time

    this._epoch = Date.now()
    this._lastFrameTime = this._epoch

    // Player

    if (!player) {
      throw new Error('Player not found')
    }

    this._wTranslation = player
    this._wPath = []
    this._wRotation = [0, 0, 0, 0]

    this._player = DEFAULT_PLAYER

    this._hud = {
      activeSeed: 'carrot',
    }

    // Camera

    this._cCamera = {
      kind: 'camera',
      aspect: aspect,
      fovy: CAMERA_FOVY,
      near: CAMERA_NEAR,
      far: CAMERA_FAR,
    }

    this._cConfig = getCameraConfig(CAMERA_CONFIG)
    this._cTranslation = vec3.add(vec3.create(), this._wTranslation, this._cConfig.offset)

    // Scene

    this._subject = getSubjectEntities(
      {
        translation: this._wTranslation,
        rotation: this._wRotation,
      },
      { assets: this._assets, time: this.getTime(), cursor: eulerToQuat({ yaw: 0 }) },
    )

    this._environment = getGridEntities({ grid: this._grid }, { assets: this._assets })

    const light = new Entity({
      components: [
        {
          kind: 'light',
          color: [255, 200, 200],
          resolution: [4 * 1024, 4 * 1024],
        },
        { kind: 'camera', aspect: 0, near: 0, far: 0, fovy: 0 },
        {
          kind: 'transform',
          translation: [40, 100, 40], // Position high above the scene
          rotation: lookAtRotation([40, 100, 40], [0, 0, 0], UP), // Look at scene center
          scale: [1, 1, 1],
        },
      ],
    })

    this._light = light

    const camera = new Entity({
      components: [
        this._cCamera,
        {
          kind: 'transform',
          translation: this._cTranslation,
          rotation: this._cConfig.rotation,
          scale: [1, 1, 1],
        },
      ],
    })

    this._camera = camera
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
    const t = this.getTime()
    const delta = t - this._lastFrameTime

    if (t % 5 === 0) {
      this.emit('tick')
    }

    // Day/Night Cycle --------------------------------------------------------

    const { position: sunPosition, color: sunColor } = getSunState(t)

    const lightComponent = this._light.getComponentOfTypeOrThrow('light')
    const lightTransform = this._light.getComponentOfTypeOrThrow('transform')

    lightComponent.color = sunColor
    lightTransform.translation = sunPosition
    lightTransform.rotation = lookAtRotation(sunPosition, SCENE_CENTER, UP)

    const isDay = t % DAY_CYCLE_DURATION < DAY_CYCLE_DURATION / 2

    // Update ----------------------------------------------------------------

    if (this._wPath.length > 0) {
      const [xidx, zidx] = this._wPath[0]
      const currentTarget = this._grid.getPositionForTile([xidx, zidx])

      const move = WALK_SPEED * delta
      const distance = vec3.distance(this._wTranslation, currentTarget)

      vec3.lerp(this._wTranslation, this._wTranslation, currentTarget, move)
      this._wRotation = lookAtRotation(this._wTranslation, currentTarget, UP)

      if (distance <= move) {
        this._wPath.shift()
      }
    }

    const animationTime = this._wPath.length > 0 ? (t / 1000) * 10 : 0
    let cursor: QuatLike = eulerToQuat({ yaw: 45 })
    if (this._pointer) {
      cursor = lookAtRotation(this._pointer, this._wTranslation, UP)
    }

    this._subject = getSubjectEntities(
      {
        translation: this._wTranslation,
        rotation: this._wRotation,
      },
      { assets: this._assets, time: animationTime, cursor },
    )

    if (this._panning) {
      const [dx, dz] = this._panning
      const [tx, , tz] = this._cTranslation

      const _x = tx + dx * CAMERA_SPEED * delta
      const _z = tz + dz * CAMERA_SPEED * delta

      const MAX_X = PANNING_BOUNDS_X[1]
      const MIN_X = PANNING_BOUNDS_X[0]
      const MAX_Z = PANNING_BOUNDS_Z[1]
      const MIN_Z = PANNING_BOUNDS_Z[0]

      this._cTranslation[0] = Math.max(MIN_X, Math.min(_x, MAX_X))
      this._cTranslation[2] = Math.max(MIN_Z, Math.min(_z, MAX_Z))
    }

    // Time

    if (isDay) {
      this._grid.walk((tile) => {
        if (tile.kind === 'soil' && tile.plant) {
          tile.plant.remainingGrowthUnits -= delta * GTU_TO_SECONDS

          if (tile.plant.remainingGrowthUnits <= 0) {
            const plant = tile.plant

            switch (plant.state.ripeness) {
              case 'seed':
                plant.state.ripeness = 'sprout'
                plant.remainingGrowthUnits = GROWTH_TIMES[plant.state.seed].sprout
                break
              case 'sprout':
                plant.state.ripeness = 'grown'
                plant.remainingGrowthUnits = GROWTH_TIMES[plant.state.seed].grown
                break
              case 'grown':
                plant.state.ripeness = 'rotten'
                plant.remainingGrowthUnits = GROWTH_TIMES[plant.state.seed].rotten
                break
              case 'rotten':
                tile.plant = null
                break
              default:
                throw new ExhaustiveSwitchCheck(plant.state.ripeness)
            }

            this._environment = getGridEntities({ grid: this._grid }, { assets: this._assets })
          }
        }
      })
    }

    // Render ----------------------------------------------------------------

    const scene = [
      //
      ...this._environment,
      ...this._subject,
      this._light,
      this._camera,
    ]

    if (DEBUG && this._pointer) {
      const carrot = getPlantEntities({ seed: 'carrot', ripeness: 'grown' }, { assets: this._assets })
      const pointer = new Entity({
        components: [
          {
            kind: 'transform',
            translation: this._pointer,
            rotation: [0, 0, 0, 0],
            scale: [1, 1, 1],
          },
        ],
      })

      for (const child of carrot) {
        child.removeComponentsOfType('parent').addComponent({ kind: 'parent', entity: pointer })
      }

      scene.push(pointer, ...carrot)
    }

    this._renderer.render(scene, this._camera, this._light)

    // Cleanup ---------------------------------------------------------------

    this._lastFrameTime = t

    // Next Frame

    this._frameId = requestAnimationFrame(this.tick.bind(this))
  }

  // Update ------------------------------------------------------------------

  /**
   * Calculates the x, z coordinates in the y=0 ground plane where
   * a ray from the camera through the mouse position intersects.
   */
  public handlePointerMove([x, y]: [number, number]): void {
    // NOTE: We check whether we are panning the camera around.
    const isPanningLeft = x < EDGE_THRESHOLD
    const isPanningRight = x > 1 - EDGE_THRESHOLD
    const isPanningTop = y < EDGE_THRESHOLD
    const isPanningBottom = y > 1 - EDGE_THRESHOLD

    if (isPanningLeft || isPanningRight || isPanningTop || isPanningBottom) {
      const pan: [number, number] = [0, 0]
      if (isPanningLeft) {
        pan[0] = -1
      } else if (isPanningRight) {
        pan[0] = 1
      }
      if (isPanningTop) {
        pan[1] = -1
      } else if (isPanningBottom) {
        pan[1] = 1
      }

      this._panning = pan
      return
    }

    this._panning = null

    // POINTER ----------------------------------------------------------------

    // NOTE: First we calculate inverse view-projection matrix.
    const cameraProjectionMatrix = getCameraProjectionMatrix(this._cCamera)
    const cameraTransformMatrix = getTransformMatrix({
      kind: 'transform',
      translation: this._cTranslation,
      rotation: this._cConfig.rotation,
      scale: [1, 1, 1],
    })

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const cameraViewMatrix = mat4.invert(mat4.create(), cameraTransformMatrix)!

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const invViewProjection = mat4.invert(
      mat4.create(),
      mat4.multiply(mat4.create(), cameraProjectionMatrix, cameraViewMatrix),
    )!

    // NOTE: Next we calculate projection through near and far points in NDC space.
    const ndcX = x * 2 - 1
    const ndcY = 1 - y * 2 // flip Y (screen Y down, NDC Y up)

    const nearPoint: Vec3Like = [ndcX, ndcY, 0]
    const farPoint: Vec3Like = [ndcX, ndcY, 1]

    const nearWorld = vec3.transformMat4(vec3.create(), nearPoint, invViewProjection)
    const farWorld = vec3.transformMat4(vec3.create(), farPoint, invViewProjection)

    const rayOrigin = nearWorld
    const rayDirection = vec3.subtract(vec3.create(), farWorld, nearWorld)

    // NOTE: Finally we intersect with y=0 plane to get the intersection point.
    // origin + t * direction = 0
    // t = -origin.y / direction.y
    const t = -rayOrigin[1] / rayDirection[1]

    const rx = rayOrigin[0] + t * rayDirection[0]
    const rz = rayOrigin[2] + t * rayDirection[2]

    this._pointer = [rx, 0, rz]
  }

  public handlePointerDown(): void {
    if (!this._pointer) {
      return
    }

    const [x, , z] = this._pointer

    const [xidx, zidx] = this._grid.getTileIndexForPosition([x, 0, z])

    const tile = this._grid.get(xidx, zidx)

    if (tile) {
      switch (tile.kind) {
        case 'grass': {
          const [wx, wz] = this._grid.getTileIndexForPosition(this._wTranslation)

          const path = astar({
            grid: this._grid.toArray(),
            start: [wx, wz],
            goal: [xidx, zidx],
            isWalkable: (tile) => tile.kind === 'grass' && !tile.fence,
          })

          console.log('path', path)

          let grid = ''
          let gridZ = 0

          this._grid.walk((tile, x, z) => {
            if (z !== gridZ) {
              grid += '\n'
              gridZ = z
            }

            if (path.path.some(([px, pz]) => px === x && pz === z)) {
              grid += 'X'
            } else {
              switch (tile.kind) {
                case 'grass':
                  grid += tile.fence ? '|' : '_'
                  break
                case 'water':
                  grid += 'W'
                  break
                case 'house':
                  grid += 'H'
                  break
                case 'soil':
                  grid += '~'
                  break
                default:
              }
            }
          })

          console.log(grid)

          if (path.found) {
            this._wPath = path.path
          }

          break
        }
        case 'water':
          // NOTE: The worker cannot walk on water.
          break

        case 'house':
          break

        case 'soil': {
          const [wx, wz] = this._grid.getTileIndexForPosition(this._wTranslation)
          const tileDistance = Math.abs(xidx - wx) + Math.abs(zidx - wz)

          if (tileDistance > MAX_INTERACTION_DISTANCE) {
            break
          }

          if (tile.plant) {
            switch (tile.plant.state.ripeness) {
              case 'grown': {
                const coins = PLANT_COIN_VALUES[tile.plant.state.seed]
                this._player = {
                  ...this._player,
                  coins: this._player.coins + coins,
                }
                this.emit('player_changed')
                tile.plant = null
                break
              }

              case 'rotten': {
                tile.plant = null
                break
              }

              case 'seed':
              case 'sprout':
                break

              default:
                throw new ExhaustiveSwitchCheck(tile.plant.state.ripeness)
            }
          } else {
            const seed = this._hud.activeSeed
            if (this._player.seeds[seed] === 0) {
              break
            }

            this._player = {
              ...this._player,
              seeds: {
                ...this._player.seeds,
                [seed]: this._player.seeds[seed] - 1,
              },
            }

            tile.plant = {
              state: { seed, ripeness: 'seed' },
              remainingGrowthUnits: GROWTH_TIMES[seed].seed,
            }

            this.emit('player_changed')
          }

          this._environment = getGridEntities({ grid: this._grid }, { assets: this._assets })
          break
        }
        default:
          throw new ExhaustiveSwitchCheck(tile)
      }
    }
  }

  public handlePointerExit(): void {
    this._pointer = null
    this._panning = null
  }

  public handleKeyUp(e: KeyboardEvent) {
    this._keys[e.key] = false
  }

  public handleKeyDown(e: KeyboardEvent) {
    this._keys[e.key] = true
  }

  public handleAspectChange(aspect: number) {
    this._cCamera.aspect = aspect
  }

  public setCameraPosition([x, y]: [number, number]) {
    this._cTranslation = vec3.add(
      //
      this._cTranslation,
      this._grid.getPositionForRelative(x, y),
      this._cConfig.offset,
    )
  }

  public setCameraConfig(props: { angle: number; height: number; scale: number }) {
    const config = getCameraConfig(props)
    const translation = vec3.negate(this._cTranslation, this._cConfig.offset)

    this._cConfig = config
    this._cTranslation = vec3.add(vec3.create(), translation, this._cConfig.offset)
  }

  // Observers ---------------------------------------------------------------

  public subscribe(event: GameEvent, callback: Listener): () => void {
    this._subscribers[event].add(callback)

    return () => {
      this._subscribers[event].delete(callback)
    }
  }

  private emit(event: GameEvent) {
    this._subscribers[event].forEach((callback) => callback(event))
  }

  public getPlayer(): Player {
    return this._player
  }

  public getHUD(): HUD {
    return this._hud
  }

  /**
   * Returns the current game time in milliseconds.
   */
  public getTime(): number {
    const now = Date.now()

    return now - this._epoch
  }

  // Actions -----------------------------------------------------------------

  /**
   * Purchases a seed.
   * @param seed The seed to purchase.
   * @returns True if the seed was purchased, false otherwise.
   */
  public purchase(seed: Seed): boolean {
    const cost = SEED_PRICE[seed]
    if (this._player.coins < cost) {
      return false
    }

    this._player = {
      ...this._player,
      coins: this._player.coins - cost,
      seeds: {
        ...this._player.seeds,
        [seed]: this._player.seeds[seed] + 1,
      },
    }

    this.emit('player_changed')

    this._hud = {
      ...this._hud,
      activeSeed: seed,
    }

    this.emit('hud_changed')

    return true
  }

  public selectActiveSeed(seed: Seed) {
    this._hud = {
      ...this._hud,
      activeSeed: seed,
    }

    this.emit('hud_changed')
  }
}

// Entities ------------------------------------------------------------------

const SUBJECT_INITIAL_TRANSFORM: Transform = {
  kind: 'transform',
  rotation: [0, 0, 0, 0],
  translation: blenderToWorldTranslation([-10.585, -10.577, 0]),
  scale: [1, 1, 1],
}

function getSubjectEntities(
  { translation, rotation }: { translation: Vec3Like; rotation: QuatLike },
  { assets, time, cursor }: { assets: ForceMap<string, Entity>; time: number; cursor: QuatLike },
): Entity[] {
  const scale = 1

  const subject = new Entity({
    components: [
      {
        kind: 'transform',
        translation,
        rotation,
        scale: [scale, scale, scale],
      },
    ],
  })

  const entities: Entity[] = [
    //
    subject,
  ]

  const body = assets.getOrThrow('trup.001').clone()
  const head = assets.getOrThrow('glava.001').clone()

  const leftHand = assets.getOrThrow('roka_leva.001').clone()
  const rightHand = assets.getOrThrow('roka_desna.001').clone()
  const leftFoot = assets.getOrThrow('noga_leva.001').clone()
  const rightFoot = assets.getOrThrow('noga_desna.001').clone()

  const legSwingAngle = Math.sin(time) * 25
  const armSwingAngle = Math.sin(time) * 10

  // Apply swing rotations (opposite arms/legs move together)
  const leftHandSwing = eulerToQuat({ pitch: armSwingAngle })
  const rightHandSwing = eulerToQuat({ pitch: -armSwingAngle })
  const leftFootSwing = eulerToQuat({ pitch: -legSwingAngle })
  const rightFootSwing = eulerToQuat({ pitch: legSwingAngle })

  const limbSwings = new Map<Entity, QuatLike>([
    [leftHand, leftHandSwing],
    [rightHand, rightHandSwing],
    [leftFoot, leftFootSwing],
    [rightFoot, rightFootSwing],
  ])

  const children = [leftHand, rightHand, leftFoot, rightFoot, body, head]

  for (const child of children) {
    const transform = child.getComponentOfTypeOrThrow('transform')
    transform.translation = vec3.subtract(
      //
      vec3.create(),
      transform.translation,
      SUBJECT_INITIAL_TRANSFORM.translation,
    )

    const swing = limbSwings.get(child)
    if (swing) {
      transform.rotation = quat.multiply(quat.create(), transform.rotation, swing)
    }

    child.addComponent({ kind: 'parent', entity: subject })
    entities.push(child)
  }

  head.getComponentOfTypeOrThrow('transform').rotation = quat.multiply(
    //
    quat.create(),
    quat.invert(quat.create(), rotation),
    cursor,
  )

  return entities
}

function getPlantEntities(plant: Plant, { assets }: { assets: ForceMap<string, Entity> }): Entity[] {
  const definition = SEED_ASSETS_MAP[plant.seed][plant.ripeness]
  const asset = assets.getOrThrow(definition).clone()
  const children = getEntityDescendants(asset).map((c) => c.clone())

  const transform = asset.getComponentOfTypeOrThrow('transform')

  const entity = asset.removeComponentsOfType('transform').addComponent({
    kind: 'transform',
    translation: [0, transform.translation[1], 0],
    rotation: transform.rotation,
    scale: transform.scale,
  })

  for (const child of children) {
    child.removeComponentsOfType('parent').addComponent({ kind: 'parent', entity })
  }

  return [entity, ...children]
}

const HOUSE_INITIAL_TRANSFORM: Transform = {
  kind: 'transform',
  rotation: lookAtRotation([0, 0, 0], [0, 0, 1], UP),
  translation: blenderToWorldTranslation([-21.875, -5.6475, -0.1]),
  scale: [1, 1, 1],
}

function getHouseEntities(
  { translation }: { translation: Vec3Like },
  { assets }: { assets: ForceMap<string, Entity> },
): Entity[] {
  const house = new Entity({
    components: [
      {
        kind: 'transform',
        translation,
        rotation: HOUSE_INITIAL_TRANSFORM.rotation,
        scale: [1, 1, 1],
      },
    ],
  })

  const entities: Entity[] = [
    //
    house,
  ]

  const chimney = assets.getOrThrow('dimnik.001').clone()
  const roof = assets.getOrThrow('streha.001').clone()

  const children = [chimney, roof]

  for (const child of children) {
    const transform = child.getComponentOfTypeOrThrow('transform')

    transform.translation = vec3.subtract(
      //
      vec3.create(),
      transform.translation,
      HOUSE_INITIAL_TRANSFORM.translation,
    )

    child.addComponent({ kind: 'parent', entity: house })
    entities.push(child)
  }

  return entities
}

const CORNER_KERNEL = [1, 1]
const EDGE_KERNEL = [1, 0, 1]

function getFenceEntities(
  {
    neighbors,
  }: {
    /**
     * Neighbors of the fence in the order: top, right, bottom, left.
     */
    neighbors: (Tile | undefined)[]
  },
  { assets }: { assets: ForceMap<string, Entity> },
): Entity[] {
  const img = neighbors.map((n) => (n?.kind === 'grass' && n.fence ? 1 : 0))
  const padimg = [...img, ...img]

  const [cornerIdx, cornerVal] = argmax(conv(padimg, CORNER_KERNEL))
  const [edgeIdx, edgeVal] = argmax(conv(padimg, EDGE_KERNEL))

  let asset = 'fence_edge'
  let angle = ((edgeIdx + 1) % 2) * 90

  if (cornerVal > edgeVal) {
    asset = 'fence_corner'
    angle = (cornerIdx + 1) * 90
  }

  const fence = assets
    .getOrThrow(asset)
    .clone()
    .removeComponentsOfType('transform')
    .addComponent({
      kind: 'transform',
      translation: [0, 0, 0],
      rotation: eulerToQuat({ yaw: angle }),
      scale: [1, 1, 1],
    })

  return [fence]
}

const GROUND_KERNEL = [0, 0, 1, 0]

function getWaterEntities(
  { neighbors, position }: { neighbors: (Tile | undefined)[]; position: Vec3Like },
  { assets }: { assets: ForceMap<string, Entity> },
): Entity {
  const img = neighbors.map((n) => (n?.kind === 'grass' ? 1 : 0))
  const padimg = [...img, ...img]
  const [idx, val] = argmax(conv(padimg, GROUND_KERNEL))

  let asset = 'tile_reka'
  let angle = (position[0] + (position[2] % 3)) * 90

  if (val > 0) {
    asset = 'tile_reka_edge'
    angle = idx * 90
  }

  const water = assets
    .getOrThrow(asset)
    .clone()
    .removeComponentsOfType('transform')
    .addComponent({
      kind: 'transform',
      translation: [0, 0, 0],
      rotation: eulerToQuat({ yaw: angle }),
      scale: [1, 1, 1],
    })

  return water
}

const SOIL_CORNER_KERNEL = [0, 1, 0]
const SOIL_EDGE_KERNEL = [1, 0, 1]

function getSoilEntities(
  { neighbors }: { neighbors: (Tile | undefined)[] },
  { assets }: { assets: ForceMap<string, Entity> },
): Entity {
  const img = neighbors.map((n) => (n?.kind === 'soil' ? 1 : 0))
  const padimg = [...img, ...img]
  const [edgeIdx, edgeVal] = argmax(conv(padimg, SOIL_EDGE_KERNEL))
  const [cornerIdx] = argmax(conv(padimg, SOIL_CORNER_KERNEL))

  let asset = 'tile_soil_edge'
  let angle = cornerIdx * 90

  if (edgeVal == 2) {
    asset = 'tile_soil'
    angle = ((edgeIdx + 1) % 2) * 90
  }

  const soil = assets
    .getOrThrow(asset)
    .clone()
    .removeComponentsOfType('transform')
    .addComponent({
      kind: 'transform',
      translation: [0, 0, 0],
      rotation: eulerToQuat({ yaw: angle }),
      scale: [1, 1, 1],
    })

  return soil
}

function getGridEntities({ grid }: { grid: Grid }, { assets }: { assets: ForceMap<string, Entity> }): Entity[] {
  const environment: Entity[] = []

  const [rx, rz, n] = grid
    .argwhere((tile) => tile.kind === 'house')
    .reduce(([ax, az, n], [x, z]) => [ax + x, az + z, n + 1], [0, 0, 0])

  const avgx = rx / n
  const avgz = rz / n

  // House

  const house = getHouseEntities({ translation: grid.getPositionForTile([avgx, avgz]) }, { assets })
  environment.push(...house)

  // Environment

  // NOTE: World coordinate system is right-handed y-up.
  grid.walk((def, x, z) => {
    // NOTE: We move the origin to the top-left corner of the grid.

    const position = grid.getPositionForTile([x, z])

    const components: Entity[] = []

    const top = grid.get(x, z - 1)
    const right = grid.get(x + 1, z)
    const bottom = grid.get(x, z + 1)
    const left = grid.get(x - 1, z)

    const neighbors = [top, right, bottom, left]

    switch (def.kind) {
      case 'grass': {
        // NOTE: Grass is either surrounded by grass or it has water on one side.
        const grass = assets
          .getOrThrow('tile_grass')
          .clone()
          .removeComponentsOfType('transform')
          .addComponent({
            kind: 'transform',
            translation: [0, 0, 0],
            rotation: eulerToQuat({ yaw: ((x + z) % 4) * 90 }),
            scale: [1, 1, 1],
          })

        components.push(grass)

        if (def.fence) {
          const fence = getFenceEntities({ neighbors }, { assets })

          components.push(...fence)
        }

        break
      }
      case 'water': {
        const water = getWaterEntities({ neighbors, position }, { assets })

        components.push(water)
        break
      }

      case 'soil': {
        const soil = getSoilEntities({ neighbors }, { assets })
        components.push(soil)

        if (def.plant) {
          components.push(...getPlantEntities(def.plant.state, { assets }))
        }

        break
      }
      case 'house':
        components.push(assets.getOrThrow('tile_grass').clone().removeComponentsOfType('transform'))

        break
      default:
        throw new ExhaustiveSwitchCheck(def)
    }

    const tile = new Entity({
      components: [
        {
          kind: 'transform',
          translation: position,
          rotation: [0, 0, 0, 0],
          scale: [1, 1, 1],
        },
      ],
    })

    for (const component of components) {
      component.addComponent({ kind: 'parent', entity: tile })
    }

    environment.push(tile, ...components)
  })

  return environment
}

// Environment ---------------------------------------------------------------

const CELESTIAL_RADIUS = 80
const CELESTIAL_HEIGHT = 100
const SCENE_CENTER: Vec3Like = [40, 0, 40]

const COLORS: Vec3Like[] = [
  [220, 100, 100], // dawn
  [255, 180, 120], // dawn
  [255, 240, 160], // morning
  [255, 240, 200], // noon
  [255, 245, 180], // afternoon
  [255, 140, 80], // sunset
  [120, 100, 180], // dusk
  [20, 25, 50], // midnight
  [20, 25, 50], // late night 1
  [25, 30, 55], // late night 2
  [25, 30, 55], // late night 2
  [30, 35, 60], // pre-dawn
  [30, 35, 60], // dawn
]

function getSunState(t: number): { position: Vec3Like; color: Vec3Like } {
  const timeOfDay = (t % DAY_CYCLE_DURATION) / DAY_CYCLE_DURATION

  const angle = (timeOfDay % 0.5) * 2 * Math.PI
  const s = timeOfDay * (COLORS.length - 1)
  const i = Math.min(Math.floor(s), COLORS.length - 2)

  const x = SCENE_CENTER[0] + Math.cos(angle) * CELESTIAL_RADIUS
  const y = Math.max(5, Math.sin(angle) * CELESTIAL_HEIGHT)
  const z = SCENE_CENTER[2] + Math.sin(angle) * CELESTIAL_RADIUS * 2

  return {
    position: [x, y, z],
    color: vec3.lerp(vec3.create(), COLORS[i], COLORS[i + 1], s - i),
  }
}

// Camera --------------------------------------------------------------------

interface CameraConfig {
  offset: Vec3Like
  rotation: QuatLike
}

function getCameraConfig({ angle, height, scale }: { angle: number; height: number; scale: number }): CameraConfig {
  const offset = vec3.scale(vec3.create(), [Math.cos(angle), height, Math.sin(angle)], scale)
  const rotation = lookAtRotation(offset, [0, 0, 0], UP)

  return { offset, rotation }
}
