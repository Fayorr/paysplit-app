import {
  createWalletSchema,
  walletSettingsSchema,
  type CreateWalletInput,
  type Wallet,
  type WalletSettings,
} from "@paysplit/contracts/wallets";

import { withBody } from "../../middleware/request-body.js";
import type { VerifiedRequestHandler, VerifiedSessionLocals } from "../../middleware/verified-session.js";
import { walletRepository } from "./wallet.repository.js";
import * as wallets from "./wallet.service.js";

export const listWallets: VerifiedRequestHandler<Wallet[]> = async (_request, response) => {
  response.json(await wallets.listWallets(walletRepository(response.locals.session)));
};

export const getWallet: VerifiedRequestHandler<Wallet> = async (request, response) => {
  response.json(await wallets.getWallet(walletRepository(response.locals.session), request.params.id));
};

export const createWallet = withBody<CreateWalletInput, VerifiedSessionLocals>(
  createWalletSchema,
  async (input, _request, response) => {
    const result = await wallets.createWallet(walletRepository(response.locals.session), input);
    response.status(result.created ? 201 : 200).json(result.wallet);
  },
);

export const updateWallet = withBody<WalletSettings, VerifiedSessionLocals>(
  walletSettingsSchema,
  async (input, request, response) => {
    const wallet = await wallets.updateWallet(walletRepository(response.locals.session), request.params.id, input);
    response.json(wallet);
  },
);
