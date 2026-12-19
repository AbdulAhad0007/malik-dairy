import Link from 'next/link';

const RATES = [
  { label: '500 ml', price: 45 },
  { label: '1 Litre', price: 90 },
  { label: '2 Litres', price: 180 },
  { label: '3 Litres', price: 270 },
  { label: '5 Litres', price: 450 },
  { label: '10 Litres', price: 900 },
];

export default function HomePage() {
  return (
    <main className="container">
      <section className="hero">
        <div className="fade-up">
          <span className="eyebrow">Daily Farm-Fresh Milk</span>
          <h1>
            Fresh Milk,
            <br />
            Every Day.
          </h1>
          <p>
            Pure, unadulterated milk delivered directly to your doorstep from Samar Colony Near D block.
            Simple ordering, transparent rates, and live delivery tracking in one Android app.
          </p>

          <div className="rate-highlight">
            <span className="amount">₹90</span>
            <span className="unit">per Litre • Current Rate</span>
          </div>

          <div className="btn-row">
            <a href="#rates" className="btn btn-primary">
              View Milk Rates
            </a>
            <Link href="/about" className="btn btn-outline">
              About Malik Dairy
            </Link>
          </div>
        </div>

        <div className="bottle-stage fade-up">
          <svg
            className="bottle-float"
            width="190"
            height="270"
            viewBox="0 0 190 270"
            fill="none"
            aria-label="Animated minimal milk bottle"
          >
            <rect x="66" y="12" width="58" height="22" rx="6" fill="#174D38" />
            <path
              d="M72 34H118V66C118 76 144 88 144 114V232C144 246 132 256 118 256H72C58 256 46 246 46 232V114C46 88 72 76 72 66V34Z"
              fill="#FFFFFF"
              stroke="#102B21"
              strokeWidth="3.5"
            />
            <defs>
              <clipPath id="bottleClip">
                <path d="M51 116C51 92 77 80 77 68V39H113V68C113 80 139 92 139 116V230C139 242 129 251 116 251H74C61 251 51 242 51 230V116Z" />
              </clipPath>
            </defs>
            <g clipPath="url(#bottleClip)">
              <path
                className="milk-wave"
                d="M30 138 Q 62 126, 95 138 T 160 138 L 160 260 L 30 260 Z"
                fill="#EDF3EF"
              />
              <path
                className="milk-wave"
                d="M30 148 Q 65 158, 95 148 T 160 148 L 160 260 L 30 260 Z"
                fill="#174D38"
                opacity="0.08"
              />
            </g>
            <path
              d="M95 162C95 162 79 180 79 190C79 198.837 86.1634 206 95 206C103.837 206 111 198.837 111 190C111 180 95 162 95 162Z"
              fill="#102B21"
            />
            <path
              d="M91.4 193.2C92.2 187.2 95.8 183.6 100.2 181.6C99.1 187.8 96.4 191.8 91.4 193.2Z"
              fill="#FFFFFF"
            />
            <text
              x="95"
              y="229"
              textAnchor="middle"
              fill="#102B21"
              fontFamily="Inter, sans-serif"
              fontSize="11"
              fontWeight="700"
              letterSpacing="1.6"
            >
              FRESH MILK
            </text>
          </svg>
        </div>
      </section>

      <section className="section" id="rates">
        <h2>Fresh Milk Rates</h2>
        <p className="section-sub">
          Choose the quantity that suits your needs. Prices scale directly from our ₹90/Litre base rate.
        </p>

        <div className="price-list">
          {RATES.map((item) => (
            <div className="price-row" key={item.label}>
              <div>
                <div className="price-qty">{item.label}</div>
                <div className="price-desc">Pure and fresh daily milk</div>
              </div>
              <div className="price-val">₹{item.price}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Why Malik Dairy</h2>
        <p className="section-sub">Built for reliability, transparency, and effortless daily ordering.</p>
        <div className="grid-3">
          <div className="info-card">
            <h3>Single Pure Product</h3>
            <p>We focus exclusively on delivering fresh, pure daily milk with consistent quality.</p>
          </div>
          <div className="info-card">
            <h3>Live Delivery Tracking</h3>
            <p>Track your assigned delivery partner live from dairy pickup right to your doorstep.</p>
          </div>
          <div className="info-card">
            <h3>Bulk Milk Requests</h3>
            <p>Need milk for events or larger orders? Submit a bulk request inside the app for a custom quote.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
