import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return { passwordSalt: salt, passwordHash: hash };
}

export function verifyPassword(password, user) {
  if (typeof password !== 'string' || !user?.passwordSalt || !user?.passwordHash) return false;
  const expected = Buffer.from(user.passwordHash, 'hex');
  if (expected.length === 0) return false;
  const actual = scryptSync(password, user.passwordSalt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
