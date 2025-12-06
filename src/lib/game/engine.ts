import { mat4, vec3, type QuatLike, type Vec2Like, type Vec3Like } from 'gl-matrix'

import { astar, type Point } from '../algorithms/astar'
import { ForceMap } from '../collections/forcemap'
import { getCameraProjectionMatrix, getTransformMatrix, type Camera, type Transform } from '../core/component'
import { Entity } from '../core/entity'
import { UP, type Renderer } from '../engine/renderer'
import { ExhaustiveSwitchCheck } from '../types'
import { eulerToQuat, lookAtRotation } from '../utils'
import { SEED_ASSETS_MAP } from './assets'
import { GROWTH_TIMES, GTU_TO_SECONDS, PLANT_COIN_VALUES, SEED_PRICE } from './constants'
import { BASIC_LAYOUT } from './layouts'
import type { Grid, Plant, Seed, Tile } from './types'
import { blenderToWorldTranslation, getGridDimensions, getGridHash } from './utils'

const TILE_SIZE = 2

const DEFAULT_PLAYER: Player = {
  coins: 0,
  seeds: {
    carrot: 3,
    lettuce: 0,
    pepper: 0,
    pumpkin: 0,
    strawberry: 0,
    flower: 0,
  },
}

interface CameraConfig {
  offset: Vec3Like
  rotation: QuatLike
}

function getCameraConfig({ angle, height, scale }: { angle: number; height: number; scale: number }): CameraConfig {
  const offset = vec3.scale(vec3.create(), [Math.cos(angle), height, Math.sin(angle)], scale)
  const rotation = lookAtRotation(offset, [0, 0, 0], UP)

  return { offset, rotation }
}

/**
 * Number of pixels from the edge of the screen to consider that the user is moving the camera around.
 */
const EDGE_THRESHOLD = 0.05

const CAMERA_FOVY = 0.5
const CAMERA_NEAR = 0.1
const CAMERA_FAR = 1000

const WALK_SPEED = 5

const CAMERA_SPEED = 0.005 * TILE_SIZE

const HOUSE_INITIAL_TRANSFORM: Transform = {
  kind: 'transform',
  rotation: lookAtRotation([0, 0, 0], [0, 0, 1], UP),
  translation: blenderToWorldTranslation([-21.875, -5.6475, -0.1]),
  scale: [1, 1, 1],
}

