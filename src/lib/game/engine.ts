import { mat4, vec3, type QuatLike, type Vec2Like, type Vec3Like } from 'gl-matrix'

import { ForceMap } from '../collections/forcemap'
import { getCameraProjectionMatrix, getTransformMatrix, type Transform } from '../core/component'
import { Entity } from '../core/entity'
import type { Renderer } from '../engine/renderer'
import { ExhaustiveSwitchCheck } from '../types'
import { lookAtRotation } from '../utils'
import { SEED_ASSETS_MAP } from './assets'
import { GROWTH_TIMES, GTU_TO_SECONDS, SEED_PRICE } from './constants'
import { BASIC_LAYOUT } from './layouts'
import type { Grid, Plant, Seed, Tile } from './types'
import { getGridDimensions, getGridHash } from './utils'

const TILE_SIZE = 2

// const CAMERA_OFFSET: Vec3Like = [20 * TILE_SIZE, 2, 20 * TILE_SIZE]
const CAMERA_OFFSET: Vec3Like = [4 * TILE_SIZE, 20, 7 * TILE_SIZE]

const UP: Vec3Like = [0, 1, 0]

const WALK_SPEED = 0.1

const CAMERA_SPEED = 1 * TILE_SIZE

const CAMERA_ROTATION = lookAtRotation(
  //
  CAMERA_OFFSET,
  [0, 0, 0],
  UP,
)

const SUBJECT_INITIAL_TRANSFORM: Transform = {
  kind: 'transform',
  rotation: [0, 0, 0, 0],
  translation: [-5, 0, 0],
  scale: [1, 1, 1],
}

// Observers -----------------------------------------------------------------

