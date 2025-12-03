import { createContext, useContext } from 'react'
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
