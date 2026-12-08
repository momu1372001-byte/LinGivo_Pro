/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          green: '#00d68f',
          'green-dark': '#00b57a',
          purple: '#8a55d9',
          'purple-dark': '#6f3fc0',
          pink: '#e8369f',
          'pink-dark': '#c92a86',
        },
      },
      fontFamily: {
        app: ['Tajawal', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        card: '1rem',
        pill: '9999px',
      },
    },
  },
  plugins: [],
};
