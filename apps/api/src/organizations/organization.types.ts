export type TenantAccessMode = "DIRECT" | "AGENCY";

export type TenantContext = {
  id: string;
  name: string;
  type: "BUSINESS" | "AGENCY";
  accessMode: TenantAccessMode;
  role: "OWNER" | "ADMIN" | "MANAGER" | "STAFF";
  agencyOrgId?: string;
  permissions: string[];
};
