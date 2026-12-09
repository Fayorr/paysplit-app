import { planAllocations } from "@paysplit/contracts/split-allocations";
import type { SplitDestination, SplitRule, SplitRuleSettings, SplitRuleStatusInput } from "@paysplit/contracts/split-rules";
import { z } from "zod";

import { ApiError } from "../../middleware/api-errors.js";
import { isSandboxEnabled } from "../../middleware/sandbox-access.js";
import type { VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { beneficiaryRepository } from "../beneficiaries/beneficiary.repository.js";
import { getIdentityVerificationProgress } from "../identity-verification/identity-verification.service.js";
import { walletRepository } from "../wallets/wallet.repository.js";
import { getWallet, listWallets } from "../wallets/wallet.service.js";
import { splitRuleRepository } from "./split-rule.repository.js";

type Session = VerifiedSessionLocals["session"];
const uuid = z.uuid();

export async function overview(session: Session) {
  const [rules, wallets, beneficiaries] = await Promise.all([
    splitRuleRepository(session).list(),
    listWallets(walletRepository(session)),
    beneficiaryRepository(session).list(),
  ]);

  if (rules.error) throw new ApiError(503, "Could not load your split rules. Try again shortly.");

  return {
    rules: rules.data.filter((rule) => "walletId" in rule),
    wallets: wallets.map(({ id, name, category }) => ({ id, name, category })),
    beneficiaryRules: rules.data.filter((rule) => "beneficiaryId" in rule),
    beneficiaries: beneficiaries.map(({ id, name, category, accountLastFour }) => ({ id, name, category, accountLastFour })),
  };
}

export async function preview(session: Session, amountMinor: number) {
  const { rules, beneficiaryRules, wallets, beneficiaries } = await overview(session);
  const walletNames = new Map(wallets.map(({ id, name }) => [id, name]));
  const beneficiaryNames = new Map(beneficiaries.map(({ id, name }) => [id, name]));

  const previewRules = [...rules, ...beneficiaryRules].filter((rule) => rule.status !== "paused");
  return planAllocations(previewRules, amountMinor, ({ kind, id }) =>
    kind === "wallet" ? walletNames.get(id) ?? "Wallet" : beneficiaryNames.get(id) ?? "Beneficiary");
}

export async function walletRule(session: Session, id: unknown) {
  const wallet = await getWallet(walletRepository(session), id);
  const { data, error } = await splitRuleRepository(session).find({ kind: "wallet", id: wallet.id });
  if (error) throw new ApiError(503, "Could not load this draft. Try again shortly.");
  return { wallet, rule: data && "walletId" in data ? data : null };
}

function findBeneficiary(session: Session, id: unknown) {
  const parsed = uuid.safeParse(id);
  if (!parsed.success) throw new ApiError(404, "Beneficiary not found.");
  return beneficiaryRepository(session).find(parsed.data);
}

export async function beneficiaryRule(session: Session, id: unknown) {
  const beneficiary = await findBeneficiary(session, id);
  const { data, error } = await splitRuleRepository(session).find({ kind: "beneficiary", id: beneficiary.id });
  if (error) throw new ApiError(503, "Could not load this draft. Try again shortly.");
  return { beneficiary, rule: data && "beneficiaryId" in data ? data : null };
}

async function ownedDestination(session: Session, kind: SplitDestination["kind"], id: unknown): Promise<SplitDestination> {
  const destination = kind === "wallet" ? await getWallet(walletRepository(session), id) : await findBeneficiary(session, id);
  return { kind, id: destination.id };
}

function matches(saved: SplitRule, input: SplitRuleSettings) {
  if (saved.name !== input.name || saved.priority !== input.priority) return false;

  const { allocation } = input;
  if (allocation.method === "fixed") {
    return saved.allocation.method === "fixed" && saved.allocation.amountMinor === allocation.amountMinor;
  }
  return saved.allocation.method === "percentage" && saved.allocation.basisPoints === allocation.basisPoints;
}

export async function createDraft(session: Session, kind: SplitDestination["kind"], id: unknown, settings: SplitRuleSettings) {
  const destination = await ownedDestination(session, kind, id);
  const repository = splitRuleRepository(session);
  const created = await repository.create(destination, settings);

  if (created.error?.code === "23503") throw new ApiError(404, "This destination is no longer available.");
  if (created.error) throw new ApiError(503, "Could not create this draft. Try again shortly.");
  if (created.data) return { rule: created.data, created: true };

  const existing = await repository.find(destination);
  if (existing.error) throw new ApiError(503, "Could not confirm this draft. Try again shortly.");
  if (existing.data && matches(existing.data, settings)) {
    return { rule: existing.data, created: false };
  }
  throw new ApiError(409, "This destination already has a split rule. Reopen it to edit the saved rule.");
}

export async function updateRule(session: Session, kind: SplitDestination["kind"], id: unknown, settings: SplitRuleSettings) {
  const destination = await ownedDestination(session, kind, id);
  const { data, error } = await splitRuleRepository(session).update(destination, settings);
  if (error) throw new ApiError(503, "Could not save this rule. Try again shortly.");
  if (!data) throw new ApiError(404, "Split rule not found.");
  return data;
}

export async function setRuleStatus(session: Session, kind: SplitDestination["kind"], id: unknown, status: SplitRuleStatusInput["status"]) {
  const destination = await ownedDestination(session, kind, id);
  if (status === "active") {
    if (!isSandboxEnabled()) throw new ApiError(403, "Rule activation is currently available in an enabled PaySplit sandbox.");
    const { stage } = await getIdentityVerificationProgress(session);
    if (stage !== "complete") {
      throw new ApiError(409, "Complete sandbox identity and liveness checks before activating a split rule.", "SPLIT_KYC_REQUIRED");
    }
  }

  const repository = splitRuleRepository(session);
  const updated = await repository.setStatus(destination, status);
  if (updated.error) throw new ApiError(503, "Could not change the rule status. Try again shortly.");
  if (updated.data) return updated.data;

  const existing = await repository.find(destination);
  if (existing.error) throw new ApiError(503, "Could not confirm the rule status. Try again shortly.");
  if (!existing.data) throw new ApiError(404, "Split rule not found.");
  if (existing.data.status === status) return existing.data;
  throw new ApiError(409, "Only an active rule can be paused.");
}

export async function removeRule(session: Session, kind: SplitDestination["kind"], id: unknown) {
  const destination = await ownedDestination(session, kind, id);
  const { error } = await splitRuleRepository(session).remove(destination);
  if (error) throw new ApiError(503, "Could not remove this rule. Try again shortly.");
}
