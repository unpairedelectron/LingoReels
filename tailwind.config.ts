import type { Config } from 'tailwindcss'

export default {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        cosmic: {
          50: '#F5F3FF',
          100: '#EDE9FE',
          200: '#DDD6FE',
          300: '#C4B5FD',
          400: '#A78BFA',
          500: '#8B5CF6',
          600: '#7C3AED',
          700: '#6D28D9',
          800: '#5B21B6',
          900: '#4C1D95',
        },
        neon: {
          pink: '#FF00A8',
          cyan: '#00E5FF',
          purple: '#8A2BE2',
          lime: '#A3FF12',
        }
      },
      backdropBlur: {
        xs: '2px',
      },
      boxShadow: {
        glow: '0 0 40px rgba(168, 85, 247, 0.35)',
        neon: '0 0 24px rgba(255, 0, 168, 0.5), 0 0 36px rgba(0, 229, 255, 0.35)'
      },
      keyframes: {
        floaty: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-12px)' },
        },
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        orbit: {
          '0%': { transform: 'rotate(0deg) translateX(8px) rotate(0deg)' },
          '100%': { transform: 'rotate(360deg) translateX(8px) rotate(-360deg)' },
        }
      },
      animation: {
        floaty: 'floaty 14s ease-in-out infinite',
        shimmer: 'shimmer 2s linear infinite',
        orbit: 'orbit 12s linear infinite',
        'spin-slow': 'spin 12s linear infinite',
      },
      borderRadius: {
        glass: '1.25rem',
      }
    }
  },
  plugins: [],
} satisfies Config