const SUBJECT_INITIAL_TRANSFORM: Transform = {
  kind: 'transform',
  rotation: [0, 0, 0, 0],
  translation: blenderToWorldTranslation([-10.585, -10.577, 0]),
  scale: [1, 1, 1],
}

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

  /**
   * Contains loaded scene entities from the gltf file.
   */
  private _assets = new ForceMap<string, Entity>()

  private _pointer: Vec2Like | null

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

  private _cache: Map<string, Entity[]>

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

    this._grid = BASIC_LAYOUT

    // Interaction

    this._pointer = null
    this._keys = {}
    this._panning = null

    // Rendering

    this._cache = new Map()

    // Time

    this._epoch = Date.now()
    this._lastFrameTime = this._epoch

    // Player

    const [width, height] = getGridDimensions(this._grid, TILE_SIZE)

    this._wTranslation = [width / 2, 0, height / 2]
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

    this._cConfig = getCameraConfig({ angle: 45, height: 1, scale: 40 })
    this._cTranslation = vec3.add(vec3.create(), this._wTranslation, this._cConfig.offset)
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
    const t = Date.now() - this._epoch
    const delta = t - this._lastFrameTime

    if (t % 5 === 0) {
      this.emit('tick')
    }

    // Update ----------------------------------------------------------------

    if (this._wPath.length > 0) {
      const [xidx, zidx] = this._wPath[0]
      const currentTarget = this._getPositionForTile(xidx, zidx)

      const t = WALK_SPEED / delta
      vec3.lerp(this._wTranslation, this._wTranslation, currentTarget, t)
      this._wRotation = lookAtRotation(this._wTranslation, currentTarget, UP)

      if (vec3.distance(this._wTranslation, currentTarget) < 0.01) {
        this._wPath.shift()
      }
    }

    if (this._panning) {
      const [x, y] = this._panning
      this._cTranslation[0] += x * CAMERA_SPEED * delta
      this._cTranslation[2] += y * CAMERA_SPEED * delta
    }

    // Time

    this._walk((tile) => {
      if (tile.kind === 'soil' && tile.plant) {
        const plant = tile.plant
        const plantGrowthTime = GROWTH_TIMES[plant.state.seed][plant.state.ripeness]

        const timeSinceGrowth = (t - tile.plant.grownAt) * GTU_TO_SECONDS
        if (timeSinceGrowth >= plantGrowthTime) {
          switch (plant.state.ripeness) {
            case 'seed':
              plant.state.ripeness = 'sprout'
              break
            case 'sprout':
              plant.state.ripeness = 'grown'
              break
            case 'grown':
              plant.state.ripeness = 'rotten'
              break
            case 'rotten':
              tile.plant = null
              break
            default:
              throw new ExhaustiveSwitchCheck(plant.state.ripeness)
          }

          plant.grownAt = t
        }
      }
    })

    // Render ----------------------------------------------------------------

    const eLight = new Entity({
      components: [
        {
          kind: 'light',
          color: [255, 200, 200],
          direction: [1, 1, 1],
          resolution: [4096, 4096],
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

    const eCamera = new Entity({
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

    //

    const ePointer = this._getPointer()
    const eSubject = this._getSubject()
    const eEnvironment = this._getEnvironmentEntities()
    const eHouse = this._getHouseEntity()

    const entities = [
      //

      ...eSubject,
      ...eEnvironment,
      ...eHouse,
    ]

    if (ePointer) {
      entities.push(ePointer)
    }

    this._renderer.render(entities, eCamera, eLight)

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

    const ndcX = x * 2 - 1
    const ndcY = 1 - y * 2 // flip Y (screen Y down, NDC Y up)

    // 2. Create near and far points in clip/NDC space
    const nearPoint: Vec3Like = [ndcX, ndcY, 0]
    const farPoint: Vec3Like = [ndcX, ndcY, 1]

    // 3. Build inverse view-projection matrix
    const projectionMatrix = getCameraProjectionMatrix(this._cCamera)

    const cameraTransformMatrix = getTransformMatrix({
      kind: 'transform',
      translation: this._cTranslation,
      rotation: this._cConfig.rotation,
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

    const now = Date.now()

    const [x, z] = this._pointer

    const [xidx, zidx] = this._getTileIndexForPosition([x, 0, z])

    const tile = this._grid[zidx][xidx]

    switch (tile.kind) {
      case 'grass': {
        const [wx, wz] = this._getTileIndexForPosition(this._wTranslation)

        const path = astar({
          grid: this._grid,
          start: [wx, wz],
          goal: [xidx, zidx],
          isWalkable: (tile) => tile.kind === 'grass' && !tile.fence,
        })

        console.log('path', path)

        let grid = ''

        for (let z = 0; z < this._grid.length; z++) {
          for (let x = 0; x < this._grid[z].length; x++) {
            const tile = this._grid[z][x]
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
          }
          grid += '\n'
        }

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
        if (tile.plant) {
          if (tile.plant.state.ripeness === 'grown') {
            const coins = PLANT_COIN_VALUES[tile.plant.state.seed]
            this._player = {
              ...this._player,
              coins: this._player.coins + coins,
            }

            this.emit('player_changed')
          }

          tile.plant = null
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
            state: { seed, ripeness: 'sprout' },
            grownAt: now,
          }

          this.emit('player_changed')
        }

        break
      }
      default:
        throw new ExhaustiveSwitchCheck(tile)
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
    const SIZE = this._grid.length

    const transX = x * SIZE
    const transZ = y * SIZE

    this._cTranslation = vec3.add(
      //
      vec3.create(),
      this._cConfig.offset,
      this._getPositionForTile(transX, transZ),
    )
  }

  public setCameraConfig(props: { angle: number; height: number; scale: number }) {
    console.log('setCameraConfig', props)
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

    return true
  }

  public selectActiveSeed(seed: Seed) {
    this._hud = {
      ...this._hud,
      activeSeed: seed,
    }

    this.emit('hud_changed')
  }

  // Entities ----------------------------------------------------------------

  private _getPointer(): Entity | undefined {
    if (!this._pointer) {
      return undefined
    }

    const [x, z] = this._pointer

    const seed = this._getPlantEntity({ seed: this._hud.activeSeed, ripeness: 'sprout' })

    const transform = seed.getComponentOfTypeOrThrow('transform')

    return seed.removeComponentsOfType('transform').addComponent({
      kind: 'transform',
      translation: [x, 0.2, z],

      rotation: transform.rotation,
      scale: transform.scale,
    })
  }

  private _getSubject() {
    const scale = 1

    const subject = new Entity({
      components: [
        {
          kind: 'transform',
          translation: this._wTranslation, //
          rotation: this._wRotation,
          scale: [scale, scale, scale],
        },
      ],
    })

    const entities: Entity[] = [
      //
      subject,
    ]

    const leftHand = this._assets.getOrThrow('roka_leva.001').clone()
    const rightHand = this._assets.getOrThrow('roka_desna.001').clone()
    const leftFoot = this._assets.getOrThrow('noga_leva.001').clone()
    const rightFoot = this._assets.getOrThrow('noga_desna.001').clone()
    const body = this._assets.getOrThrow('trup.001').clone()
    const head = this._assets.getOrThrow('glava.001').clone()

    const children = [leftHand, rightHand, leftFoot, rightFoot, body, head]

    for (const child of children) {
      const transform = child.getComponentOfTypeOrThrow('transform')
      transform.translation = vec3.subtract(
        //
        vec3.create(),
        transform.translation,
        SUBJECT_INITIAL_TRANSFORM.translation,
      )

      child.addComponent({ kind: 'parent', entity: subject })
      entities.push(child)
    }

    return entities
  }

  private _getPlantEntity(plant: Plant): Entity {
    const definition = SEED_ASSETS_MAP[plant.seed][plant.ripeness]
    const asset = this._assets.getOrThrow(definition.name).clone()

    const transform = asset.getComponentOfTypeOrThrow('transform')

    const entity = asset.removeComponentsOfType('transform').addComponent({
      kind: 'transform',
      translation: definition.translation,
      rotation: transform.rotation,
      scale: transform.scale,
    })

    return entity
  }

  private _getEnvironmentEntities() {
    // TODO: This is a memory leak!
    const gridHash = getGridHash(this._grid)
    const cache = this._cache.get(gridHash)
    if (cache) {
      return cache
    }

    const environment: Entity[] = []

    // NOTE: World coordinate system is right-handed y-up.
    this._walk((def, x, z) => {
      // NOTE: We move the origin to the top-left corner of the grid.

      const position = this._getPositionForTile(x, z)

      // TODO: Respect the orientation of the tile!

      const components: Entity[] = []

      switch (def.kind) {
        case 'grass': {
          // NOTE: Grass is either surrounded by grass or it has water on one side.
          components.push(this._assets.getOrThrow('tile_grass').clone().removeComponentsOfType('transform'))

          if (def.fence) {
            const fence = this._assets
              .getOrThrow('fence_edge')
              .clone()
              .removeComponentsOfType('transform')
              .addComponent({
                kind: 'transform',
                translation: [0, 0, 0],
                rotation: eulerToQuat({ yaw: 90 }),
                scale: [1, 1, 1],
              })

            components.push(fence)
          }

          break
        }
        case 'water':
          components.push(this._assets.getOrThrow('tile_reka').clone().removeComponentsOfType('transform'))

          break
        case 'soil': {
          components.push(this._assets.getOrThrow('tile_soil').clone().removeComponentsOfType('transform'))

          if (def.plant) {
            components.push(this._getPlantEntity(def.plant.state))
          }

          break
        }
        case 'house':
          components.push(this._assets.getOrThrow('tile_grass').clone().removeComponentsOfType('transform'))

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

    this._cache.set(gridHash, environment)

    return environment
  }

  private _getHouseEntity() {
    const cache = this._cache.get('house')
    if (cache) {
      return cache
    }

    const [rx, rz, n] = this._argwhere((tile) => tile.kind === 'house').reduce(
      ([ax, az, n], [x, z]) => [ax + x, az + z, n + 1],
      [0, 0, 0],
    )

    const avgx = rx / n
    const avgz = rz / n

    const house = new Entity({
      components: [
        {
          kind: 'transform',
          translation: this._getPositionForTile(avgx, avgz),
          rotation: HOUSE_INITIAL_TRANSFORM.rotation,
          scale: [1, 1, 1],
        },
      ],
    })

    const entities: Entity[] = [
      //
      house,
    ]

    const chimney = this._assets.getOrThrow('dimnik.001').clone()
    const roof = this._assets.getOrThrow('streha.001').clone()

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

    this._cache.set('house', entities)

    return entities
  }

  // Utilities ---------------------------------------------------------------

  /**
   * Returns the coordinates of the tiles in the grid that satisfy the predicate.
   */
  private _argwhere(where: (tile: Tile) => boolean) {
    const indexes: [number, number][] = []
    for (let z = 0; z < this._grid.length; z++) {
      for (let x = 0; x < this._grid[z].length; x++) {
        if (where(this._grid[z][x])) {
          indexes.push([x, z])
        }
      }
    }
    return indexes
  }

  /**
   * Walks the grid and calls the callback for each tile.
   */
  private _walk(callback: (tile: Tile, x: number, z: number) => void) {
    for (let z = 0; z < this._grid.length; z++) {
      for (let x = 0; x < this._grid[z].length; x++) {
        callback(this._grid[z][x], x, z)
      }
    }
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
