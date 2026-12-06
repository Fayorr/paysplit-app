export const apiOrigin = process.env.PAYSPLIT_API_ORIGIN?.trim() ||
  (process.env.VERCEL === "1" ? null : "http://127.0.0.1:4000");
