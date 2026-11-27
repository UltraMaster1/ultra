// Runs once when the server starts: a missing or invalid setting stops the server at boot,
// not on the first request.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { serverEnv } = await import("@/env");
    serverEnv();
  }
}
