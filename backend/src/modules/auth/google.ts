import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

/** The facts we trust from Google after the ID token's signature, audience and expiry are checked. */
export interface GoogleIdentity {
  /** Google's stable account ID. Unlike the email, it never changes. */
  sub: string;
  email: string;
  name: string;
}

export type GoogleVerifier = (idToken: string) => Promise<GoogleIdentity>;

let client: OAuth2Client | undefined;

/**
 * Verifies a Google Identity Services ID token (a JWT the browser got from Google's button):
 * signature against Google's rotating public keys, issuer, expiry, and audience = OUR client ID,
 * so a token minted for another website can't be replayed here.
 */
const verifyWithGoogle: GoogleVerifier = async idToken => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Google sign-in is not configured');
  }
  client ??= new OAuth2Client();
  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
    payload = ticket.getPayload();
  } catch {
    throw ApiError.unauthorized('Google sign-in failed. Please try again.');
  }
  if (!payload?.sub || !payload.email)
    throw ApiError.unauthorized('Google sign-in failed. Please try again.');
  // Only a verified address proves the person owns this email, which is what account linking relies on.
  if (!payload.email_verified) throw ApiError.unauthorized('Your Google email address is not verified');
  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    name: (payload.name?.trim() || payload.email.split('@')[0]!).slice(0, 80),
  };
};

let verifier: GoogleVerifier = verifyWithGoogle;

export const verifyGoogleIdToken: GoogleVerifier = idToken => verifier(idToken);

/** Tests replace Google with a stub (no network). Pass nothing to restore the real verifier. */
export function setGoogleVerifierForTests(stub?: GoogleVerifier) {
  verifier = stub ?? verifyWithGoogle;
}
