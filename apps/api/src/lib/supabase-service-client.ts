import { createClient } from "@supabase/supabase-js";

import { ApiError } from "../middleware/api-errors.js";

export function createSupabaseServiceClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) throw new ApiError(503, "PaySplit is temporarily unable to save changes.");

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
