export type { BrellBookSymbol } from "../types";

export const navigationSymbolNames = {
  explore: { ios: "safari", android: "travel_explore", web: "travel_explore" },
  saved: { ios: "heart", android: "favorite_border", web: "favorite_border" },
  bookings: { ios: "ticket", android: "confirmation_number", web: "confirmation_number" },
  profile: { ios: "person.crop.circle", android: "account_circle", web: "account_circle" },
} as const;
