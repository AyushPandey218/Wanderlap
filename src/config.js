// Google sign-in: paste the *Web application* OAuth client ID from Google Cloud Console here.
// (Client IDs are public identifiers, not secrets.) Leave empty to build without sign-in.
// Setup steps: docs/GOOGLE_SETUP.md
export const GOOGLE_WEB_CLIENT_ID = import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID || "";
