const COUNTRY = 'BI';
const BANK_CODE = 'OWLBANK';

// Letters become numbers (A = 10 ... Z = 35), as the IBAN standard requires
function toDigits(value: string): string {
  return [...value].map((char) => (/[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char)).join('');
}

// Fictitious IBAN with valid check digits (ISO 13616, modulo 97)
export function generateIban(): string {
  const accountNumber = Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join('');
  const bban = BANK_CODE + accountNumber;
  const remainder = BigInt(toDigits(`${bban}${COUNTRY}00`)) % 97n;
  const checkDigits = String(98n - remainder).padStart(2, '0');
  return `${COUNTRY}${checkDigits}${bban}`;
}