export type RequestMeta = {
  userAgent?: string | null;
  ipAddress?: string | null;
};

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  accountType: "CUSTOMER" | "BUSINESS_OPERATOR";
  emailVerifiedAt: Date | null;
};

export type AuthBundle = {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
};

export type AccessTokenPayload = {
  iss: "brellbook-api";
  aud: "brellbook-client";
  sub: string;
  sid: string;
  email: string;
  accountType: "CUSTOMER" | "BUSINESS_OPERATOR";
  iat: number;
  exp: number;
};
