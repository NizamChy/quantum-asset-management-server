import "dotenv/config";

export const env = process.env;
export const port = env.PORT || 5000;
export const firebaseProjectId = env.FIREBASE_PROJECT_ID || "quantum-asset";

// Comma-separated emails that are always admins. They can promote other users.
export const ADMIN_EMAILS = (env.ADMIN_EMAILS || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

export const ALLOWED_ORIGINS = [
  "https://quantum-asset.web.app",
  "https://quantum-asset.firebaseapp.com",
  "http://localhost:5173",
  "http://localhost:4173",
];
