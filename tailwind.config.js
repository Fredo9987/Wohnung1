/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', 'Inter', 'system-ui', 'sans-serif'] },
      colors: {
        accent: { DEFAULT: '#2f6f5e', soft: '#e3efe9', dark: '#5fb89c' },
      },
    },
  },
  plugins: [],
};
