import type { LegacyDataset } from "./types";

/**
 * Strictly synthetic legacy fixtures for testing migration validation,
 * transformation, conflict reporting, and idempotency without accessing
 * any real legacy database or real user PII.
 */
export const SYNTHETIC_LEGACY_FIXTURES: LegacyDataset = {
  users: [
    {
      _id: "65f000000000000000000001",
      uid: "firebase-synth-uid-001",
      name: "Tariq Synthetic",
      email: "tariq.synthetic@example.invalid",
      photoURL: "https://example.invalid/avatars/tariq.jpg",
      role: "user",
      isPremium: false,
    },
    {
      _id: "65f000000000000000000002",
      uid: "firebase-synth-uid-002",
      name: "Nadia Synthetic",
      email: "nadia.synthetic@example.invalid",
      photoURL: "https://example.invalid/avatars/nadia.jpg",
      role: "premium", // legacy inconsistent role representation
      isPremium: true,
    },
    {
      _id: "65f000000000000000000003",
      uid: "firebase-synth-uid-conflict",
      name: "Nadia Duplicate",
      email: "nadia.synthetic@example.invalid", // intentional UID/email conflict
      role: "user",
    },
  ],
  biodatas: [
    {
      _id: "65f100000000000000000001",
      biodataId: 101,
      biodataType: "male",
      name: "Tariq Synthetic",
      profileImage: "https://example.invalid/photos/101.jpg",
      dob: "1995-04-12",
      height: "5'9\"",
      weight: "72kg",
      occupation: "Software Architect",
      race: "Medium",
      fathersName: "Father Synthetic A",
      mothersName: "Mother Synthetic A",
      permanentDivision: "Chattagram", // intentional legacy typo -> Chattogram
      presentDivision: "Dhaka",
      expectedPartnerAge: 25,
      expectedPartnerHeight: "5'3\"",
      expectedPartnerWeight: "55kg",
      contactEmail: "tariq.synthetic@example.invalid",
      mobileNumber: "+8801700000101",
      isPremium: false,
      maritalStatus: "Single",
      privacySetting: "public",
      educationLevel: "BSc in CSE",
    },
    {
      _id: "65f100000000000000000002",
      biodataId: 102,
      biodataType: "female",
      name: "Nadia Synthetic",
      profileImage: "https://example.invalid/photos/102.jpg",
      dob: "1998-09-20",
      height: "5'4\"",
      weight: "56kg",
      occupation: "Product Designer",
      race: "Fair",
      fathersName: "Father Synthetic B",
      mothersName: "Mother Synthetic B",
      permanentDivision: "Sylhet",
      presentDivision: "Dhaka",
      expectedPartnerAge: 29,
      expectedPartnerHeight: "5'8\"",
      expectedPartnerWeight: "70kg",
      contactEmail: "nadia.synthetic@example.invalid",
      mobileNumber: "+8801700000102",
      isPremium: true,
      maritalStatus: "Single",
      privacySetting: "blurred",
      educationLevel: "BArch",
    },
  ],
  favourites: [
    {
      _id: "65f200000000000000000001",
      userEmail: "tariq.synthetic@example.invalid",
      biodataId: "65f100000000000000000002",
    },
    {
      _id: "65f200000000000000000002",
      userEmail: "missing.user@example.invalid", // intentional orphan
      biodataId: "65f100000000000000000002",
    },
  ],
  contactRequests: [
    {
      _id: "65f300000000000000000001",
      biodataId: "65f100000000000000000002",
      email: "tariq.synthetic@example.invalid", // CheckoutPage wrote `email` instead of `userEmail`
      price: 5,
      status: "approved",
    },
  ],
  premiumRequests: [
    {
      _id: "65f400000000000000000001",
      biodataId: "65f100000000000000000002",
      email: "nadia.synthetic@example.invalid",
      name: "Nadia Synthetic",
      status: "approved",
    },
  ],
  successStories: [
    {
      _id: "65f500000000000000000001",
      selfBiodataId: "101",
      partnerBiodataId: "102",
      image: "https://example.invalid/stories/couple.jpg",
      review: "Synthetic verified matrimony journey story for migration testing.",
      marriageDate: "2026-02-14",
      reviewStar: 5,
    },
  ],
};
