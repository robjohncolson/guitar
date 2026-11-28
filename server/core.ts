// Account primitives shared by the API: input validation, password hashing, session tokens and cookies.
// Mirrors SEI Study Lab's password mode (scrypt N=32768, 30-day httpOnly sessions), adapted for open sign-up.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const PROGRESS_KEYS = ['guitar.trainer.v1', 'guitar.practice.v1', 'piece.trainer.v1'] as const;
export type ProgressKey = (typeof PROGRESS_KEYS)[number];
export const isProgressKey = (key: unknown): key is ProgressKey =>
  typeof key === 'string' && (PROGRESS_KEYS as readonly string[]).includes(key);

export const LIMITS = {
  progressBytes: 512 * 1024,
  pieceBytes: 2 * 1024 * 1024,
  piecesPerUser: 30,
  sessionsPerUser: 20,
  /** Failed sign-ins (or account deletions) allowed per window. */
  failuresPerUser: 10,
  failuresPerIp: 30,
  signupsPerIp: 5,
  failureWindowMs: 15 * 60 * 1000,
  signupWindowMs: 60 * 60 * 1000,
} as const;

export const GENERIC_SIGNIN_ERROR = 'Username or password is incorrect.';
export const RATE_LIMIT_ERROR = 'Too many attempts. Please wait a few minutes and try again.';

export function normalizeUsername(value: unknown): string {
  if (typeof value !== 'string')
    throw new ApiError(400, 'Usernames are 3–32 characters: lowercase letters, numbers, _ or -.');
  const name = value.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,32}$/.test(name))
    throw new ApiError(400, 'Usernames are 3–32 characters: lowercase letters, numbers, _ or -.');
  return name;
}

export function validatePassword(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length < 10 ||
    value.length > 200 ||
    !/\S/u.test(value) ||
    Buffer.byteLength(value, 'utf8') > 800
  ) {
    throw new ApiError(400, 'Passwords need at least 10 characters (200 at most).');
  }
  return value;
}

export const DEFAULT_SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
/** Cost used by this process. Production always runs at DEFAULT_SCRYPT_N; tests may lower it. */
let scryptN = DEFAULT_SCRYPT_N;

const prefixFor = (n: number) => `scrypt$${n}$${SCRYPT_R}$${SCRYPT_P}$`;
const STORED_FORMAT = /^scrypt\$(\d+)\$8\$1\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/;
const dummyHash = (n: number) =>
  `${prefixFor(n)}${Buffer.alloc(16).toString('base64url')}$${Buffer.alloc(32).toString('base64url')}`;

/**
 * Test-only: lowers the scrypt cost so the server suites stay fast under full parallel load.
 * Honoured only inside Vitest, and `null` restores the production cost. Production hashing always
 * uses DEFAULT_SCRYPT_N; nothing in the app calls this.
 */
export function setScryptCostForTests(n: number | null): void {
  if (!process.env.VITEST) throw new Error('setScryptCostForTests is only available under Vitest.');
  if (n === null) {
    scryptN = DEFAULT_SCRYPT_N;
    return;
  }
  if (!Number.isInteger(n) || n < 2 || (n & (n - 1)) !== 0)
    throw new Error('The test scrypt cost must be a power of two of at least 2.');
  scryptN = n;
}

const derive = (password: string, salt: Buffer, n = scryptN): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(password, salt, 32, { N: n, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });

export async function hashPassword(password: string): Promise<string> {
  validatePassword(password);
  const salt = randomBytes(16);
  return `${prefixFor(scryptN)}${salt.toString('base64url')}$${(await derive(password, salt)).toString('base64url')}`;
}

export async function verifyPassword(password: string, stored?: string | null): Promise<boolean> {
  const real = typeof stored === 'string' ? stored.match(STORED_FORMAT) : null;
  // Accept only the production cost and the current in-process cost, so a stored string can never
  // ask for an enormous N. Unknown usernames still pay one full scrypt so response time does not
  // reveal which accounts exist.
  const storedN = real ? Number(real[1]) : null;
  const usable = real && storedN !== null && (storedN === DEFAULT_SCRYPT_N || storedN === scryptN);
  const parts = (usable ? real : dummyHash(scryptN).match(STORED_FORMAT))!;
  const actual = await derive(password, Buffer.from(parts[2], 'base64url'), usable ? storedN! : scryptN);
  return timingSafeEqual(actual, Buffer.from(parts[3], 'base64url')) && Boolean(usable);
}

export const SESSION_SECONDS = 30 * 24 * 60 * 60;
export const newSessionToken = () => randomBytes(32).toString('base64url');
/** Tokens carry 256 random bits, so a plain SHA-256 is enough; only the hash is stored. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const hashIp = (ip: string) => createHash('sha256').update(`guitar-ip:${ip}`).digest('hex').slice(0, 32);
const validToken = (token: string) => token.length === 43 && /^[A-Za-z0-9_-]+$/.test(token);

export function cookieName(secure: boolean) {
  return secure ? '__Host-guitar_session' : 'guitar_session';
}

export function sessionCookie(secure: boolean, token: string | null): string {
  if (token !== null && !validToken(token)) throw new Error('Invalid session token');
  return `${cookieName(secure)}=${token ?? ''}; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax; Path=/; Max-Age=${token === null ? 0 : SESSION_SECONDS}`;
}

export function readSessionCookie(secure: boolean, header?: string): string | null {
  const name = cookieName(secure);
  const values = (header ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${name}=`));
  if (values.length !== 1) return null;
  const value = values[0].slice(name.length + 1);
  return validToken(value) ? value : null;
}

export function validatePieceId(value: unknown): string {
  if (typeof value !== 'string' || !/^mine:[A-Za-z0-9_-]{0,60}$/.test(value))
    throw new ApiError(400, 'Invalid piece id.');
  return value;
}

/** Serialised size of a JSON progress value, enforced before it reaches the database. */
export function progressValue(value: unknown): string {
  if (value === undefined || value === null || typeof value !== 'object')
    throw new ApiError(400, 'Progress must be a JSON object.');
  const text = JSON.stringify(value);
  if (Buffer.byteLength(text, 'utf8') > LIMITS.progressBytes)
    throw new ApiError(413, 'That progress is too large to save.');
  return text;
}

export function pieceText(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) throw new ApiError(400, 'Piece text is missing.');
  if (Buffer.byteLength(value, 'utf8') > LIMITS.pieceBytes)
    throw new ApiError(413, 'That piece is too large to save (2 MB at most).');
  if (value.includes('\u0000')) throw new ApiError(400, 'Piece text is invalid.');
  return value;
}

/** Client clocks can be wrong; never accept timestamps from the future (beyond a small skew) or before 2020. */
export function clientTimestamp(value: unknown, now: Date): Date {
  const parsed = typeof value === 'string' ? new Date(value) : new Date(NaN);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() < Date.UTC(2020, 0, 1)) return now;
  return parsed.getTime() > now.getTime() + 5 * 60 * 1000 ? now : parsed;
}
