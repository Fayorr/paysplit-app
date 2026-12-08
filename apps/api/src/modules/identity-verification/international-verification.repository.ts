import { randomUUID } from "node:crypto";

import type { ProfileCountry } from "@paysplit/contracts/profile";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";

type Reservation = {
  request_id: string;
  session_id: string | null;
  session_url: string | null;
};

export function internationalVerificationRepository(userId: string, country: ProfileCountry) {
  const table = () => createSupabaseServiceClient().from("international_verification_sessions");
  const owner = { user_id: userId, country };

  async function read(): Promise<Reservation | null> {
    const { data, error } = await table().select("request_id, session_id, session_url").match(owner).maybeSingle();
    if (error) throw new ApiError(503, "Could not load your verification session.");
    return data;
  }

  return {
    read,
    async reserve(existing: Reservation | null) {
      if (existing) {
        const { error } = await table().update({ request_id: randomUUID(), session_id: null, session_url: null })
          .match({ ...owner, request_id: existing.request_id });
        if (error) throw new ApiError(503, "Could not renew your verification session.");
      } else {
        const { error } = await table().upsert(owner, { onConflict: "user_id,country", ignoreDuplicates: true });
        if (error) throw new ApiError(503, "Could not reserve your verification session.");
      }
      const reservation = await read();
      if (!reservation) throw new ApiError(503, "Could not confirm the verification reservation.");
      return reservation;
    },
    async attach(requestId: string, session: { id: string; url: string }) {
      const { data, error } = await table().update({ session_id: session.id, session_url: session.url })
        .match({ ...owner, request_id: requestId }).select("session_id").maybeSingle();
      if (error || !data) throw new ApiError(503, "Could not save your verification session. Try again shortly.");
    },
  };
}
