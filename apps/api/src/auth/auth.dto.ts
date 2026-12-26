import { Transform } from "class-transformer";
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
  Matches,
} from "class-validator";

export class RegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === "string" ? value.replace(/[\s()-]/g, "") : value,
  )
  @IsString()
  @Matches(/^\+[1-9]\d{7,14}$/)
  phone?: string;

  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;

  @IsIn(["CUSTOMER", "BUSINESS_OPERATOR"])
  accountType!: "CUSTOMER" | "BUSINESS_OPERATOR";
}

export class VerifyEmailDto {
  @IsEmail()
  email!: string;

  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;

  @IsOptional()
  @IsIn(["web", "mobile"])
  platform?: "web" | "mobile";
}

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsIn(["web", "mobile"])
  platform?: "web" | "mobile";
}

export class ResendOtpDto {
  @IsEmail()
  email!: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @IsEmail()
  email!: string;

  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(128)
  newPassword!: string;
}

export class RefreshDto {
  @IsOptional()
  @IsString()
  @MaxLength(256)
  refreshToken?: string;

  @IsOptional()
  @IsIn(["web", "mobile"])
  platform?: "web" | "mobile";
}

export class LogoutDto {
  @IsOptional()
  @IsString()
  @MaxLength(256)
  refreshToken?: string;
}

export class GoogleTokenDto {
  @IsString()
  @Length(32, 128)
  nonce!: string;

  @IsOptional()
  @IsIn(["CUSTOMER", "BUSINESS_OPERATOR"])
  accountType?: "CUSTOMER" | "BUSINESS_OPERATOR";

  @IsString()
  @MinLength(32)
  @MaxLength(8192)
  idToken!: string;

  @IsOptional()
  @IsIn(["web", "mobile"])
  platform?: "web" | "mobile";
}
