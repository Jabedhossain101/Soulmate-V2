import { relations } from "drizzle-orm";
import { auditLogs } from "./audit-logs";
import { biodataPrivateContacts, biodatas } from "./biodatas";
import { conversationParticipants, conversations } from "./conversations";
import { messageDeletions, messages } from "./messages";
import { notifications } from "./notifications";
import { partnerPreferences } from "./partner-preferences";
import { payments, premiumRequests } from "./payments";
import {
  blocks,
  contactRequests,
  favourites,
  interests,
  matches,
  profileViews,
} from "./relationships";
import { successStories } from "./success-stories";
import { users } from "./users";

export const usersRelations = relations(users, ({ one, many }) => ({
  biodata: one(biodatas, { fields: [users.id], references: [biodatas.userId] }),
  partnerPreference: one(partnerPreferences, {
    fields: [users.id],
    references: [partnerPreferences.userId],
  }),
  favourites: many(favourites, { relationName: "favouriteOwner" }),
  sentInterests: many(interests, { relationName: "interestSender" }),
  receivedInterests: many(interests, { relationName: "interestReceiver" }),
  contactRequests: many(contactRequests, { relationName: "contactRequester" }),
  blocksInitiated: many(blocks, { relationName: "blocker" }),
  blocksReceived: many(blocks, { relationName: "blocked" }),
  notifications: many(notifications, { relationName: "notificationRecipient" }),
  payments: many(payments),
  premiumRequests: many(premiumRequests, { relationName: "premiumApplicant" }),
  successStories: many(successStories, { relationName: "storySubmitter" }),
  auditLogs: many(auditLogs),
  conversationMemberships: many(conversationParticipants),
}));

export const biodatasRelations = relations(biodatas, ({ one, many }) => ({
  user: one(users, { fields: [biodatas.userId], references: [users.id] }),
  privateContact: one(biodataPrivateContacts, {
    fields: [biodatas.id],
    references: [biodataPrivateContacts.biodataId],
  }),
  favouritedBy: many(favourites),
  profileViews: many(profileViews),
  contactRequests: many(contactRequests),
  premiumRequests: many(premiumRequests),
}));

export const biodataPrivateContactsRelations = relations(biodataPrivateContacts, ({ one }) => ({
  biodata: one(biodatas, {
    fields: [biodataPrivateContacts.biodataId],
    references: [biodatas.id],
  }),
}));

export const partnerPreferencesRelations = relations(partnerPreferences, ({ one }) => ({
  user: one(users, { fields: [partnerPreferences.userId], references: [users.id] }),
}));

export const favouritesRelations = relations(favourites, ({ one }) => ({
  user: one(users, {
    fields: [favourites.userId],
    references: [users.id],
    relationName: "favouriteOwner",
  }),
  targetBiodata: one(biodatas, {
    fields: [favourites.targetBiodataId],
    references: [biodatas.id],
  }),
}));

export const interestsRelations = relations(interests, ({ one }) => ({
  sender: one(users, {
    fields: [interests.senderUserId],
    references: [users.id],
    relationName: "interestSender",
  }),
  receiver: one(users, {
    fields: [interests.receiverUserId],
    references: [users.id],
    relationName: "interestReceiver",
  }),
}));

export const matchesRelations = relations(matches, ({ one }) => ({
  userA: one(users, { fields: [matches.userAId], references: [users.id] }),
  userB: one(users, { fields: [matches.userBId], references: [users.id] }),
  interest: one(interests, { fields: [matches.interestId], references: [interests.id] }),
  conversation: one(conversations, {
    fields: [matches.id],
    references: [conversations.matchId],
  }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  match: one(matches, { fields: [conversations.matchId], references: [matches.id] }),
  participants: many(conversationParticipants),
  messages: many(messages),
}));

export const conversationParticipantsRelations = relations(
  conversationParticipants,
  ({ one }) => ({
    conversation: one(conversations, {
      fields: [conversationParticipants.conversationId],
      references: [conversations.id],
    }),
    user: one(users, {
      fields: [conversationParticipants.userId],
      references: [users.id],
    }),
  })
);

export const messagesRelations = relations(messages, ({ one, many }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  sender: one(users, { fields: [messages.senderUserId], references: [users.id] }),
  deletions: many(messageDeletions),
}));

export const messageDeletionsRelations = relations(messageDeletions, ({ one }) => ({
  message: one(messages, { fields: [messageDeletions.messageId], references: [messages.id] }),
  user: one(users, { fields: [messageDeletions.userId], references: [users.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  recipient: one(users, {
    fields: [notifications.recipientUserId],
    references: [users.id],
    relationName: "notificationRecipient",
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  user: one(users, { fields: [payments.userId], references: [users.id] }),
  targetBiodata: one(biodatas, {
    fields: [payments.targetBiodataId],
    references: [biodatas.id],
  }),
}));

export const premiumRequestsRelations = relations(premiumRequests, ({ one }) => ({
  user: one(users, {
    fields: [premiumRequests.userId],
    references: [users.id],
    relationName: "premiumApplicant",
  }),
  biodata: one(biodatas, { fields: [premiumRequests.biodataId], references: [biodatas.id] }),
  payment: one(payments, { fields: [premiumRequests.paymentId], references: [payments.id] }),
}));

export const successStoriesRelations = relations(successStories, ({ one }) => ({
  submitter: one(users, {
    fields: [successStories.submittedByUserId],
    references: [users.id],
    relationName: "storySubmitter",
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, { fields: [auditLogs.actorUserId], references: [users.id] }),
}));
