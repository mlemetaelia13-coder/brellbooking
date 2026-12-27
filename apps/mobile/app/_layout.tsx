import { useEffect } from "react";
import { useFonts } from "expo-font";
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from "@expo-google-fonts/manrope";
import * as SplashScreen from "expo-splash-screen";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, useAppTheme } from "../src/theme/theme-provider";
import { authGet, authPost } from "../src/auth/auth-client";

void SplashScreen.preventAutoHideAsync();

function AppNavigator() {
  const { theme } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();
  const routeKey = segments.join("/");

  useEffect(() => {
    let active = true;

    const openBookingPass = (response: Awaited<ReturnType<typeof Notifications.getLastNotificationResponseAsync>>) => {
      const data = response?.notification.request.content.data;
      const reference = typeof data?.bookingReference === "string"
        ? data.bookingReference
        : typeof data?.referenceCode === "string" ? data.referenceCode : null;
      if (!active || !reference) return;
      router.push({ pathname: "/booking-pass/[reference]", params: { reference } });
      void Notifications.clearLastNotificationResponseAsync();
    };

    const responseSubscription = Notifications.addNotificationResponseReceivedListener(openBookingPass);
    void Notifications.getLastNotificationResponseAsync().then(openBookingPass).catch(() => undefined);

    async function registerPushToken() {
      if (Platform.OS === "web" || !Device.isDevice) return;
      // This authenticated read avoids prompting guests who have not signed in.
      await authGet("notifications/preferences");

      let permission = await Notifications.getPermissionsAsync();
      if (permission.status !== "granted") permission = await Notifications.requestPermissionsAsync();
      if (permission.status !== "granted" || !active) return;

      const projectId =
        Constants.easConfig?.projectId ||
        Constants.expoConfig?.extra?.eas?.projectId ||
        process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
      const tokenResult = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
      if (!active) return;
      await authPost("notifications/push-tokens", {
        platform: Platform.OS === "ios" ? "IOS" : "ANDROID",
        expoPushToken: tokenResult.data,
        deviceName: Device.deviceName || Platform.OS,
      });
    }

    void registerPushToken().catch(() => undefined);
    return () => {
      active = false;
      responseSubscription.remove();
    };
  }, [router, routeKey]);

  return (
    <>
      <StatusBar style={theme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme === "dark" ? "#090A0C" : "#F8FAFC" },
        }}
      />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppNavigator />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
