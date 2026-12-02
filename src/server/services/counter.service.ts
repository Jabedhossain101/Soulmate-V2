import "server-only";
import type { ClientSession } from "mongoose";
import { CounterModel } from "@/server/models/counter.model";

export async function getNextSequence(
  sequenceName: string,
  session?: ClientSession
): Promise<number> {
  const updated = await CounterModel.findOneAndUpdate(
    { _id: sequenceName },
    { $inc: { seq: 1 } },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
      ...(session ? { session } : {}),
    }
  ).lean();

  if (!updated) {
    throw new Error(`Failed to allocate sequence for ${sequenceName}`);
  }

  return updated.seq;
}
