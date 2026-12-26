// Built to /albums/manifest.webmanifest: lets the albums be added to a phone's home screen as an app.
import { name } from '../../albums/name';

export const GET = () => new Response(JSON.stringify({
  id: '/albums',
  name,
  short_name: name,
  start_url: '/albums',
  scope: '/albums',
  display: 'standalone',
  background_color: '#0e0e0f',
  theme_color: '#262628',
  icons: [
    { src: '/albums/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/albums/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
}));