type GameEvent = 'player_changed' | 'hud_changed'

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
   * The number of produce in the inventory.
   */
  produce: Inventory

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
  // Stores pointer entity and transform to avoid recreating them each frame
  private _pointerEntity: Entity | null = null
  private _pointerTransform: Transform | null = null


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
  private _player: Player

  private _hud: HUD

  /**
   * The ID of the current frame.
   */
  private _frameId: number | undefined = undefined

  private _epoch: number
  private _lastFrameTime: number

  private _workerTranslation: Vec3Like
  private _targetWorkerTranslation: Vec3Like | undefined
  private _workerRotation: QuatLike

  private _keys: Record<string, boolean>

  private _subscribers: Record<GameEvent, Set<Listener>>

  private _cache: Map<string, Entity[]>

  private _subjectEntities: Entity[] = []
  private _subjectTransform!: Transform


  constructor({ assets, renderer, aspect }: { assets: ForceMap<string, Entity>; renderer: Renderer; aspect: number }) {
    this._assets = assets
    this._renderer = renderer

    // Layout

    this._grid = BASIC_LAYOUT

    // Interaction

    this._pointer = null
    this._keys = {}

    // Rendering

    this._cache = new Map()

    // Time

    this._epoch = performance.now()
    this._lastFrameTime = this._epoch

    // Player
    const [width, height] = getGridDimensions(this._grid, TILE_SIZE)

    this._workerTranslation = [width / 2, 0, height / 2]
    this._targetWorkerTranslation = undefined
    this._workerRotation = [0, 0, 0, 0]

    this._player = {
      coins: 0,
      seeds: {
        carrot: 3,
        lettuce: 0,
        pepper: 0,
        pumpkin: 0,
        strawberry: 0,
        flower: 0,
      },
      produce: {
        carrot: 0,
        lettuce: 0,
        pepper: 0,
        pumpkin: 0,
        strawberry: 0,
        flower: 0,
      },
    }

    this._hud = {
      activeSeed: 'carrot',
    }

    // Camera

    this._cRotation = CAMERA_ROTATION
    this._cAspect = aspect
    this._cTranslation = vec3.add(vec3.create(), this._workerTranslation, CAMERA_OFFSET)
    // this._cTranslation = vec3.add(vec3.create(), this._workerTranslation, [4, 2, 8])

    // Subject (player) ------------------------------------------------------
    const { entities: subjectEntities, transform: subjectTransform } = this._createSubject()
    this._subjectEntities = subjectEntities
    this._subjectTransform = subjectTransform

    // Subscribers

    this._subscribers = {
      player_changed: new Set(),
      hud_changed: new Set(),
    }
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
    const delta = now - this._lastFrameTime

    // Update ----------------------------------------------------------------

    if (this._targetWorkerTranslation) {
      const dir = vec3.subtract(vec3.create(), this._targetWorkerTranslation, this._workerTranslation)
      vec3.normalize(dir, dir)
      const t = 1 - Math.exp((-1 * delta) / 10)
      vec3.lerp(this._workerTranslation, this._workerTranslation, this._targetWorkerTranslation, t * WALK_SPEED)

      const rotation = lookAtRotation(this._workerTranslation, this._targetWorkerTranslation, UP)
      this._workerRotation = rotation

      if (vec3.distance(this._workerTranslation, this._targetWorkerTranslation) < 0.01) {
        this._targetWorkerTranslation = undefined
      }
    }

    if (this._keys['ArrowUp']) {
      this._cTranslation[2] -= CAMERA_SPEED / delta
    }
    if (this._keys['ArrowDown']) {
      this._cTranslation[2] += CAMERA_SPEED / delta
    }
    if (this._keys['ArrowLeft']) {
      this._cTranslation[0] -= CAMERA_SPEED / delta
    }
    if (this._keys['ArrowRight']) {
      this._cTranslation[0] += CAMERA_SPEED / delta
    }

    // Time

    this._walk((tile) => {
      if (tile.kind === 'soil' && tile.plant) {
        const plant = tile.plant
        const plantGrowthTime = GROWTH_TIMES[plant.state.seed][plant.state.ripeness]

        const timeSinceGrowth = (now - tile.plant.grownAt) * GTU_TO_SECONDS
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

          plant.grownAt = now
        }
      }
    })

    // Render ----------------------------------------------------------------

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

    this._lastFrameTime = now

    // Next Frame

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

    const now = performance.now()

    const [x, z] = this._pointer

    const [xidx, zidx] = this._getTileIndexForPosition([x, 0, z])

    const tile = this._grid[zidx][xidx]

    switch (tile.kind) {
      case 'grass':
        this._targetWorkerTranslation = [x, 0, z]
        break
      case 'water':
        // NOTE: The worker cannot walk on water.
        break
      case 'house':
        break
      case 'soil': {
        if (tile.plant) {
          if (tile.plant.state.ripeness === 'grown') {
            this._player = {
              ...this._player,
              produce: {
                ...this._player.produce,
                [tile.plant.state.seed]: this._player.produce[tile.plant.state.seed] + 1,
              },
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
  }

  public handleKeyUp(e: KeyboardEvent) {
    this._keys[e.key] = false
  }

  public handleKeyDown(e: KeyboardEvent) {
    this._keys[e.key] = true
  }

  public handleAspectChange(aspect: number) {
    this._cAspect = aspect
  }

  public handleMoveCameraToMouse([x, y]: [number, number]) {
    const [width, height] = getGridDimensions(this._grid, TILE_SIZE)

    const transX = x * width + 10
    const transZ = y * height + 10

    this._cTranslation = vec3.add(vec3.create(), this._cTranslation, [transX, 0, transZ])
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

    // Create the pointer entity once
    if (!this._pointerEntity || !this._pointerTransform) {
      const carrot = this._assets.getOrThrow('K3').clone()
      this._pointerEntity = carrot
      this._pointerTransform = carrot.getComponentOfTypeOrThrow('transform')
    }

    // Update position every frame
    this._pointerTransform.translation[0] = x
    this._pointerTransform.translation[1] = 0
    this._pointerTransform.translation[2] = z

    return this._pointerEntity
  }

  // Does what _getSubject did before, but only once at initialization
  private _createSubject(): { entities: Entity[]; transform: Transform } {
    const scale = 1

    // Root entity for the player
    const subject = new Entity({
      components: [
        {
          kind: 'transform',
          // start at current worker position/rotation
          translation: [...this._workerTranslation] as Vec3Like,
          rotation: [...this._workerRotation] as QuatLike,
          scale: [scale, scale, scale],
        },
      ],
    })

    const entities: Entity[] = [subject]

    // Clone body parts from assets
    const leftHand = this._assets.getOrThrow('roka_leva.001').clone()
    const rightHand = this._assets.getOrThrow('roka_desna.001').clone()
    const leftFoot = this._assets.getOrThrow('noga_leva.001').clone()
    const rightFoot = this._assets.getOrThrow('noga_desna.001').clone()
    const body = this._assets.getOrThrow('trup.001').clone()
    const head = this._assets.getOrThrow('glava.001').clone()

    const children = [leftHand, rightHand, leftFoot, rightFoot, body, head]

    for (const child of children) {
      const transform = child.getComponentOfTypeOrThrow('transform')

      // keep the same offset logic you had before
      transform.translation = vec3.subtract(
        vec3.create(),
        transform.translation,
        SUBJECT_INITIAL_TRANSFORM.translation,
      ) as Vec3Like

      child.addComponent({ kind: 'parent', entity: subject })
      entities.push(child)
    }

    const subjectTransform = subject.getComponentOfTypeOrThrow('transform')

    return { entities, transform: subjectTransform }
  }

  // Now only updates the subject's transform each frame and doesn't recreate entities
  private _getSubject() {
    // Update root translation from worker position
    vec3.copy(this._subjectTransform.translation as any, this._workerTranslation as any)

    // Update root rotation from worker rotation
    const r = this._subjectTransform.rotation as any
    r[0] = this._workerRotation[0]
    r[1] = this._workerRotation[1]
    r[2] = this._workerRotation[2]
    r[3] = this._workerRotation[3]

    return this._subjectEntities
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
        case 'grass':
          // NOTE: Grass is either surrounded by grass or it has water on one side.
          components.push(this._assets.getOrThrow('tile_grass').clone().removeComponentsOfType('transform'))

          if (def.fence) {
            components.push(this._assets.getOrThrow('fence_edge').clone().removeComponentsOfType('transform'))
          }

          break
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
          rotation: [0, 0, 0, 0],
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
