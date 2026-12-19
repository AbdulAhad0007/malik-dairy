export default function PrivacyPage() {
  return (
    <main className="container prose fade-up">
      <h1>Privacy Policy</h1>
      <div className="updated">Last updated: December 2026</div>

      <p>
        Malik Dairy respects your privacy and is committed to protecting the personal information you
        share when using our Android application and website.
      </p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li><strong>Account Information:</strong> Full name, mobile number, and OTP verification records.</li>
        <li><strong>Delivery Details:</strong> Saved addresses, landmarks, pincodes, and optional GPS coordinates for accurate doorstep delivery.</li>
        <li><strong>Order & Payment Records:</strong> Milk quantities ordered, order timestamps, payment status, and gateway transaction references.</li>
        <li><strong>Delivery Partner Location:</strong> Collected strictly during active delivery sessions for live tracking.</li>
      </ul>

      <h2>2. How We Use Your Information</h2>
      <p>
        We use your data exclusively to process and deliver milk orders, handle bulk milk requests,
        send order and payment notifications, verify transactions securely, and maintain service reliability.
      </p>

      <h2>3. Data Security & Access</h2>
      <p>
        All data is protected using encrypted transport, server-side authorization, and strict database
        Row Level Security policies so customers can only access their own orders, addresses, and payments.
      </p>
    </main>
  );
}
