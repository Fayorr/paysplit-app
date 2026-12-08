import type { NigeriaIdentityProvider, NigeriaSandboxStage } from "@paysplit/contracts/identity-verification";

import { createSupabaseServiceClient } from "../../lib/supabase-service-client.js";
import { ApiError } from "../../middleware/api-errors.js";

export function nigeriaSandboxProgressRepository(userId: string, provider: NigeriaIdentityProvider) {
  const client = createSupabaseServiceClient();
  const table = () => client.from("nigeria_sandbox_verification_progress");
  const owner = { user_id: userId, provider };

  async function read(): Promise<NigeriaSandboxStage> {
    const { data, error } = await table().select("stage").match(owner).maybeSingle();
    if (error) throw new ApiError(503, "Could not load your sandbox verification progress.");
    return data?.stage ?? "identity";
  }

  return {
    read,
    async recordIdentity() {
      const { error } = await table().upsert({ ...owner, stage: "liveness" },
        { onConflict: "user_id,provider", ignoreDuplicates: true });
      if (error) throw new ApiError(503, "Could not save your sandbox identity check.");
      return read();
    },
    async recordLiveness() {
      const { error } = await table().update({ stage: "complete" }).match({ ...owner, stage: "liveness" });
      if (error) throw new ApiError(503, "Could not save your sandbox liveness check.");
      const stage = await read();
      if (stage !== "complete") throw new ApiError(503, "Could not confirm sandbox verification completion.");
      return stage;
    },
  };
}
