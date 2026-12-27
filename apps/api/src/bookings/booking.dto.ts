import { IsDateString, IsEmail, IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, Max, MinLength } from "class-validator";
import { Type } from "class-transformer";

export class AvailabilityQueryDto {
  @IsUUID() locationId!: string;
  @IsUUID() serviceItemId!: string;
  @IsOptional() @IsUUID() staffProfileId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) requestedSeats?: number;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
}
export class HoldBookingDto {
  @IsUUID() locationId!: string;
  @IsUUID() serviceItemId!: string;
  @IsOptional() @IsUUID() staffProfileId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) requestedSeats?: number;
  @IsDateString() startAt!: string;
}
export class CheckoutBookingDto {
  @IsString() @MinLength(2) @MaxLength(160) customerName!: string;
  @IsEmail() @MaxLength(320) customerEmail!: string;
  @IsString() @MinLength(7) @MaxLength(32) customerPhone!: string;
  @IsOptional() @IsString() @MaxLength(1200) notes?: string;
}
export class BreakPeriodDto {
  @IsUUID() locationId!: string;
  @IsOptional() @IsUUID() staffProfileId?: string;
  @IsInt() @Min(0) @Max(6) dayOfWeek!: number;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) startTime!: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) endTime!: string;
  @IsString() @MinLength(2) @MaxLength(120) label!: string;
}
export class BookingDeclineDto {
  @IsString() @MinLength(2) @MaxLength(1200) reason!: string;
}
export class BookingRescheduleDto {
  @IsDateString() startAt!: string;
  @IsOptional() @IsUUID() staffProfileId?: string;
  @IsOptional() @IsString() @MaxLength(1200) reason?: string;
}
export class PesapalInitiateDto {
  @IsUUID() bookingId!: string;
  @IsOptional() @IsString() @MaxLength(2048) callbackUrl?: string;
}

export class BookingReviewDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @IsString() @MaxLength(1200) body?: string;
}
