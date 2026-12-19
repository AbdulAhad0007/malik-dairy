export default function TermsPage() {
  return (
    <main className="container prose fade-up">
      <h1>Terms & Conditions</h1>
      <div className="updated">Last updated: December 2026</div>

      <p>
        By accessing or placing an order through the Malik Dairy Android application or website, you
        agree to the following terms and conditions.
      </p>

      <h2>1. Orders & Pricing</h2>
      <ul>
        <li>Milk rates are displayed per litre and may be updated by Malik Dairy management at any time.</li>
        <li>Confirmed orders retain the price snapshot active at the time the order was placed.</li>
        <li>Bulk milk requests are reviewed manually and are not confirmed orders until accepted by an administrator.</li>
      </ul>

      <h2>2. Payments & Refunds</h2>
      <ul>
        <li>Online payments are processed through Cashfree Payments. Orders are marked Paid only after verified server-side confirmation.</li>
        <li>Cash orders remain unpaid until confirmed by Malik Dairy staff or the assigned delivery partner.</li>
        <li>Cancellations are permitted before milk is prepared or dispatched, according to order status rules in the app.</li>
      </ul>

      <h2>3. Delivery & Self Pickup</h2>
      <p>
        Estimated arrival times are provided for convenience and may vary due to road conditions or weather.
        For self-pickup orders, collect milk from <strong>Samar Colony Near D block</strong> during your selected slot.
      </p>
    </main>
  );
}
