'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useId, useState, type ReactNode } from 'react'
import { cn, formatUsd } from '@/lib/format'
import type { LiquidityTier, Phase } from '@/lib/types'

export function PageHeader({
  kicker,
  title,
  accent,
  lede,
  action,
}: {
  kicker: string
  title: string
  accent?: string
  lede: string
  action?: ReactNode
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <p className="text-[11px] uppercase tracking-[0.22em] text-amber">{kicker}</p>
        <h1 className="mt-2 font-serif text-[2.05rem] leading-[0.95] text-ivory md:text-[2.7rem]">
          {title} {accent ? <span className="italic text-jade">{accent}</span> : null}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-mist">{lede}</p>
      </div>
      {action}
    </header>
  )
}

export function Panel({
  children,
  className,
  paper = false,
}: {
  children: ReactNode
  className?: string
  paper?: boolean
}) {
  return (
    <section
      className={cn(
        'rounded-3xl border shadow-vault',
        paper ? 'border-[#e4dccb] bg-paper text-ink' : 'border-line bg-panel/90 text-ivory',
        className,
      )}
    >
      {children}
    </section>
  )
}

export function PressButton({
  children,
  onClick,
  disabled,
  tone = 'primary',
  type = 'button',
  className,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  tone?: 'primary' | 'ghost' | 'amber' | 'paper'
  type?: 'button' | 'submit'
  className?: string
}) {
  const tones = {
    primary: 'bg-emerald text-ivory hover:bg-emerald-bright hover:text-obsidian',
    ghost: 'border border-line bg-transparent text-ivory hover:border-jade/50',
    amber: 'bg-amber text-ink hover:bg-amber-soft',
    paper: 'bg-ink text-paper hover:bg-emerald hover:text-ivory',
  }
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      whileHover={disabled ? undefined : { y: -1 }}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        tones[tone],
        className,
      )}
    >
      {children}
    </motion.button>
  )
}

const PILL: Record<LiquidityTier, string> = {
  instant: 'border-emerald/40 bg-emerald/15 text-jade',
  liquid: 'border-jade/30 bg-emerald-deep/50 text-jade',
  thin: 'border-amber/40 bg-amber/10 text-amber-soft',
  illiquid: 'border-coral/40 bg-coral/10 text-[#f0b2a4]',
}

const PAPER_PILL: Record<LiquidityTier, string> = {
  instant: 'border-[#1f9d6a]/30 bg-[#1f9d6a]/10 text-[#0f6a46]',
  liquid: 'border-[#1f6b4a]/20 bg-[#e7f6ee] text-[#0f6a46]',
  thin: 'border-[#e2a23a]/40 bg-[#fbf3df] text-[#8a5a12]',
  illiquid: 'border-[#d4654a]/30 bg-[#fdeee8] text-[#9a3b28]',
}

export function LiquidityPill({
  tier,
  label,
  paper = false,
}: {
  tier: LiquidityTier
  label: string
  paper?: boolean
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium tracking-wide',
        paper ? PAPER_PILL[tier] : PILL[tier],
      )}
    >
      {label}
    </span>
  )
}

export function CgMark({ paper = false }: { paper?: boolean }) {
  return (
    <p className={cn('text-[11px] tracking-[0.14em] uppercase', paper ? 'text-[#6d675c]' : 'text-mist')}>
      Powered by CoinGecko API
    </p>
  )
}

export function CountUp({ value, digits = 2 }: { value: number; digits?: number }) {
  const [display, setDisplay] = useState(value)
  useEffect(() => {
    const initial = display
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 700)
      const eased = 1 - (1 - progress) ** 3
      setDisplay(initial + (value - initial) * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // display is the animation start; including it would restart every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return <span className="tabular">{formatUsd(display, digits)}</span>
}

const RING: Record<Phase | 'ready', string> = {
  ready: '#3dcea0',
  active: '#3dcea0',
  warning: '#e2a23a',
  triggered: '#d4654a',
}

export function HealthRing({
  progress,
  phase,
  caption,
  sub,
}: {
  progress: number
  phase: Phase | 'ready'
  caption: string
  sub: string
}) {
  const radius = 86
  const circumference = 2 * Math.PI * radius
  return (
    <div className="relative mx-auto h-[228px] w-[228px]">
      <svg viewBox="0 0 220 220" className="h-full w-full -rotate-90">
        <circle cx="110" cy="110" r={radius} stroke="#24302c" strokeWidth="12" fill="none" />
        <motion.circle
          cx="110"
          cy="110"
          r={radius}
          stroke={RING[phase]}
          strokeWidth="12"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={false}
          animate={{ strokeDashoffset: circumference * (1 - Math.max(0, Math.min(1, progress))) }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center px-8 text-center">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-mist">Remaining</p>
          <p className="mt-1 font-serif text-4xl leading-none text-ivory tabular">{caption}</p>
          <p className="mt-2 text-xs text-jade">{sub}</p>
        </div>
      </div>
    </div>
  )
}

export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open ? (
        <motion.div className="fixed inset-0 z-50 grid place-items-end p-3 sm:place-items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-black/65" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 16, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 max-h-[88vh] w-full max-w-xl overflow-auto rounded-3xl border border-line bg-pine p-5 shadow-vault sm:p-6"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 id={titleId} className="font-serif text-2xl text-ivory">
                {title}
              </h2>
              <button type="button" onClick={onClose} className="rounded-full border border-line px-3 py-1 text-xs text-mist">
                Close
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}

export function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  paper = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  placeholder?: string
  paper?: boolean
}) {
  return (
    <label className="block text-sm">
      <span className={cn('mb-1.5 block text-[11px] uppercase tracking-[0.16em]', paper ? 'text-[#6d675c]' : 'text-mist')}>
        {label}
      </span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'w-full rounded-2xl border px-3 py-2.5 outline-none',
          paper
            ? 'border-[#e4dccb] bg-white text-ink placeholder:text-[#b3aa9a]'
            : 'border-line bg-obsidian/50 text-ivory placeholder:text-mist/50',
        )}
      />
    </label>
  )
}
