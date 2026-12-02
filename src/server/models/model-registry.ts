import "server-only";
import mongoose, { type Model, type Schema } from "mongoose";

export function getOrCreateModel<TSchema>(
  name: string,
  schema: Schema<TSchema>
): Model<TSchema> {
  const existing = mongoose.models[name];
  if (existing) {
    return existing as Model<TSchema>;
  }
  return mongoose.model<TSchema>(name, schema);
}
