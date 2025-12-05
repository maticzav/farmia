import { Fragment, useCallback, useEffect, useRef, useState } from 'react'

import { createRendererEngine } from '../lib/engine/renderer'
import { GameEngine } from '../lib/game/engine'
import { getNamedEntitiesInGLTF } from '../lib/game/utils'
import { fetchGLTF } from '../lib/loaders/gltf'
import { ResizeSystem } from '../lib/systems/resize'
import { GameContext } from '../hooks/useGame'
import { SeedPicker } from '../components/game/SeedPicker'
import { Store } from '../components/game/Store'
import { Clock } from '../components/game/Clock'

const MODELS_URL = new URL('/models/farmia/farmia.gltf', import.meta.url)

// APP -----------------------------------------------------------------------

export const App = () => {
  const [isUnsupported, setIsUnsupported] = useState(false)

  const [game, setGame] = useState<GameEngine | null>(null)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)

  const hasStartedInitRef = useRef<boolean>(false)

  // LOAD --------------------------------------------------------------------

  useEffect(() => {
    if (canvas == null || hasStartedInitRef.current) {
      // NOTE: This means we have already started initialization.
      return
    }
    hasStartedInitRef.current = true

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!navigator.gpu) {
      setIsUnsupported(true)
      return
    }

    void Promise.all([
      //
      createRendererEngine({ canvas, gpu: navigator.gpu }),
      fetchGLTF(MODELS_URL),
    ]).then(([engine, gltf]) => {
      const assets = getNamedEntitiesInGLTF(gltf)

      const aspect = canvas.width / canvas.height

      const g = new GameEngine({ assets, renderer: engine, aspect })
      setGame(g)
    })
  }, [canvas])

  useEffect(() => {
    if (game) {
      return game.start()
    }
  }, [game])

  // RESIZE ------------------------------------------------------------------

  useEffect(() => {
    if (!canvas) {
      return
    }

    const resizeSystem = new ResizeSystem({
      canvas,
      resize: ({ displaySize }) => {
        game?.handleAspectChange(displaySize.width / displaySize.height)
      },
    })

    resizeSystem.start()

    return () => {
      resizeSystem.stop()
    }
  }, [canvas, game])

  // Controls ----------------------------------------------------------------

  const handlePointerMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const rect = event.currentTarget.getBoundingClientRect()
      const x = (event.clientX - rect.left) / rect.width
      const y = (event.clientY - rect.top) / rect.height
      game?.handlePointerMove([x, y])
    },
    [game],
  )

  const handlePointerDown = useCallback(() => {
    game?.handlePointerDown()
  }, [game])

  const handlePointerExit = useCallback(() => {
    game?.handlePointerExit()
  }, [game])

  // Controls ----------------------------------------------------------------

  const [isMenuActive, setIsMenuActive] = useState(false)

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
      game?.setCameraPosition([xPercent, yPercent])
    },
    [isMinimapActive, game],
  )

  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent) => {
      switch (event.key) {
        case 'm':
          setIsMenuActive(!isMenuActive)
          break
        default:
          break
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      game?.handleKeyDown(event)
    }

    const handleKeyUp = (event: KeyboardEvent) => {
      game?.handleKeyUp(event)
    }

    document.addEventListener('keyup', handleKeyUp)
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('keypress', handleKeyPress)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('keyup', handleKeyUp)
      document.removeEventListener('keypress', handleKeyPress)
    }
  }, [game, isMenuActive])

  const handleSetAngle = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const angle = parseFloat(event.target.value)
      game?.setCameraConfig({ angle, height: 1, scale: 40 })
    },
    [game],
  )

  if (isUnsupported) {
    return <div>Your browser does not support WebGPU. Please try a different browser.</div>
  }

  return (
    <Fragment>
      <div
        className="game"
        onMouseMove={handlePointerMove}
        onMouseDown={handlePointerDown}
        onMouseLeave={handlePointerExit}
      >
        <canvas ref={setCanvas}></canvas>
      </div>

      {game && <HUD game={game} />}

      {isMenuActive && (
        <div className="controls">
          <div className="minimap" onClick={handleToggleMinimap} onMouseMove={handleMoveCameraToMouse}></div>
          <input type="range" min="0" max="360" value={45} onChange={handleSetAngle} />
        </div>
      )}
    </Fragment>
  )
}

function HUD({ game }: { game: GameEngine }) {
  const [isStoreActive, setIsStoreActive] = useState(false)

  const handleOpenStore = useCallback(() => {
    setIsStoreActive(true)
  }, [])

  const handleCloseStore = useCallback(() => {
    setIsStoreActive(false)
  }, [])

  return (
    <GameContext.Provider value={game}>
      <div className="hud border-9 border-stone-800">
        <SeedPicker handleOpenStore={handleOpenStore} />
      </div>

      {isStoreActive && <Store handleCloseStore={handleCloseStore} />}

      <Clock />
    </GameContext.Provider>
  )
}
