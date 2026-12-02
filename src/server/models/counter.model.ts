import "server-only";
import { Schema } from "mongoose";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface ICounter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<ICounter>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0, min: 0 },
  },
  {
    collection: "counters",
    autoIndex: false,
    versionKey: false,
  }
);

export const CounterModel = getOrCreateModel<ICounter>("Counter", counterSchema);
