/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          yellow: '#F7C52B',
          dark: '#121212',
          light: '#F4F5F7'
        }
      },
      keyframes: {
        shine: {
          '0%': { backgroundPosition: '-30% 0' },
          '100%': { backgroundPosition: '130% 0' },
        }
      },
      animation: {
        shine: 'shine 4s linear infinite',
      }
    }
  },
  plugins: []
};

