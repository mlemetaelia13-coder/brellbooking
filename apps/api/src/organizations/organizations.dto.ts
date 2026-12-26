import { IsArray, IsEmail, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ArrayMaxSize, ArrayUnique } from "class-validator";

export class CreateOrganizationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsString()
  @Matches(/^[a-z0-9][a-z0-9-]{2,79}$/)
  slug!: string;

  @IsIn(["BUSINESS", "AGENCY"])
  type!: "BUSINESS" | "AGENCY";
}

export class InviteMemberDto {
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsIn(["ADMIN", "MANAGER", "STAFF"])
  role!: "ADMIN" | "MANAGER" | "STAFF";

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsString({ each: true })
  branchScope?: string[];
}

export class LinkAgencyClientDto {
  @IsString()
  clientOrgId!: string;

  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  delegatedPermissions!: string[];
}

export class ApproveAgencyLinkDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  delegatedPermissions?: string[];
}

export class SetActiveOrganizationDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string | null;
}

export class AcceptInvitationDto {
  @IsString()
  @MinLength(32)
  @MaxLength(256)
  token!: string;
}
