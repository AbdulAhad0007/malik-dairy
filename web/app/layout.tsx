import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://malikdairy-web.vercel.app'),
  title: {
    default: 'Malik Dairy — Fresh Milk Delivered Daily | Freshness You Can Trust',
    template: '%s | Malik Dairy',
  },
  description:
    'Order pure, farm-fresh milk daily from Malik Dairy (Samar Colony Near D block). Transparent rate ₹90/Litre, home delivery, self-pickup, and bulk milk requests.',
  keywords: [
    'Malik Dairy',
    'fresh milk delivery',
    'Samar Colony Near D block',
    'pure milk',
    'daily milk subscription',
    'bulk milk order',
    'dairy near me',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://malikdairy-web.vercel.app',
    siteName: 'Malik Dairy',
    title: 'Malik Dairy — Fresh Milk Delivered Daily',
    description:
      'Pure, unadulterated fresh milk delivered daily from Samar Colony Near D block at ₹90/Litre.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Malik Dairy — Freshness You Can Trust',
    description: 'Order fresh daily milk online at ₹90/Litre from Malik Dairy.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="nav">
          <div className="container nav-inner">
            <Link href="/" className="brand">
              <svg width="32" height="32" viewBox="0 0 64 64" fill="none" aria-hidden="true">
                <path
                  d="M32 6C32 6 12 28.5 12 41C12 52.0457 20.9543 60 32 60C43.0457 60 52 52.0457 52 41C52 28.5 32 6 32 6Z"
                  fill="#102B21"
                />
                <path
                  d="M27.5 44C28.5 36.5 33 32 38.5 29.5C37.2 37.2 33.8 42.2 27.5 44Z"
                  fill="#FFFFFF"
                />
              </svg>
              <div>
                <div className="brand-name">Malik Dairy</div>
                <div className="brand-tag">Freshness You Can Trust</div>
              </div>
            </Link>
            <nav className="nav-links" aria-label="Primary navigation">
              <Link href="/">Home</Link>
              <Link href="/about">About</Link>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
            </nav>
          </div>
        </header>

        {children}

        <footer className="footer">
          <div className="container footer-inner">
            <div>© 2026 Malik Dairy • Samar Colony Near D block</div>
            <div className="footer-links">
              <Link href="/about">About</Link>
              <Link href="/privacy">Privacy Policy</Link>
              <Link href="/terms">Terms & Conditions</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
