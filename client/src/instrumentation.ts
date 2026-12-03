// Runs once when the server starts: compiles the chef graph, opens and verifies the Postgres checkpointer, warms the
// search pool and checks Redis, Convex and the model keys, printing one line per check. The graph and pools live on
// globalThis, so the route handlers reuse exactly these instances.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { bootChef } = await import("./chef/boot");
  await bootChef();
}
