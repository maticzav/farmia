import clsx from 'clsx'
import { useGame, useHUD, usePlayer } from '../../hooks/useGame'
import type { Seed } from '../../lib/game/types'
import { useEffect } from 'react'

const SEEDS: Seed[] = [
  //
  'carrot',
  'lettuce',
  'pepper',
  'pumpkin',
  'strawberry',
  'flower',
]

export const SeedPicker = ({ handleOpenStore }: { handleOpenStore: () => void }) => {
  const game = useGame()
  const player = usePlayer()
  const hud = useHUD()

  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent) => {
      switch (event.key) {
        case 's':
          handleOpenStore()
          break
        default: {
          const n = parseInt(event.key)
          if (isNaN(n)) {
            return
          }

          if (n < 1 || n > SEEDS.length) {
            return
          }

          game.selectActiveSeed(SEEDS[n - 1])
        }
      }
    }

    document.addEventListener('keypress', handleKeyPress)

    return () => {
      document.removeEventListener('keypress', handleKeyPress)
    }
  }, [game, player, handleOpenStore])

  return (
    <div
      className={`
            absolute bottom-0 left-0 right-0 mx-auto 
            w-[520px] h-12 
            border-4 border-b-0 border-stone-800 bg-stone-600 
            pointer-events-auto cursor-default
            grid grid-cols-7 gap-2
            `}
    >
      {SEEDS.map((seed) => (
        <button
          key={seed}
          onClick={() => game.selectActiveSeed(seed)}
          className={clsx('w-full h-full bg-stone-500 hover:bg-stone-600 flex items-center justify-center relative', {
            'bg-stone-800': hud.activeSeed === seed,
          })}
        >
          <span className="text-stone-900 text-2xl font-bold">{seed.charAt(0).toUpperCase()}</span>

          <span className="text-stone-900 text-sm font-bold absolute bottom-1 right-1 flex items-center justify-center bg-white rounded-full w-4 h-4">
            {player.seeds[seed]}
          </span>
        </button>
      ))}

      <button onClick={handleOpenStore}>
        <span className="text-stone-900 text-2xl font-bold">Store</span>
        <span className="text-stone-900 text-sm font-bold absolute bottom-1 right-1 flex items-center justify-center bg-white rounded-full w-4 h-4">
          {player.coins}
        </span>
      </button>
    </div>
  )
}
