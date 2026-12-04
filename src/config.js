// Google sign-in: paste the *Web application* OAuth client ID from Google Cloud Console here.
// (Client IDs are public identifiers, not secrets.) Leave empty to build without sign-in.
// Setup steps: docs/GOOGLE_SETUP.md
export const GOOGLE_WEB_CLIENT_ID = import.meta.env?.VITE_GOOGLE_WEB_CLIENT_ID || "";

// GitHub repository whose releases the app checks for updates.
export const GITHUB_REPO = "AyushPandey218/wanderlap";
// eslint-disable-next-line no-undef
export const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.0.0";
