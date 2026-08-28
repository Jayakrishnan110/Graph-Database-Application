import type { Config } from 'tailwindcss';

/**
 * The palette is deliberately narrow: one neutral ramp, one accent, and a fixed
 * colour per node label. Anything that appears on the graph canvas uses the
 * same token as its badge elsewhere in the app, so a violet chip and a violet
 * node always mean "product".
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F6F7F9',
        surface: '#FFFFFF',
        line: {
          DEFAULT: '#E4E7EC',
          strong: '#D0D5DD',
          subtle: '#EFF1F4'
        },
        ink: {
          DEFAULT: '#0B1220',
          muted: '#475467',
          faint: '#8B96A8'
        },
        brand: {
          50: '#EEF2FF',
          100: '#E0E7FF',
          200: '#C7D2FE',
          500: '#6366F1',
          600: '#4F46E5',
          700: '#4338CA',
          900: '#312E81'
        },
        node: {
          product: '#6D28D9',
          part: '#1D4ED8',
          supplier: '#047857',
          country: '#B45309',
          risk: '#B91C1C',
          category: '#4B5563'
        },
        severity: {
          critical: '#991B1B',
          high: '#B91C1C',
          medium: '#B45309',
          low: '#047857'
        }
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace']
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.02em' }]
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 24, 40, 0.04), 0 1px 3px rgba(16, 24, 40, 0.06)',
        raised: '0 4px 16px rgba(16, 24, 40, 0.08), 0 1px 3px rgba(16, 24, 40, 0.04)',
        panel: '0 12px 32px rgba(16, 24, 40, 0.10)'
      },
      borderRadius: {
        card: '10px'
      },
      keyframes: {
        shimmer: {
          '100%': { transform: 'translateX(100%)' }
        },
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'none' }
        }
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        'fade-in': 'fade-in 0.25s ease-out both'
      }
    }
  },
  plugins: []
};

export default config;
