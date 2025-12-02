import { Fragment, useCallback, useEffect, useRef, useState } from 'react'

import { createRendererEngine } from '../lib/engine/renderer'
import { GameEngine } from '../lib/game/engine'
import { getNamedEntitiesInGLTF } from '../lib/game/utils'
import { fetchGLTF } from '../lib/loaders/gltf'
import { ResizeSystem } from '../lib/systems/resize'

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

      const g = new GameEngine({ assets, renderer: engine })
      setGame(g)
    })
  }, [canvas])

  console.log(game)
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

  const handlePointerExit = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      game?.handlePointerExit()
    },
    [game],
  )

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
      game?.handleMoveCameraToMouse([xPercent, yPercent])
    },
    [isMinimapActive, game],
  )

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

      <div className="controls">
        <div className="minimap" onClick={handleToggleMinimap} onMouseMove={handleMoveCameraToMouse}></div>
      </div>
    </Fragment>
  )
}
