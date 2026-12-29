/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // afip solo corre en Linux (Vercel). Excluido del bundle de webpack.
  serverExternalPackages: ['soap', 'node-forge'],
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = [
        ...(Array.isArray(config.externals) ? config.externals : []),
        'soap',
        'node-forge',
      ];
    }
    return config;
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '100mb'
    }
  },
  // Las fotos no pasan por el optimizador de Vercel: el plan gratis trae 5.000
  // transformaciones por mes y al pasarse respondía 402, con lo que las fotos
  // de los productos nuevos no cargaban. Salen directo de Supabase, con una
  // miniatura para las tarjetas (ver lib/images/loader.ts).
  images: {
    loader: 'custom',
    loaderFile: './lib/images/loader.ts',
    deviceSizes: [390, 640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  compress: true,
  poweredByHeader: false,
  swcMinify: true,
  productionBrowserSourceMaps: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin'
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // Payway: decidir.js se carga de live.decidir.com y crea el token de la tarjeta ahí (o en el sandbox).
              // Su control de fraude (Cybersource) suma la huella del dispositivo de online-metrix.net
              "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://accounts.google.com https://apis.google.com https://connect.facebook.net https://live.decidir.com https://*.online-metrix.net",
              "style-src 'self' 'unsafe-inline' https://accounts.google.com https://fonts.googleapis.com",
              "img-src 'self' data: https: blob:",
              "font-src 'self' data: https://fonts.gstatic.com",
              "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://accounts.google.com https://dolarapi.com https://www.facebook.com https://live.decidir.com https://developers.decidir.com https://*.online-metrix.net",
              // El píxel de Meta manda los eventos con un formulario dentro de un marco oculto:
              // sin www.facebook.com en frame-src y en form-action no sale ninguno
              "frame-src https://accounts.google.com https://*.online-metrix.net https://www.facebook.com",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self' https://www.facebook.com",
              "frame-ancestors 'none'",
              "upgrade-insecure-requests"
            ].join('; ')
          }
        ]
      }
    ];
  }
};

export default nextConfig;



