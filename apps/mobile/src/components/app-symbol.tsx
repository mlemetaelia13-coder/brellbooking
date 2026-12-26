import { SymbolView } from "expo-symbols";
import type { BrellBookSymbol } from "@brellbook/ui";
import type { ColorMode } from "@brellbook/tokens";

type AppSymbolProps = {
  name: BrellBookSymbol;
  color: string;
  size?: number;
  theme?: ColorMode;
};

const symbolMap = {
  explore: { ios: "safari", android: "travel_explore", web: "travel_explore" },
  saved: { ios: "heart", android: "favorite_border", web: "favorite_border" },
  bookings: { ios: "ticket", android: "confirmation_number", web: "confirmation_number" },
  profile: { ios: "person.crop.circle", android: "account_circle", web: "account_circle" },
  search: { ios: "magnifyingglass", android: "search", web: "search" },
  calendar: { ios: "calendar", android: "calendar_month", web: "calendar_month" },
  settings: { ios: "gearshape", android: "settings", web: "settings" },
} as const;

export function AppSymbol({ name, color, size = 24 }: AppSymbolProps) {
  return (
    <SymbolView
      name={symbolMap[name]}
      size={size}
      tintColor={color}
      weight="regular"
      style={{ width: size, height: size }}
    />
  );
}
