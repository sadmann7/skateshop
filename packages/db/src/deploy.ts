if (process.env.VERCEL_ENV === "production") {
  await import("./migrate.ts");
} else {
  console.log("Skipping migrations outside Vercel production.");
}
