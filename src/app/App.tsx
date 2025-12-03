import { useCallback, useEffect, useRef, useState } from 'react'

import { createRendererEngine } from '../lib/engine/renderer'
import { GameEngine } from '../lib/game/engine'
import { getNamedEntitiesInGLTF } from '../lib/game/utils'
import { fetchGLTF } from '../lib/loaders/gltf'
import { ResizeSystem } from '../lib/systems/resize'
import { GameContext } from '../hooks/useGame'

const MODELS_URL = new URL('/models/farmia/farmia.gltf', import.meta.url)
// const MODELS_URL = new URL('/models/minifarmia/minifarmia.gltf', import.meta.url)

// APP -----------------------------------------------------------------------

export const App = () => {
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

    void Promise.all([
      //
      createRendererEngine({ canvas }),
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
      game?.handleMoveCameraToMouse([xPercent, yPercent])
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

  return (
    <GameContext.Provider value={game}>
      <div
        className="game"
        onMouseMove={handlePointerMove}
        onMouseDown={handlePointerDown}
        onMouseLeave={handlePointerExit}
      >
        <canvas ref={setCanvas}></canvas>
      </div>

      <div className="hud border-9 border-stone-800">
        <div
          className={`
            absolute bottom-0 left-0 right-0 mx-auto 
            w-[400px] h-12 
            border-4 border-b-0 border-stone-800 bg-stone-600 
            pointer-events-auto cursor-default
            `}
        ></div>
      </div>

      {isMenuActive && (
        <div className="controls">
          <div className="minimap" onClick={handleToggleMinimap} onMouseMove={handleMoveCameraToMouse}></div>
        </div>
      )}
    </GameContext.Provider>
  )
}
