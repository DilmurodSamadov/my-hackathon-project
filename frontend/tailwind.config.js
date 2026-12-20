/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sidebar: '#102A43',
        primary: {
          DEFAULT: '#175CD3',
          hover: '#1550B8',
          soft: '#EFF6FF',
        },
        surface: {
          page: '#F5F7FA',
          card: '#FFFFFF',
          border: '#E4E7EC',
        },
        ink: {
          DEFAULT: '#182230',
          secondary: '#475467',
          muted: '#667085',
        },
        status: {
          success: '#067647',
          danger: '#B42318',
          warning: '#B54708',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: {
        card: '12px',
        control: '8px',
      },
    },
  },
  plugins: [],
}
