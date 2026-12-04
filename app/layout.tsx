import type { Metadata, Viewport } from 'next';
import { Manrope } from 'next/font/google';
import './globals.css';
import { themeScript } from '@/lib/theme';

const manrope = Manrope({ subsets: ['latin', 'cyrillic'], variable: '--font-main', weight: ['400', '500', '600', '700'] });

export const metadata: Metadata = {
  title: 'Квіз на ДН',
  description: 'Квіз з телефонів: заходь за QR кодом і відповідай швидше за всіх',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#181818',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk" className={manrope.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
