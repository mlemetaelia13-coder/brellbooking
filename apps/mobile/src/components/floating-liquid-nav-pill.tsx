import { useEffect, useRef } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable } from "expo-glass-effect";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMobileTheme } from "@brellbook/tokens/mobile";
import { useAppTheme } from "../theme/theme-provider";
import { AppSymbol } from "./app-symbol";

export type NavigationTab = "explore" | "saved" | "bookings" | "profile";

type FloatingLiquidNavPillProps = {
  activeTab: NavigationTab;
  onTabChange: (tab: NavigationTab) => void;
  bookingBadgeCount?: number;
};

const tabs: { key: NavigationTab; label: string }[] = [
  { key: "explore", label: "Explore" },
  { key: "saved", label: "Saved" },
  { key: "bookings", label: "Bookings" },
  { key: "profile", label: "Profile" },
];

export function FloatingLiquidNavPill({
  activeTab,
  onTabChange,
  bookingBadgeCount = 0,
}: FloatingLiquidNavPillProps) {
  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { theme } = useAppTheme();
  const colors = getMobileTheme(theme).colors;
  const pillWidth = Math.min(screenWidth - 32, 358);
  const tabWidth = (pillWidth - 8) / tabs.length;
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.key === activeTab));
  const indicatorX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(indicatorX, {
      toValue: activeIndex * tabWidth,
      stiffness: 190,
      damping: 20,
      mass: 0.82,
      useNativeDriver: true,
    }).start();
  }, [activeIndex, indicatorX, tabWidth]);

  const supportsNativeGlass = Platform.OS === "ios" && isGlassEffectAPIAvailable();
  const inactiveColor = colors.textSecondary;
  const activeColor = theme === "dark" ? "#2DD4BF" : "#0D9488";

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.shell,
        {
          width: pillWidth,
          bottom: Math.max(insets.bottom, 0) + 16,
          borderColor: colors.glassBorder,
          backgroundColor: colors.glassSurface,
          shadowColor: theme === "dark" ? "#000000" : "#0F172A",
        },
      ]}
    >
      <View pointerEvents="none" style={styles.backdropClip}>
        {supportsNativeGlass ? (
          <GlassView
            colorScheme={theme}
            glassEffectStyle="regular"
            tintColor={theme === "dark" ? "#14161A" : "#FFFFFF"}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <BlurView
            tint={theme === "dark" ? "dark" : "light"}
            intensity={Platform.OS === "android" ? 72 : 48}
            experimentalBlurMethod="dimezisBlurView"
            style={StyleSheet.absoluteFill}
          />
        )}
        <View
          style={[
            styles.specularBorder,
            { borderColor: theme === "dark" ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.35)" },
          ]}
        />
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.activeCapsule,
          {
            width: tabWidth,
            backgroundColor: theme === "dark" ? "rgba(13,148,136,0.22)" : "rgba(13,148,136,0.12)",
            borderColor: theme === "dark" ? "rgba(45,212,191,0.34)" : "rgba(13,148,136,0.25)",
            transform: [{ translateX: indicatorX }],
          },
        ]}
      />

      <View style={styles.tabs}>
        {tabs.map((tab) => {
          const isActive = tab.key === activeTab;
          const showBadge = tab.key === "bookings" && bookingBadgeCount > 0;

          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              onPress={() => onTabChange(tab.key)}
              style={[styles.tab, { width: tabWidth }]}
            >
              <View style={styles.iconWrap}>
                <AppSymbol
                  name={tab.key}
                  size={22}
                  color={isActive ? activeColor : inactiveColor}
                  theme={theme}
                />
                {showBadge ? (
                  <View style={styles.badge}>
                    {bookingBadgeCount > 1 ? (
                      <Text style={styles.badgeText}>
                        {bookingBadgeCount > 9 ? "9+" : bookingBadgeCount}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  { color: isActive ? activeColor : inactiveColor },
                  isActive ? styles.activeLabel : undefined,
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: "absolute",
    alignSelf: "center",
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    overflow: "visible",
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  backdropClip: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 30,
    overflow: "hidden",
  },
  specularBorder: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 30,
    borderWidth: 1,
  },
  activeCapsule: {
    position: "absolute",
    top: 4,
    left: 4,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
  },
  tabs: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  tab: {
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  iconWrap: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontFamily: "Manrope_500Medium",
    fontSize: 11,
    lineHeight: 15,
  },
  activeLabel: {
    fontFamily: "Manrope_700Bold",
  },
  badge: {
    position: "absolute",
    right: -7,
    top: -3,
    minWidth: 8,
    height: 8,
    paddingHorizontal: 3,
    borderRadius: 6,
    backgroundColor: "#0D9488",
    borderWidth: 1,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "#FFFFFF",
    fontFamily: "Manrope_700Bold",
    fontSize: 7,
    lineHeight: 8,
  },
});
