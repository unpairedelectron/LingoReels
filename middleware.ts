export { default } from "next-auth/middleware";

// Protect creator routes and sensitive APIs; keep feed/download/health public
export const config = {
  matcher: [
    "/upload",
    "/profile",
    "/api/upload",
    "/api/process",
    "/api/job/:path*",
  ],
};
