import { createContext, useContext, useMemo, useSyncExternalStore } from 'react'
import type { GameEngine } from '../lib/game/engine'

export const GameContext = createContext<GameEngine | null>(null)

/**
 * @returns The game engine instance.
 */
export const useGame = () => {
  const game = useContext(GameContext)

  if (!game) {
    throw new Error('Game Context not found!')
  }

  return game
}

// HUD -----------------------------------------------------------------------

function createHUDObserver(client: GameEngine) {
  return {
    subscribe(notify: () => void) {
      return client.subscribe('hud_changed', () => {
        notify()
      })
    },
    getSnapshot() {
      return client.getHUD()
    },
  }
}

/**
 * Hook that lets you subscribe to the HUD's state.
 * @returns The HUD's state.
 */
export const useHUD = () => {
  const ctx = useContext(GameContext)

  const observer = useMemo(() => {
    if (!ctx) {
      throw new Error('useProjectId must be used within a ProjectIdProvider')
    }

    return createHUDObserver(ctx)
  }, [ctx])

  return useSyncExternalStore(observer.subscribe, observer.getSnapshot)
}

// Player --------------------------------------------------------------------

function createPlayerObserver(client: GameEngine) {
  return {
    subscribe(notify: () => void) {
      return client.subscribe('player_changed', () => {
        notify()
      })
    },
    getSnapshot() {
      return client.getPlayer()
    },
  }
}

/**
 * Hook that lets you subscribe to the player's state.
 * @returns The player's state.
 */
export const usePlayer = () => {
  const ctx = useContext(GameContext)

  const observer = useMemo(() => {
    if (!ctx) {
      throw new Error('usePlayer must be used within a GameContext')
    }

    return createPlayerObserver(ctx)
  }, [ctx])

  return useSyncExternalStore(observer.subscribe, observer.getSnapshot)
}

// Time ----------------------------------------------------------------------

function createTimeObserver(client: GameEngine) {
  return {
    subscribe(notify: () => void) {
      return client.subscribe('tick', () => {
        console.log('tick')
        notify()
      })
    },
    getSnapshot() {
      return client.getTime()
    },
  }
}

/**
 * Hook that lets you subscribe to the game's time.
 * @returns The game's time in milliseconds.
 */
export const useTime = () => {
  const ctx = useContext(GameContext)

  const observer = useMemo(() => {
    if (!ctx) {
      throw new Error('useTime must be used within a GameContext')
    }

    return createTimeObserver(ctx)
  }, [ctx])

  return useSyncExternalStore(observer.subscribe, observer.getSnapshot)
}
