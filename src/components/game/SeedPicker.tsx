import clsx from 'clsx'
import { useGame, useHUD, usePlayer } from '../../hooks/useGame'
import { useEffect } from 'react'
import { SEEDS } from '../../lib/game/constants'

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

          const seed = SEEDS[n - 1]

          if (player.seeds[seed.seed] === 0) {
            return
          }

          game.selectActiveSeed(seed.seed)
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
            w-max h-max
            border-4 border-b-0 border-stone-800 bg-stone-600 
            pointer-events-auto cursor-default
            grid grid-cols-7 gap-2
            `}
    >
      {SEEDS.map((seed) => (
        <button
          key={seed.seed}
          onClick={() => game.selectActiveSeed(seed.seed)}
          className={clsx('p-1 bg-stone-500 hover:bg-stone-600 flex items-center justify-center', {
            'bg-stone-800': hud.activeSeed === seed.seed,
          })}
          disabled={player.seeds[seed.seed] === 0}
        >
          <div className="size-12 relative">
            <img src={seed.img} alt={seed.seed} className="w-full h-full object-cover" />
            <span className="text-stone-900 text-xs font-bold absolute bottom-0 right-0 bg-stone-400 rounded-md w-4 h-4 flex items-center justify-center">
              {player.seeds[seed.seed]}
            </span>
          </div>
        </button>
      ))}

      <button
        className="p-1 bg-stone-500 hover:bg-stone-600 flex items-center justify-center"
        onClick={handleOpenStore}
      >
        <div className="size-10 relative">
          <img src="icons/cart.svg" alt="cart" className="w-full h-full object-cover text-blue-500 fill-blue-500" />
          <span className="text-stone-900 text-xs font-bold absolute bottom-0 right-0 bg-stone-400 rounded-md w-4 h-4 flex items-center justify-center">
            {player.coins}
          </span>
        </div>
      </button>
    </div>
  )
}
