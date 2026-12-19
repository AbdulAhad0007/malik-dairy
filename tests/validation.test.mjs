import assert from 'node:assert/strict';
import test from 'node:test';

function normalizeMobile(raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  return null;
}

function isOtpAcceptable(otp, isDevOtpMode) {
  const trimmed = String(otp ?? '').trim();
  return /^\d{6}$/.test(trimmed) || (isDevOtpMode && trimmed === '1234');
}

function calculateMilkPrice(pricePerLitre, quantityMl) {
  return Number(((pricePerLitre * quantityMl) / 1000).toFixed(2));
}

test('Mobile number validation accepts valid 10-digit and +91 numbers', () => {
  assert.equal(normalizeMobile('9876543210'), '+919876543210');
  assert.equal(normalizeMobile('+91 98765 43210'), '+919876543210');
  assert.equal(normalizeMobile('1234567890'), null);
  assert.equal(normalizeMobile('98765'), null);
});

test('OTP validation allows 1234 in dev mode and enforces 6 digits in production', () => {
  assert.equal(isOtpAcceptable('1234', true), true);
  assert.equal(isOtpAcceptable('1234', false), false);
  assert.equal(isOtpAcceptable('654321', false), true);
  assert.equal(isOtpAcceptable('12ab56', false), false);
});

test('Milk price calculation at ₹90/L for all standard quantities', () => {
  assert.equal(calculateMilkPrice(90, 250), 22.5);
  assert.equal(calculateMilkPrice(90, 500), 45);
  assert.equal(calculateMilkPrice(90, 1000), 90);
  assert.equal(calculateMilkPrice(90, 2000), 180);
  assert.equal(calculateMilkPrice(90, 5000), 450);
});
