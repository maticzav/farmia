import { mat4, vec3, quat, type QuatLike, type Vec2Like, type Vec3Like } from 'gl-matrix'

import { ForceMap } from '../collections/forcemap'
import { getCameraProjectionMatrix, getTransformMatrix, type Transform } from '../core/component'
import { Entity } from '../core/entity'
import type { Renderer } from '../engine/renderer'
import { ExhaustiveSwitchCheck } from '../types'
import { lookAtRotation } from '../utils'
import { SEED_ASSETS_MAP } from './assets'
import { GROWTH_TIMES, GTU_TO_SECONDS, SEED_PRICE } from './constants'
import { BASIC_LAYOUT } from './layouts'
import type { Grid, Plant, Seed } from './types'
import { getGridDimensions } from './utils'

const TILE_SIZE = 2

const CAMERA_HEIGHT = 20
const CAMERA_OFFSET: Vec3Like = [3 * TILE_SIZE, CAMERA_HEIGHT, 8 * TILE_SIZE]

const PLAYER_HALF_SIZE = 0.6


const UP: Vec3Like = [0, 1, 0]

const WALK_SPEED = 0.1
const CAMERA_SPEED = 1 * TILE_SIZE

const SUBJECT_BASE_YAW = -Math.PI / 2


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
  activeSeed: Seed | null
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

  constructor({ assets, renderer, aspect }: { assets: ForceMap<string, Entity>; renderer: Renderer; aspect: number }) {
    this._assets = assets
    this._renderer = renderer

    // Layout

    this._grid = BASIC_LAYOUT

    // Interaction

    this._pointer = null
    this._keys = {}

    // Rendering

    const [width, height] = getGridDimensions(this._grid, TILE_SIZE)

    // Time

    this._epoch = performance.now()
    this._lastFrameTime = this._epoch

    // Player

    this._workerTranslation = [width / 2, 0, height / 2]
    this._targetWorkerTranslation = undefined
    this._workerRotation = quat.create() as QuatLike

    this._player = {
      coins: 0,
      seeds: {
        carrot: 0,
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
      activeSeed: null,
    }

    // Camera

    this._cRotation = CAMERA_ROTATION
    this._cAspect = aspect
    this._cTranslation = vec3.add(vec3.create(), this._workerTranslation, CAMERA_OFFSET)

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

    // Old behaviour: click-to-move
    // if (this._targetWorkerTranslation) {
    //   const dir = vec3.subtract(vec3.create(), this._targetWorkerTranslation, this._workerTranslation)
    //   vec3.normalize(dir, dir)
    //   const t = 1 - Math.exp((-1 * delta) / 10)
    //   vec3.lerp(this._workerTranslation, this._workerTranslation, this._targetWorkerTranslation, t * WALK_SPEED)

    //   const rotation = lookAtRotation(this._workerTranslation, this._targetWorkerTranslation, UP)
    //   this._workerRotation = rotation

    //   if (vec3.distance(this._workerTranslation, this._targetWorkerTranslation) < 0.01) {
    //     this._targetWorkerTranslation = undefined
    //   }
    // }

    // --- WASD movement for worker (axis-aligned) --------------------------

    const keys = this._keys

    let mx = 0
    let mz = 0

    // W/S move along Z, A/D along X
    if (keys['w']) {
      mz -= 1
    }
    if (keys['s']) {
      mz += 1
    }
    if (keys['a']) {
      mx -= 1
    }
    if (keys['d']) {
      mx += 1
    }

    if (mx !== 0 || mz !== 0) {
      // Normalize direction so diagonals aren't faster
      const len = Math.hypot(mx, mz)
      mx /= len
      mz /= len

      const SPEED = 4 // world units per second
      const dt = delta / 1000 // ms -> seconds
      const step = SPEED * dt

      const currentX = this._workerTranslation[0]
      const currentZ = this._workerTranslation[2]

      // We'll decide on new position in local vars
      let newX = currentX
      let newZ = currentZ

      const proposedX = currentX + mx * step
      const proposedZ = currentZ + mz * step

      // 1) Try full move
      if (this._isPlayerBoxWalkable(proposedX, proposedZ)) {
        newX = proposedX
        newZ = proposedZ
        this._updateWorkerRotation(mx, mz, delta)
      }
      // 2) Try sliding on X only
      else if (this._isPlayerBoxWalkable(proposedX, currentZ)) {
        newX = proposedX
        this._updateWorkerRotation(mx, 0, delta)
      }
      // 3) Try sliding on Z only
      else if (this._isPlayerBoxWalkable(currentX, proposedZ)) {
        newZ = proposedZ
        this._updateWorkerRotation(0, mz, delta)
      }
      // else: blocked → newX/newZ stay as currentX/currentZ

      // --- Apply worker movement ------------------------------------------
      this._workerTranslation[0] = newX
      this._workerTranslation[2] = newZ

      // --- Move camera by the same delta ----------------------------------
      const movedX = newX - currentX
      const movedZ = newZ - currentZ

      if (movedX !== 0 || movedZ !== 0) {
        this._cTranslation[0] += movedX
        this._cTranslation[2] += movedZ
      }
    }

    // if (this._keys['ArrowUp']) {
    //   this._cTranslation[2] -= CAMERA_SPEED / delta
    // }
    // if (this._keys['ArrowDown']) {
    //   this._cTranslation[2] += CAMERA_SPEED / delta
    // }
    // if (this._keys['ArrowLeft']) {
    //   this._cTranslation[0] -= CAMERA_SPEED / delta
    // }
    // if (this._keys['ArrowRight']) {
    //   this._cTranslation[0] += CAMERA_SPEED / delta
    // }

    // Time

    for (const row of this._grid) {
      for (const tile of row) {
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
      }
    }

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

    const entities = [
      //

      ...eSubject,
      ...eEnvironment,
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

    const [x, z] = this._pointer

    const [xidx, zidx] = this._getTileIndexForPosition([x, 0, z])

    const tile = this._grid[zidx][xidx]

    switch (tile.kind) {
      case 'grass':
        // Old behaviour: click-to-move
        // this._targetWorkerTranslation = [x, 0, z]
        break
      case 'water':
        // NOTE: The worker cannot walk on water.
        break
      case 'house':
        break
      case 'soil':
        tile.plant = {
          state: {
            seed: 'carrot',
            ripeness: 'seed',
          },
          grownAt: this._epoch,
        }
        break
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

    this._cTranslation = [transX, CAMERA_HEIGHT, transZ]
  }

  // Observers ---------------------------------------------------------------

  public subscribe(event: GameEvent, callback: Listener): () => void {
    this._subscribers[event].add(callback)

    return () => {
      this._subscribers[event].delete(callback)
    }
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

    this._player.coins -= cost
    this._player.seeds[seed]++

    return true
  }

  public selectActiveSeed(seed: Seed) {
    this._hud.activeSeed = seed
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
    const scale = 1

    const subject = new Entity({
      components: [
        {
          kind: 'transform',
          translation: this._workerTranslation, //
          rotation: this._workerRotation,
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
      transform.translation = vec3.subtract(vec3.create(), transform.translation, SUBJECT_INITIAL_TRANSFORM.translation)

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

  // ---- Collision helpers --------------------------------------------------

  /**
   * Returns false if tile is out of bounds or not walkable.
   */
  private _isTileWalkable(tx: number, tz: number): boolean {
    const height = this._grid.length
    const width = this._grid[0].length

    // Out of bounds => blocked
    if (tz < 0 || tz >= height) return false
    if (tx < 0 || tx >= width) return false

    const tile = this._grid[tz][tx]

    // Block water (and optionally houses, if you want)
    if (tile.kind === 'water') return false
    // if (tile.kind === 'house') return false

    return true
  }

  /**
   * Converts world coordinate to tile index along one axis.
   * Same idea as _getTileIndexForPosition, but for a single coordinate.
   */
  private _worldToTileIndex(p: number): number {
    return Math.floor((p + TILE_SIZE / 2) / TILE_SIZE)
  }

  /**
   * Checks if the player's axis-aligned bounding box is fully walkable.
   */
  private _isPlayerBoxWalkable(px: number, pz: number): boolean {
    const minX = px - PLAYER_HALF_SIZE
    const maxX = px + PLAYER_HALF_SIZE
    const minZ = pz - PLAYER_HALF_SIZE
    const maxZ = pz + PLAYER_HALF_SIZE

    const minTileX = this._worldToTileIndex(minX)
    const maxTileX = this._worldToTileIndex(maxX)
    const minTileZ = this._worldToTileIndex(minZ)
    const maxTileZ = this._worldToTileIndex(maxZ)

    for (let tz = minTileZ; tz <= maxTileZ; tz++) {
      for (let tx = minTileX; tx <= maxTileX; tx++) {
        if (!this._isTileWalkable(tx, tz)) {
          return false
        }
      }
    }

    return true
  }

  /**
   * Smoothly rotates the worker to face the given direction in XZ plane.
   * dirX, dirZ should be a normalized direction vector (or close enough).
   */
  private _updateWorkerRotation(dirX: number, dirZ: number, delta: number): void {
    const len = Math.hypot(dirX, dirZ)
    if (len < 1e-4) {
      // Too small, don't change heading
      return
    }

    // --- Compute target yaw with offset ------------------------------------
    // atan2(x, z) = yaw rotation around Y so that (0,0,1) → (dirX, 0, dirZ)
    const yaw = Math.atan2(dirX, dirZ) + SUBJECT_BASE_YAW

    // Build target quaternion from yaw
    const target = quat.create()
    quat.rotateY(target, target, yaw)

    // --- Smooth interpolation ----------------------------------------------
    // Convert current rotation into a 'real' quat
    const current = quat.fromValues(
      this._workerRotation[0],
      this._workerRotation[1],
      this._workerRotation[2],
      this._workerRotation[3],
    )

    const dt = delta / 1000 // ms → seconds

    // Bigger ROTATION_SPEED = snappier rotation, smaller = slower/smoother
    const ROTATION_SPEED = 10

    // Exponential smoothing factor in [0, 1)
    const t = 1 - Math.exp(-ROTATION_SPEED * dt)

    const result = quat.slerp(quat.create(), current, target, t)

    this._workerRotation = result as QuatLike
  }

}
