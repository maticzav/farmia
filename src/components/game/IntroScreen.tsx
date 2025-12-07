import { useEffect, useState } from 'react'

export function IntroScreen({ isLoading, onStart }: { isLoading: boolean; onStart: () => void }) {
  const [dots, setDots] = useState('')

  // Animate loading dots
  useEffect(() => {
    if (!isLoading) return

    const interval = setInterval(() => {
      setDots((prev) => (prev.length >= 3 ? '' : prev + '.'))
    }, 400)

    return () => clearInterval(interval)
  }, [isLoading])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-linear-to-b from-stone-700 via-stone-800 to-stone-900">
      {/* Scanline overlay */}
      <div className="pointer-events-none absolute inset-0 intro-scanlines" />

      <div className="flex flex-col items-center gap-12 text-center">
        {/* Title */}
        <h1 className="font-sans text-7xl text-stone-100 intro-title-shadow animate-bounce-slow">🌾 Farmia 🌾</h1>

        {isLoading ? (
          <div className="flex flex-col items-center gap-4 font-sans text-3xl text-stone-100">
            <span>Loading{dots}</span>
            <div className="w-52 h-4 bg-stone-900 border-3 border-stone-800 rounded-sm overflow-hidden">
              <div className="h-full bg-linear-to-r from-stone-400 to-stone-300 animate-loading-pulse" />
            </div>
          </div>
        ) : (
          <button
            onClick={onStart}
            className="font-sans text-4xl px-12 py-4 bg-stone-500 hover:bg-stone-400 border-4 border-stone-800 text-stone-900 cursor-pointer transition-all duration-150 hover:translate-y-[-2px] active:translate-y-[2px]"
          >
            Start Game
          </button>
        )}
      </div>
    </div>
  )
}
