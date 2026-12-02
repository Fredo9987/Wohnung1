/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { mono: ['"SF Mono"', 'ui-monospace', 'Menlo', 'monospace'], round: ['"SF Pro Rounded"', 'ui-rounded', '-apple-system', 'system-ui', 'sans-serif'], sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', 'Inter', 'system-ui', 'sans-serif'] },
      colors: {
        accent: { DEFAULT: 'rgb(var(--accent) / <alpha-value>)', soft: 'rgb(var(--accent-soft) / <alpha-value>)', dark: 'rgb(var(--accent-dark) / <alpha-value>)' },
        pastel: { peach: '#ffd9c7', lilac: '#e4dcff', mint: '#d4f3e6', sky: '#d6ecff', butter: '#fff1bf', rose: '#ffd6e0' },
      },
    },
  },
  plugins: [],
};
