import {
  ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsInt, IsOptional, IsString,
  Matches, Max, MaxLength, Min, MinLength, IsUUID, ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

export class BusinessProfileDto {
  @IsString() @MinLength(2) @MaxLength(160) displayName!: string;
  @IsOptional() @IsString() @MaxLength(160) legalName?: string;
  @IsOptional() @IsString() @MaxLength(1200) description?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsEmail() @MaxLength(320) email?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @IsString() @MaxLength(255) website?: string;
  @IsOptional() @IsString() @MaxLength(500) logoUrl?: string;
  @IsOptional() @IsString() @MaxLength(500) coverImageUrl?: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @IsOptional() @Matches(/^[A-Z]{3}$/) defaultCurrency?: string;
  @IsOptional() @IsString() @MaxLength(80) timezone?: string;
}

export class CreateLocationDto {
  @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @IsString() @Matches(/^[a-z0-9][a-z0-9-]{1,99}$/) slug!: string;
  @IsOptional() @IsString() @MaxLength(200) addressLine1?: string;
  @IsOptional() @IsString() @MaxLength(200) addressLine2?: string;
  @IsOptional() @IsString() @MaxLength(100) city?: string;
  @IsOptional() @IsString() @MaxLength(100) region?: string;
  @IsOptional() @IsString() @MaxLength(24) postalCode?: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @IsEmail() @MaxLength(320) email?: string;
  @IsOptional() @IsString() @MaxLength(80) timezone?: string;
  @IsOptional() @Matches(/^[A-Z]{3}$/) currency?: string;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
}

export class CreateServiceDto {
  @IsString() @MinLength(2) @MaxLength(160) name!: string;
  @IsOptional() @IsString() @MaxLength(1200) description?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(40) resourceType?: string;
  @IsInt() @Min(5) @Max(1440) durationMinutes!: number;
  @IsOptional() @IsInt() @Min(0) @Max(240) bufferMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(240) bufferBeforeMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(240) bufferAfterMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10080) minLeadTimeMinutes?: number;
  @IsOptional() @IsInt() @Min(1) @Max(730) maxAdvanceDays?: number;
  @IsOptional() @Matches(/^\d{1,10}(\.\d{1,2})?$/) usdPrice?: string;
  @Matches(/^\d{1,10}(\.\d{1,2})?$/) price!: string;
  @Matches(/^[A-Z]{3}$/) currency!: string;
  @IsOptional() @IsUUID() locationId?: string;
}

export class CreateStaffDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(100) title?: string;
  @IsOptional() @IsEmail() @MaxLength(320) email?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @IsString() @MaxLength(800) bio?: string;
  @IsOptional() @IsString() @MaxLength(500) avatarUrl?: string;
  @IsOptional() @IsUUID() locationId?: string;
}

export class WorkingHourItemDto {
  @IsInt() @Min(0) @Max(6) dayOfWeek!: number;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) opensAt!: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) closesAt!: string;
  @IsBoolean() isClosed!: boolean;
}

export class SetWorkingHoursDto {
  @IsUUID() locationId!: string;
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => WorkingHourItemDto)
  hours!: WorkingHourItemDto[];
}

export class CreateResourceDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(40) type?: string;
  @IsOptional() @IsInt() @Min(1) @Max(500) capacity?: number;
  @IsOptional() @IsUUID() locationId?: string;
}

export class BusinessPolicyDto {
  @IsOptional() @IsInt() @Min(0) @Max(720) cancellationWindowHours?: number;
  @IsOptional() @IsInt() @Min(0) @Max(8760) minimumAdvanceHours?: number;
  @IsOptional() @IsInt() @Min(1) @Max(730) maximumAdvanceDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(240) bufferBeforeMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(240) bufferAfterMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10080) minLeadTimeMinutes?: number;
  @IsOptional() @IsInt() @Min(1) @Max(730) maxAdvanceDays?: number;
  @IsOptional() @IsBoolean() allowReschedule?: boolean;
  @IsOptional() @IsBoolean() requireApproval?: boolean;
  @IsOptional() @IsBoolean() depositRequired?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100) depositPercentage?: number;
  @IsOptional() @IsString() @MaxLength(1200) cancellationTerms?: string;
}

export class ConfirmUploadDto {
  @IsString()
  @MaxLength(1024)
  objectKey!: string;
}

export class PresignUploadDto {
  @Matches(/^(image\/(jpeg|png|webp))$/) contentType!: string;
  @IsInt() @Min(1) @Max(5 * 1024 * 1024) sizeBytes!: number;
  @Matches(/^(logo|cover|staff|gallery)$/) purpose!: "logo" | "cover" | "staff" | "gallery";
}
