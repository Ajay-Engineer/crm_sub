/**
 * The Suburb Experts palette, moved out of the CDN script tag in the prototype
 * and into a real config. The values are unchanged, so every class in the ported
 * components resolves to the same colour it did before.
 */
import containerQueries from '@tailwindcss/container-queries';

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      /**
       * Container breakpoints set to the same pixel values as the viewport ones.
       *
       * The plugin defaults are much smaller: @md is 28rem, not 768px. Swapping
       * md: for @md: without this would silently change every breakpoint in the
       * application, which looks like a working conversion and is not one.
       */
      containers: { sm: '640px', md: '768px', lg: '1024px', xl: '1280px' },
      fontFamily: { sans: ['Raleway', 'system-ui', 'sans-serif'] },
      colors: {
        se:   { primary: '#8F714A', hover: '#7A5F3E', soft: '#F3EDE5',
                gold: '#DEB887', dark: '#1A1714' },
        app:  { bg: '#FAFAF9', surface: '#FFFFFF', sunken: '#F4F4F3' },
        line: { DEFAULT: '#E5E4E1', strong: '#D3D1CC' },
        ink:  { DEFAULT: '#1B1B1B', muted: '#5E5E5E', subtle: '#8A8782' },
        st:   { hot: '#C2410C', warm: '#B45309', cold: '#6B7280',
                ok: '#15803D', bad: '#B91C1C', info: '#1D4ED8' }
      }
    }
  },
  plugins: [containerQueries]
};
