import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  ForgotPasswordDto,
  GoogleTokenDto,
  LoginDto,
  LogoutDto,
  RefreshDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from "./auth.dto.js";
void [ForgotPasswordDto, GoogleTokenDto, LoginDto, LogoutDto, RefreshDto, RegisterDto, ResendOtpDto, ResetPasswordDto, VerifyEmailDto];
import { AuthService } from "./auth.service.js";
import { AccessTokenGuard } from "./access-token.guard.js";
import { CurrentUser } from "./current-user.decorator.js";
import type { AccessTokenPayload, AuthBundle, RequestMeta } from "./auth.types.js";

function requestMeta(request: Request): RequestMeta {
  return {
    userAgent: Array.isArray(request.headers["user-agent"])
      ? request.headers["user-agent"].join(" ").slice(0, 512)
      : request.headers["user-agent"] ?? null,
    ipAddress: request.ip ?? request.socket.remoteAddress ?? null,
  };
}

function cookieValue(request: Request, name: string): string | undefined {
  const header = request.headers.cookie;
  if (!header) return undefined;
  const match = header.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}

function equalState(expected: string | undefined, received: string | undefined): boolean {
  if (!expected || !received) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  return left.length === right.length && timingSafeEqual(left, right);
}

@Controller("auth")
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  private writeSessionCookies(response: Response, bundle: AuthBundle): void {
    const secure = process.env.NODE_ENV === "production";
    response.cookie("bb_access", bundle.accessToken, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/api",
      maxAge: 15 * 60 * 1000,
    });
    response.cookie("bb_refresh", bundle.refreshToken, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/api/auth",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private respondWithSession(
    bundle: AuthBundle,
    platform: "web" | "mobile" | undefined,
    response: Response,
  ): Record<string, unknown> {
    if (platform === "web") {
      this.writeSessionCookies(response, bundle);
      return { user: bundle.user, accessTokenExpiresIn: 900 };
    }
    return {
      accessToken: bundle.accessToken,
      refreshToken: bundle.refreshToken,
      tokenType: "Bearer",
      expiresIn: 900,
      user: bundle.user,
    };
  }

  @Get("google")
  async googleStart(
    @Query("accountType") accountTypeInput: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    const state = randomBytes(32).toString("base64url");
    const nonce = randomBytes(32).toString("base64url");
    const accountType = accountTypeInput === "BUSINESS_OPERATOR" ? "BUSINESS_OPERATOR" : "CUSTOMER";
    const secure = process.env.NODE_ENV === "production";
    response.cookie("bb_oauth_state", `${state}.${accountType}.${nonce}`, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/api/auth/google/callback",
      maxAge: 10 * 60 * 1000,
    });
    const url = await this.auth.googleAuthorizationUrl(state, nonce);
    response.redirect(url);
  }

  @Get("google/callback")
  async googleCallback(
    @Query("code") code: string | undefined,
    @Query("state") state: string | undefined,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    const expected = cookieValue(request, "bb_oauth_state");
    response.clearCookie("bb_oauth_state", { path: "/api/auth/google/callback" });
    const [expectedState, selectedAccountType, expectedNonce] = expected?.split(".") ?? [];
    if (!code || !equalState(expectedState, state)) {
      throw new BadRequestException("Google OAuth state validation failed.");
    }
    const accountType = selectedAccountType === "BUSINESS_OPERATOR" ? "BUSINESS_OPERATOR" : "CUSTOMER";
    if (!expectedNonce) throw new BadRequestException("Google OAuth nonce is missing.");
    const bundle = await this.auth.loginWithGoogleCode(code, requestMeta(request), accountType, expectedNonce);
    this.writeSessionCookies(response, bundle);
    const destination = process.env.WEB_APP_URL || "http://localhost:3000";
    response.redirect(new URL("/workspace", destination).toString());
  }

  @Post("google/token")
  async googleToken(
    @Body() body: GoogleTokenDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const bundle = await this.auth.loginWithGoogleIdToken(body.idToken, requestMeta(request), body.accountType, body.nonce);
    return this.respondWithSession(bundle, body.platform, response);
  }

  @Post("register")
  register(@Body() body: RegisterDto, @Req() request: Request) {
    return this.auth.register(body, requestMeta(request));
  }

  @Post("verify-email")
  async verifyEmail(
    @Body() body: VerifyEmailDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const bundle = await this.auth.verifyEmail(body.email, body.code, requestMeta(request));
    return this.respondWithSession(bundle, body.platform, response);
  }

  @Post("resend-otp")
  resendOtp(@Body() body: ResendOtpDto, @Req() request: Request) {
    return this.auth.resendOtp(body.email, requestMeta(request));
  }

  @Post("login")
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const bundle = await this.auth.login(body.email, body.password, requestMeta(request));
    return this.respondWithSession(bundle, body.platform, response);
  }

  @Post("refresh")
  async refresh(
    @Body() body: RefreshDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const bundle = await this.auth.refresh(body.refreshToken ?? cookieValue(request, "bb_refresh"), requestMeta(request));
    return this.respondWithSession(bundle, body.platform, response);
  }

  @Post("logout")
  async logout(
    @Body() body: LogoutDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.logout(body.refreshToken ?? cookieValue(request, "bb_refresh"));
    response.clearCookie("bb_access", { path: "/api" });
    response.clearCookie("bb_refresh", { path: "/api/auth" });
    return result;
  }

  @Post("forgot-password")
  forgotPassword(@Body() body: ForgotPasswordDto, @Req() request: Request) {
    return this.auth.forgotPassword(body.email, requestMeta(request));
  }

  @Post("reset-password")
  resetPassword(@Body() body: ResetPasswordDto, @Req() request: Request) {
    return this.auth.resetPassword(body.email, body.code, body.newPassword, requestMeta(request));
  }

  @Get("me")
  @UseGuards(AccessTokenGuard)
  me(@CurrentUser() user: AccessTokenPayload) {
    return this.auth.getUser(user.sub);
  }
}
