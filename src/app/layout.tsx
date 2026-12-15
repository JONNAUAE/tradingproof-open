import type { Metadata, Viewport } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
import './globals.css'
import '@/open/open.css'
import { OpenProviders } from '@/open/OpenProviders'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // The app ships its own EN/ES texts; browser auto-translation rewrites the DOM under React.
  other: { google: 'notranslate' },
  title: 'TradingProof Open — order flow charts for any CoinGecko token',
  description:
    'Open-source charting software by TradingProof: candles, drawing tools, technical indicators and live ' +
    'on-chain order flow (footprint, big trades, delta and CVD) for any CoinGecko token.',
  applicationName: 'TradingProof Open',
  icons: { icon: '/tradingproof-icon.svg' },
  robots: { index: true, follow: true },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0D1117',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale()
  const messages = await getMessages()
  return (
    // next-themes sets the `dark` / `light` class on <html>; the server render has none.
    <html lang={locale} translate="no" suppressHydrationWarning>
      <body className="bg-bg-primary text-text-primary antialiased overscroll-none">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <OpenProviders>{children}</OpenProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
