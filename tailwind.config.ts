import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0b0e0d',
        pine: '#101614',
        panel: '#171e1b',
        panel2: '#212a26',
        line: '#2c3833',
        ivory: '#f4f0e6',
        mist: '#a8b2aa',
        jade: '#8fd9b4',
        ink: '#1a1714',
        paper: '#f6f1e6',
        paper2: '#efe7d6',
        emerald: {
          DEFAULT: '#1f9d6a',
          bright: '#3dcea0',
          deep: '#0d3b2c',
        },
        amber: {
          DEFAULT: '#e2a23a',
          soft: '#f0d7a2',
        },
        coral: '#d4654a',
      },
      fontFamily: {
        sans: ['var(--font-outfit)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-fraunces)', 'Georgia', 'serif'],
      },
      boxShadow: {
        vault: '0 24px 60px rgba(0,0,0,0.35), inset 0 1px 0 rgba(244,240,230,0.05)',
        paper: '0 30px 70px rgba(0,0,0,0.35)',
      },
    },
  },
  plugins: [],
}

export default config
