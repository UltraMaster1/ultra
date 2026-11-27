// Runs once when the server starts. A missing or invalid setting stops the process at boot
// (exit 1), instead of a server that stays up and answers every request with an error.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { serverEnv } = await import("@/env");
    try {
      serverEnv();
    } catch (error) {
      console.error(`[ultra] Refusing to start: ${(error as Error).message}`);
      process.exit(1);
    }
  }
}
