/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: 'rgb(var(--bg-canvas) / <alpha-value>)',
        sidebar: 'rgb(var(--bg-sidebar) / <alpha-value>)',
        surface: 'rgb(var(--bg-surface) / <alpha-value>)',
        subtle: 'rgb(var(--bg-subtle) / <alpha-value>)',
        hover: 'rgb(var(--bg-hover) / <alpha-value>)',
        code: 'rgb(var(--bg-code) / <alpha-value>)',
        'code-ink': 'rgb(var(--text-code) / <alpha-value>)',
        line: 'rgb(var(--border-subtle) / <alpha-value>)',
        'line-strong': 'rgb(var(--border-strong) / <alpha-value>)',
        ink: 'rgb(var(--text-primary) / <alpha-value>)',
        'ink-secondary': 'rgb(var(--text-secondary) / <alpha-value>)',
        'ink-muted': 'rgb(var(--text-muted) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
        'accent-hover': 'rgb(var(--accent-hover) / <alpha-value>)',
        'accent-fg': 'rgb(var(--accent-fg) / <alpha-value>)',
        'accent-soft': 'rgb(var(--accent-soft) / <alpha-value>)',
        'accent-border': 'rgb(var(--accent-border) / <alpha-value>)',
        sage: 'rgb(var(--tone-sage) / <alpha-value>)',
        'sage-soft': 'rgb(var(--tone-sage-soft) / <alpha-value>)',
        'slate-ink': 'rgb(var(--tone-slate) / <alpha-value>)',
        'slate-soft': 'rgb(var(--tone-slate-soft) / <alpha-value>)',
        brass: 'rgb(var(--tone-brass) / <alpha-value>)',
        'brass-soft': 'rgb(var(--tone-brass-soft) / <alpha-value>)',
        mauve: 'rgb(var(--tone-mauve) / <alpha-value>)',
        'mauve-soft': 'rgb(var(--tone-mauve-soft) / <alpha-value>)',
        oxide: 'rgb(var(--tone-oxide) / <alpha-value>)',
        'oxide-soft': 'rgb(var(--tone-oxide-soft) / <alpha-value>)',
        tealstone: 'rgb(var(--tone-teal) / <alpha-value>)',
        'tealstone-soft': 'rgb(var(--tone-teal-soft) / <alpha-value>)',
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        control: 'var(--shadow-control)',
        rail: 'var(--shadow-rail)',
      },
      animation: {
        'fade-in': 'fadeIn 0.35s ease-out forwards',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      }
    },
  },
  plugins: [],
}
