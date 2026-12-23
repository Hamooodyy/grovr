import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/privacy",
  // Link preview image, fetched by LinkedIn, iMessage and others without signing in
  "/opengraph-image(.*)",
  // Landing page app screenshots and demo video
  "/steps(.*)",
  // The only API routes open without signing in. Every other /api route needs a signed-in user here,
  // in addition to the requireUser() check inside each route, so a new route can't be left open by mistake.
  "/api/health",
  "/api/search(.*)",
  "/api/waitlist",
  // Called by Vercel's scheduler, not a user; each route checks the CRON_SECRET itself
  "/api/cron/(.*)",
]);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
