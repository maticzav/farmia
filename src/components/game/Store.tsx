import { useEffect } from 'react'
import { useGame, usePlayer } from '../../hooks/useGame'
import { SEED_PRICE, SEEDS } from '../../lib/game/constants'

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
      <div
        className="border-8 border-stone-800 bg-stone-600 p-9 flex flex-col gap-5 w-full max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h1 className="font-sans uppercase font-black text-6xl text-center">Trgovina</h1>
          <p className="font-sans text-stone-900 text-2xl font-bold text-center">Kovanci: {player.coins}</p>
        </div>

        <div className="grid grid-cols-3 gap-7 w-full">
          {SEEDS.map((seed) => (
            <div key={seed.seed} className="w-full flex flex-col items-center justify-center border-2 border-stone-800">
              <div className="w-24 h-24 relative mb-4 aspect-square">
                <img src={seed.img} alt={seed.seed} className="w-full h-full object-cover" />
                <span className="text-stone-900 text-sm font-bold absolute -bottom-1 -right-1 bg-stone-300 rounded-md w-6 h-6 flex items-center justify-center">
                  {SEED_PRICE[seed.seed]}
                </span>
              </div>

              <button
                className="bg-stone-500 hover:bg-stone-600 text-stone-900 text-sm font-bold py-2 px-4 w-full border-stone-800 border-t-2 disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={() => game.purchase(seed.seed)}
                disabled={player.coins < SEED_PRICE[seed.seed]}
              >
                Kupi
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-center">
          <button
            className="bg-stone-500 hover:bg-stone-600 text-stone-900 text-xl font-bold py-1 px-4 font-sans w-full border-stone-800 border-2"
            onClick={handleCloseStore}
          >
            Zapri
          </button>
        </div>
      </div>
    </div>
  )
}
