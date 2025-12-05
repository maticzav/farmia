import { useEffect } from 'react'
import { useGame, usePlayer } from '../../hooks/useGame'
import { SEED_PRICE } from '../../lib/game/constants'
import type { Seed } from '../../lib/game/types'

const SEEDS: Seed[] = ['carrot', 'lettuce', 'pepper', 'pumpkin', 'strawberry', 'flower']

export const Store = ({ handleCloseStore }: { handleCloseStore: () => void }) => {
  const game = useGame()
  const player = usePlayer()

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleCloseStore()
        return
      }
    }

    document.addEventListener('keydown', handleKeyDown, { capture: true })

    return () => {
      document.removeEventListener('keydown', handleKeyDown, { capture: true })
    }
  }, [handleCloseStore])

  return (
    <div
      className="absolute top-0 left-0 w-full h-full bg-stone-900/50 flex items-center justify-center"
      onClick={handleCloseStore}
    >
      <div className="border-4 border-stone-800 bg-stone-600 p-9" onClick={(e) => e.stopPropagation()}>
        <div>
          <h1 className="uppercase font-black text-4xl">Trgovina</h1>
          <p className="text-stone-900 text-sm font-bold">Kovanci: {player.coins}</p>
        </div>

        <div className="grid grid-cols-3 gap-7">
          {SEEDS.map((seed) => (
            <div key={seed} className="flex flex-col items-center justify-center">
              <span className="text-stone-900 text-2xl font-bold">{seed.charAt(0).toUpperCase()}</span>
              <span className="text-stone-900 text-sm font-bold">{SEED_PRICE[seed]}</span>
              <button
                className="bg-stone-500 hover:bg-stone-600 text-stone-900 text-sm font-bold py-2 px-4 rounded"
                onClick={() => game.purchase(seed)}
              >
                Kupi ({SEED_PRICE[seed]})
              </button>
            </div>
          ))}
        </div>

        <button
          className="bg-stone-500 hover:bg-stone-600 text-stone-900 text-sm font-bold py-2 px-4 rounded"
          onClick={handleCloseStore}
        >
          Zapri
        </button>
      </div>
    </div>
  )
}
