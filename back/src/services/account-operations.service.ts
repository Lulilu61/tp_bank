import mongoose, { Types } from "mongoose";
import { HttpError } from "../errors/http-error.ts";
import {
    BankAccountModel,
    type BankAccount,
} from "../models/bank-account.model.ts";
import {
    TransactionModel,
    type DepositSource,
} from "../models/transaction.model.ts";
import type { CreateAccountInput } from '../validation/bank-account.validation.ts';

export async function openAccount(input: CreateAccountInput): Promise<BankAccount> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const [account] = await BankAccountModel.create(
        [
          {
            userId: input.userId,
            iban: input.iban,
            type: input.type,
            label: input.label,
            balanceCents: input.balanceCents ?? 0,
          },
        ],
        { session },
      );
      if (!account) {
        throw new HttpError(500, 'Account creation failed');
      }

      // An opening balance is a real deposit: it must appear in the ledger
      if (account.balanceCents > 0) {
        await TransactionModel.create(
          [
            {
              accountId: account._id,
              type: 'deposit',
              amountCents: account.balanceCents,
              source: 'counter',
            },
          ],
          { session },
        );
      }

      return account;
    });
  } finally {
    await session.endSession();
  }
}

export async function deposit(
  accountId: string,
  amountCents: number,
  source: DepositSource,
): Promise<BankAccount> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const account = await BankAccountModel.findByIdAndUpdate(
        accountId,
        { $inc: { balanceCents: amountCents } },
        { returnDocument: "after", session },
      );
      if (!account) {
        throw new HttpError(404, "Account not found");
      }

      await TransactionModel.create(
        [{ accountId, type: "deposit", amountCents, source }],
        { session },
      );

      return account;
    });
  } finally {
    await session.endSession();
  }
}

export async function withdraw(
  accountId: string,
  amountCents: number,
): Promise<BankAccount> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      // Check and update in one atomic operation: the filter guarantees the balance is sufficient
      const account = await BankAccountModel.findOneAndUpdate(
        { _id: accountId, balanceCents: { $gte: amountCents } },
        { $inc: { balanceCents: -amountCents } },
        { returnDocument: "after", session },
      );

      if (!account) {
        // No document matched: either the account does not exist, or the balance is too low
        const exists = await BankAccountModel.exists({
          _id: accountId,
        }).session(session);
        throw exists
          ? new HttpError(409, "Insufficient balance")
          : new HttpError(404, "Account not found");
      }

      await TransactionModel.create(
        [{ accountId, type: "withdrawal", amountCents }],
        { session },
      );

      return account;
    });
  } finally {
    await session.endSession();
  }
}

export async function transfer(
  sourceAccountId: string,
  toIban: string,
  amountCents: number,
): Promise<BankAccount> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      // 1. The destination must exist and must not be the source
      const target = await BankAccountModel.findOne({ iban: toIban }).session(
        session,
      );
      if (!target) {
        throw new HttpError(400, "Destination account not found");
      }
      if (target._id.toString() === sourceAccountId) {
        throw new HttpError(400, "Cannot transfer to the same account");
      }

      // 2. Debit the source only if the balance covers the amount
      const source = await BankAccountModel.findOneAndUpdate(
        { _id: sourceAccountId, balanceCents: { $gte: amountCents } },
        { $inc: { balanceCents: -amountCents } },
        { returnDocument: "after", session },
      );
      if (!source) {
        const exists = await BankAccountModel.exists({
          _id: sourceAccountId,
        }).session(session);
        throw exists
          ? new HttpError(409, "Insufficient balance")
          : new HttpError(404, "Account not found");
      }

      // 3. Credit the destination
      await BankAccountModel.findByIdAndUpdate(
        target._id,
        { $inc: { balanceCents: amountCents } },
        { session },
      );

      // 4. Two ledger entries, linked by the same transferId
      const transferId = new Types.ObjectId();
      await TransactionModel.create(
        [
          {
            accountId: source._id,
            type: "transfer_out",
            amountCents,
            counterpartyAccountId: target._id,
            transferId,
          },
          {
            accountId: target._id,
            type: "transfer_in",
            amountCents,
            counterpartyAccountId: source._id,
            transferId,
          },
        ],
        { session, ordered: true },
      );

      return source;
    });
  } finally {
    await session.endSession();
  }
}
