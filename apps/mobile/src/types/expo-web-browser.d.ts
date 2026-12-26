declare module "expo-web-browser" {
  export function maybeCompleteAuthSession(
    options?: Record<string, unknown>,
  ): { type?: string; message?: string };
}
