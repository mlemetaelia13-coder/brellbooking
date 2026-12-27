import { DevicePlatform } from "@prisma/client";
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

export class UpdateNotificationPreferencesDto {
  @IsOptional() @IsBoolean() emailEnabled?: boolean;
  @IsOptional() @IsBoolean() smsEnabled?: boolean;
  @IsOptional() @IsBoolean() whatsappEnabled?: boolean;
  @IsOptional() @IsBoolean() pushEnabled?: boolean;
}

export class RegisterPushTokenDto {
  @IsEnum(DevicePlatform) platform!: DevicePlatform;
  @IsString() @MaxLength(255) expoPushToken!: string;
  @IsOptional() @IsString() @MaxLength(160) deviceName?: string;
}
