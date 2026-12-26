import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "../auth/access-token.guard.js";
import type { TenantContext } from "./organization.types.js";
import { REQUIRED_PERMISSIONS_KEY } from "./require-permissions.decorator.js";

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const tenant = request.tenant as TenantContext | undefined;
    if (!tenant) throw new ForbiddenException("Tenant context was not resolved.");

    const granted = tenant.permissions;
    const allowed = granted.includes("*") || required.every((permission) => granted.includes(permission));
    if (!allowed) throw new ForbiddenException("Your workspace role or delegated agency permissions do not allow this action.");
    return true;
  }
}
