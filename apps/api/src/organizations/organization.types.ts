export type TenantAccessMode = "DIRECT" | "AGENCY";

export type TenantContext = {
  id: string;
  name: string;
  type: "BUSINESS" | "AGENCY";
  accessMode: TenantAccessMode;
  role: "OWNER" | "ADMIN" | "MANAGER" | "STAFF";
  /** Empty means unrestricted branch access; otherwise restrict queries to these branch IDs. */
  branchScope: string[];
  agencyOrgId?: string;
  permissions: string[];
};
