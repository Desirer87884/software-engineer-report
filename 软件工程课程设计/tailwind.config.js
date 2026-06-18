/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./**/*.{html,js}"],
  theme: {
    extend: {},
  },
  plugins: [],
  content: ["./*.{html,js}"],
    theme: {
        extend: {
            colors: {
                primary: '#165DFF',
                secondary: '#4080FF',
                accent: '#0FC6C2',
                neutral: {
                    100: '#F2F3F5',
                    200: '#E5E6EB',
                    300: '#C9CDD4',
                    400: '#86909C',
                    500: '#4E5969',
                    600: '#272E3B',
                    700: '#1D2129',
                },
                success: '#00B42A',
                warning: '#FF7D00',
                danger: '#F53F3F',
                pending: '#FF7D00',   
                approved: '#00B42A', 
            },
            fontFamily: {
                inter: ['Inter', 'system-ui', 'sans-serif'],
            },
            boxShadow: {
                'card': '0 4px 20px rgba(0, 0, 0, 0.08)',
                'hover': '0 8px 30px rgba(0, 0, 0, 0.12)',
            }
        },
    },
    plugins: [],
}