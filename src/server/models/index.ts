import "server-only";
import type { Model } from "mongoose";
import { AuditLogModel } from "@/server/models/audit-log.model";
import { BiodataModel } from "@/server/models/biodata.model";
import { BlockModel } from "@/server/models/block.model";
import { ContactRequestModel } from "@/server/models/contact-request.model";
import { ConversationModel } from "@/server/models/conversation.model";
import { CounterModel } from "@/server/models/counter.model";
import { FavouriteModel } from "@/server/models/favourite.model";
import { InterestModel } from "@/server/models/interest.model";
import { MatchModel } from "@/server/models/match.model";
import { MessageModel } from "@/server/models/message.model";
import { NotificationModel } from "@/server/models/notification.model";
import { PartnerPreferenceModel } from "@/server/models/partner-preference.model";
import { PaymentModel } from "@/server/models/payment.model";
import { PremiumRequestModel } from "@/server/models/premium-request.model";
import { ProfileViewModel } from "@/server/models/profile-view.model";
import { SuccessStoryModel } from "@/server/models/success-story.model";
import { UserModel } from "@/server/models/user.model";

export {
  AuditLogModel,
  BiodataModel,
  BlockModel,
  ContactRequestModel,
  ConversationModel,
  CounterModel,
  FavouriteModel,
  InterestModel,
  MatchModel,
  MessageModel,
  NotificationModel,
  PartnerPreferenceModel,
  PaymentModel,
  PremiumRequestModel,
  ProfileViewModel,
  SuccessStoryModel,
  UserModel,
};

export interface RegisteredModelEntry {
  name: string;
  collectionName: string;
  createIndexes: () => Promise<void>;
  listIndexes: () => Promise<Record<string, unknown>[]>;
}

function asRegistryEntry<T>(model: Model<T>): RegisteredModelEntry {
  return {
    name: model.modelName,
    collectionName: model.collection.collectionName,
    createIndexes: () => model.createIndexes(),
    listIndexes: () => model.listIndexes() as Promise<Record<string, unknown>[]>,
  };
}

export const ALL_REGISTERED_MODELS: readonly RegisteredModelEntry[] = [
  asRegistryEntry(CounterModel),
  asRegistryEntry(UserModel),
  asRegistryEntry(BiodataModel),
  asRegistryEntry(PartnerPreferenceModel),
  asRegistryEntry(FavouriteModel),
  asRegistryEntry(InterestModel),
  asRegistryEntry(MatchModel),
  asRegistryEntry(ContactRequestModel),
  asRegistryEntry(BlockModel),
  asRegistryEntry(ProfileViewModel),
  asRegistryEntry(ConversationModel),
  asRegistryEntry(MessageModel),
  asRegistryEntry(NotificationModel),
  asRegistryEntry(PaymentModel),
  asRegistryEntry(PremiumRequestModel),
  asRegistryEntry(SuccessStoryModel),
  asRegistryEntry(AuditLogModel),
];
