import { createParamDecorator, ForbiddenException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/access-token.guard.js";
import type { TenantContext } from "./organization.types.js";

export const CurrentTenant = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  const tenant = request.tenant as TenantContext | undefined;
  if (!tenant) throw new ForbiddenException("A resolved organization context is required.");
  return tenant;
});
