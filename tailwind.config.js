/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./client/index.html",
    "./client/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Starbucks-inspired color palette
        primary: {
          DEFAULT: 'hsl(152 100% 22%)', // Forest Green #00704A
          50: 'hsl(152 100% 96%)',
          100: 'hsl(152 100% 85%)',
          200: 'hsl(152 100% 70%)',
          500: 'hsl(152 100% 22%)',
          600: 'hsl(152 100% 18%)',
          700: 'hsl(152 100% 14%)',
        },
        secondary: {
          DEFAULT: 'hsl(100 45% 85%)', // Light Green #D4E9E2
          dark: 'hsl(100 45% 75%)',
        },
        accent: 'hsl(84 52% 96%)', // Pale Green #F1F8F5
        gold: 'hsl(43 100% 50%)', // Gold #FFCC00
        success: 'hsl(152 70% 35%)', // High confidence #00A862
        warning: 'hsl(38 100% 60%)', // Medium confidence #FF9800
        destructive: 'hsl(0 70% 50%)', // Low confidence #E53935
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        body: ['Source Sans 3', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
