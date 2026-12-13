'use client'

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="rounded-3xl border border-line bg-panel p-6">
      <p className="font-serif text-3xl text-ivory">Something in the vault stalled.</p>
      <p className="mt-2 text-sm text-mist">{error.message}</p>
      <button type="button" onClick={reset} className="mt-4 rounded-full bg-emerald px-4 py-2 text-sm text-ivory">
        Try again
      </button>
    </div>
  )
}
