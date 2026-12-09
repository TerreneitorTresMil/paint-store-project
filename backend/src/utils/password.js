import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';

const SALT_ROUNDS = 10;
const BCRYPT_HASH_REGEX = /^\$2[aby]\$\d{2}\$/;

export const hashPassword = async (plainPassword) => {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
};

export const comparePassword = async (plainPassword, hashedPassword) => {
  return bcrypt.compare(plainPassword, hashedPassword);
};

const LOWERCASE = 'abcdefghijkmnopqrstuvwxyz';
const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%&*?';
const ALL_CHARS = LOWERCASE + UPPERCASE + DIGITS + SYMBOLS;

const pickRandom = (chars) => chars[randomInt(chars.length)];

/**
 * Generates a cryptographically secure temporary password (default 12 chars)
 * with at least one lowercase, uppercase, digit and symbol.
 * Ambiguous characters (0/O, 1/l/I) are excluded for readability in emails.
 */
export const generateTemporaryPassword = (length = 12) => {
  const size = Math.min(Math.max(length, 8), 72);
  const chars = [
    pickRandom(LOWERCASE),
    pickRandom(UPPERCASE),
    pickRandom(DIGITS),
    pickRandom(SYMBOLS),
  ];

  while (chars.length < size) {
    chars.push(pickRandom(ALL_CHARS));
  }

  // Fisher-Yates shuffle with secure randomness
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
};

export const isBcryptHash = (value) => {
  return typeof value === 'string' && BCRYPT_HASH_REGEX.test(value);
};
