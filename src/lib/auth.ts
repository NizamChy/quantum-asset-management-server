// Checks a Firebase ID token against Google's public keys; no service account needed.
import { createRemoteJWKSet, jwtVerify } from "jose";
import { firebaseProjectId } from "../config/env";

export interface AuthUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export type VerifyToken = (token: string) => Promise<AuthUser>;

const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

export const verifyToken: VerifyToken = async (token) => {
  const { payload } = await jwtVerify(token, keys, {
    issuer: `https://securetoken.google.com/${firebaseProjectId}`,
    audience: firebaseProjectId,
    algorithms: ["RS256"],
  });
  if (!payload.sub) throw new Error("Token has no subject");
  return {
    uid: payload.sub,
    email: payload.email as string | undefined,
    emailVerified: payload.email_verified === true,
    name: payload.name as string | undefined,
    picture: payload.picture as string | undefined,
  };
};
