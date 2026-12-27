import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { type User } from "@shared/schema";
import { Request, Response, NextFunction } from "express";
import { storage } from "./storage";

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET environment variable is required for JWT authentication");
}

const JWT_SECRET = process.env.SESSION_SECRET;
const JWT_EXPIRES_IN = "7d";

function normalizeRoleValue(role?: string | null): string {
  const raw = String(role || "")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");
  if (raw === "superadmin") return "super_admin";
  return raw;
}

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    actingSuperAdminId?: string;
    managedStoreId?: string;
  };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateToken(user: Pick<User, "id" | "email" | "role">): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: normalizeRoleValue(user.role),
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function generateManagedStoreToken(
  seller: Pick<User, "id" | "email" | "role">,
  superAdminId: string,
  storeId: string,
): string {
  return jwt.sign(
    {
      id: seller.id,
      email: seller.email,
      role: normalizeRoleValue(seller.role),
      actingSuperAdminId: superAdminId,
      managedStoreId: storeId,
    },
    JWT_SECRET,
    { expiresIn: "6h" },
  );
}

export function verifyToken(token: string): any {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

// Account status must override stale 7-day tokens. Cache briefly and invalidate
// it whenever verification or account status changes.
const ACCOUNT_STATUS_TTL_MS = 30_000;
const accountStatusCache = new Map<string, { exists: boolean; isActive: boolean; emailVerified: boolean; role: string; at: number }>();

export function invalidateAccountStatus(userId: string) {
  accountStatusCache.delete(String(userId));
}

async function getAccountStatus(userId: string) {
  const cached = accountStatusCache.get(userId);
  if (cached && Date.now() - cached.at < ACCOUNT_STATUS_TTL_MS) return cached;
  const user = await storage.getUser(userId);
  const status = {
    exists: !!user,
    isActive: (user as any)?.isActive !== false,
    emailVerified: Boolean((user as any)?.emailVerified),
    role: normalizeRoleValue((user as any)?.role),
    at: Date.now(),
  };
  accountStatusCache.set(userId, status);
  return status;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  return authenticateRequest(req, res, next, false);
}

export function requireAuthAllowUnverified(req: AuthRequest, res: Response, next: NextFunction) {
  return authenticateRequest(req, res, next, true);
}

function authenticateRequest(req: AuthRequest, res: Response, next: NextFunction, allowUnverified: boolean) {
  // Try to get token from cookie first, then fall back to Authorization header
  let token = req.cookies?.token;
  
  if (!token) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }
  }
  
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }

  const decoded = verifyToken(token);

  if (!decoded) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  req.user = {
    ...decoded,
    role: normalizeRoleValue(decoded?.role),
  };

  const userId = String(decoded?.id || "");
  if (!userId) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
  getAccountStatus(userId)
    .then(async (status) => {
      if (!status.exists) {
        return res.status(401).json({ error: "Account not found" });
      }
      if (!allowUnverified && !status.emailVerified) {
        return res.status(403).json({
          error: "Email verification required",
          code: "EMAIL_VERIFICATION_REQUIRED",
        });
      }
      // Suspended sellers and riders keep the limited access requireRoleAllowInactive
      // grants them; everyone else is blocked immediately.
      const operational = status.role === "seller" || status.role === "rider";
      if (!status.isActive && !operational) {
        return res.status(403).json({ error: "Account suspended", code: "ACCOUNT_SUSPENDED" });
      }
      // Use the role in the database, not the one written into the 7-day token,
      // so a demoted admin loses admin rights on every endpoint straight away.
      if (status.role && req.user) req.user.role = status.role;
      if (req.user?.actingSuperAdminId) {
        const ownerStatus = await getAccountStatus(req.user.actingSuperAdminId);
        if (!ownerStatus.exists || !ownerStatus.isActive || !ownerStatus.emailVerified || ownerStatus.role !== "super_admin") {
          return res.status(403).json({ error: "The super-admin account that started this managed session is no longer active." });
        }
      }
      next();
    })
    .catch((error) => {
      console.warn("[auth] account status check failed:", error?.message || error);
      res.status(503).json({ error: "Account status is temporarily unavailable. Please try again." });
    });
}

export function requireRole(...roles: string[]) {
  return buildRequireRole({ allowInactiveOperationalUsers: false }, ...roles);
}

export function requireRoleAllowInactive(...roles: string[]) {
  return buildRequireRole({ allowInactiveOperationalUsers: true }, ...roles);
}

function buildRequireRole(
  options: { allowInactiveOperationalUsers: boolean },
  ...roles: string[]
) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const latestUser = await storage.getUser(req.user.id);
    if (!latestUser) {
      return res.status(401).json({ error: "Authentication required" });
    }

    // Enforce current DB role/approval, not token snapshot role.
    const latestRole = normalizeRoleValue(latestUser.role);
    const allowedRoles = roles.map((role) => normalizeRoleValue(role));
    if (!allowedRoles.includes(latestRole)) {
      return res.status(403).json({ error: "Insufficient permissions" });
    }

    if (!latestUser.isApproved && (latestRole === "seller" || latestRole === "rider")) {
      return res.status(403).json({ error: "Account pending approval" });
    }

    const isInactiveOperationalUser =
      latestUser.isActive === false && (latestRole === "seller" || latestRole === "rider");
    if (latestUser.isActive === false && !(options.allowInactiveOperationalUsers && isInactiveOperationalUser)) {
      return res.status(401).json({ error: "Authentication required" });
    }

    // Keep downstream checks aligned with freshest role value.
    req.user.role = latestRole;

    next();
  };
}

export function requirePermission(...permissions: string[]) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const requesterRole = normalizeRoleValue(req.user.role);
    if (requesterRole !== "admin" && requesterRole !== "super_admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    if (requesterRole === "super_admin") {
      return next();
    }

    try {
      const { db } = await import("../db");
      const { adminPermissions } = await import("@shared/schema");
      const { eq } = await import("drizzle-orm");

      const [userPermissions] = await db
        .select()
        .from(adminPermissions)
        .where(eq(adminPermissions.userId, req.user.id));

      // Default admin permissions — full access except the super_admin-only gates
      const ADMIN_DEFAULTS: Record<string, boolean> = {
        canManageUsers: true,
        canManageProducts: true,
        canManageOrders: true,
        canManageStores: true,
        canManageCategories: true,
        canManageAdmins: false,        // super_admin only
        canEditPasswords: false,       // super_admin only
        canManageRoles: false,         // super_admin only
        canManagePlatformSettings: true,
        canViewAnalytics: true,
        canManagePromotions: true,
        canManageReviews: true,
        canManagePayouts: true,
        canViewPayouts: true,
        canManageFeatures: false,      // super_admin only
      };

      const perms = userPermissions ?? ADMIN_DEFAULTS;

      const hasPermission = permissions.every((permission) => {
        switch (permission) {
          case "manage_users":
            return perms.canManageUsers ?? ADMIN_DEFAULTS.canManageUsers;
          case "manage_products":
            return perms.canManageProducts ?? ADMIN_DEFAULTS.canManageProducts;
          case "manage_orders":
            return perms.canManageOrders ?? ADMIN_DEFAULTS.canManageOrders;
          case "manage_stores":
            return perms.canManageStores ?? ADMIN_DEFAULTS.canManageStores;
          case "manage_categories":
            return perms.canManageCategories ?? ADMIN_DEFAULTS.canManageCategories;
          case "manage_admins":
            return perms.canManageAdmins ?? ADMIN_DEFAULTS.canManageAdmins;
          case "edit_passwords":
            return perms.canEditPasswords ?? ADMIN_DEFAULTS.canEditPasswords;
          case "manage_roles":
            return perms.canManageRoles ?? ADMIN_DEFAULTS.canManageRoles;
          case "manage_platform_settings":
            return perms.canManagePlatformSettings ?? ADMIN_DEFAULTS.canManagePlatformSettings;
          case "view_analytics":
            return perms.canViewAnalytics ?? ADMIN_DEFAULTS.canViewAnalytics;
          case "manage_promotions":
            return perms.canManagePromotions ?? ADMIN_DEFAULTS.canManagePromotions;
          case "manage_reviews":
            return perms.canManageReviews ?? ADMIN_DEFAULTS.canManageReviews;
          case "manage_payouts":
            return (perms as any).canManagePayouts ?? ADMIN_DEFAULTS.canManagePayouts;
          case "view_payouts":
            return (perms as any).canViewPayouts ?? ADMIN_DEFAULTS.canViewPayouts;
          case "manage_features":
            return (perms as any).canManageFeatures ?? ADMIN_DEFAULTS.canManageFeatures;
          default:
            return true; // Unknown permissions default to allowed for admins
        }
      });

      if (!hasPermission) {
        return res.status(403).json({ error: "Insufficient permissions for this action" });
      }

      next();
    } catch (error) {
      console.error("Permission check error:", error);
      return res.status(500).json({ error: "Failed to verify permissions" });
    }
  };
}

export function requireStoreDataDeletionPermission() {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || normalizeRoleValue(req.user.role) !== "super_admin") {
      return res.status(403).json({ error: "Super admin access required" });
    }
    try {
      const { db } = await import("../db");
      const { adminPermissions } = await import("@shared/schema");
      const { eq } = await import("drizzle-orm");
      const [permissions] = await db
        .select({ allowed: adminPermissions.canDeleteStoreData })
        .from(adminPermissions)
        .where(eq(adminPermissions.userId, req.user.id))
        .limit(1);
      if (permissions?.allowed !== true) {
        return res.status(403).json({ error: "This super admin has not been granted store-data deletion permission" });
      }
      return next();
    } catch (error) {
      console.error("Store-data deletion permission check failed:", error);
      return res.status(500).json({ error: "Failed to verify store-data deletion permission" });
    }
  };
}

/**
 * Apply permission checks only when the authenticated user is admin/super_admin.
 * Useful for mixed-role routes (e.g., admin + seller) so non-admin roles are not blocked.
 */
export function requirePermissionIfAdmin(...permissions: string[]) {
  const adminPermissionMiddleware = requirePermission(...permissions);
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const requesterRole = normalizeRoleValue(req.user.role);
    if (requesterRole === "admin" || requesterRole === "super_admin") {
      return adminPermissionMiddleware(req, res, next);
    }
    return next();
  };
}

const ROLE_FEATURE_DEFAULTS: Record<string, Record<string, boolean>> = {
  super_admin: {},
  admin: {
    "products.viewAll": true,
    "orders.view": true,
    "orders.manage": true,
    "users.view": true,
    "users.approve": true,
    "settings.view": true,
    "settings.edit": true,
    "analytics.view": true,
    "promotions.manage": true,
    "reviews.manage": true,
    "messages.view": true,
    "messages.send": true,
    "support.manage": true,
    "support.view": true,
    "profile.manage": true,
    "maps.view": true,
  },
  seller: {
    "products.create": true,
    "products.edit": true,
    "products.delete": true,
    "orders.view": true,
    "orders.manage": true,
    "messages.view": true,
    "messages.send": true,
    "support.view": true,
    "store.manage": true,
    "payouts.request": true,
    "promotions.manage": true,
    "reviews.manage": true,
    "analytics.view": true,
    "profile.manage": true,
    "maps.view": true,
  },
  rider: {
    "orders.view": true,
    "deliveries.view": true,
    "deliveries.manage": true,
    "tracking.update": true,
    "messages.view": true,
    "messages.send": true,
    "support.view": true,
    "earnings.view": true,
    "profile.manage": true,
    "maps.view": true,
  },
  pickup_agent: {
    "orders.view": true,
    "support.view": true,
    "profile.manage": true,
  },
  agent: {
    "orders.view": true,
    "support.view": true,
    "support.manage": true,
    "messages.view": true,
    "messages.send": true,
    "users.view": true,
    "profile.manage": true,
    "maps.view": true,
  },
  buyer: {
    "orders.create": true,
    "orders.view": true,
    "messages.view": true,
    "messages.send": true,
    "support.view": true,
    "wishlist.manage": true,
    "profile.manage": true,
    "maps.view": true,
  },
};

const SUPER_ADMIN_ABSOLUTE_KEYS = Array.from(
  new Set([
    ...Object.values(ROLE_FEATURE_DEFAULTS).flatMap((record) => Object.keys(record || {})),
    "canManageUsers",
    "canManageProducts",
    "canManageOrders",
    "canManageStores",
    "canManageCategories",
    "canManageAdmins",
    "canEditPasswords",
    "canManageRoles",
    "canManagePlatformSettings",
    "canViewAnalytics",
    "canManagePromotions",
    "canManageReviews",
    "canManagePayouts",
    "canViewPayouts",
    "canManageFeatures",
    "manage_users",
    "manage_products",
    "manage_orders",
    "manage_stores",
    "manage_categories",
    "manage_admins",
    "edit_passwords",
    "manage_roles",
    "manage_platform_settings",
    "view_analytics",
    "manage_promotions",
    "manage_reviews",
  ]),
);

const buildSuperAdminAbsoluteFeatures = (configured: Record<string, boolean> = {}): Record<string, boolean> => {
  const absolute = {} as Record<string, boolean>;
  Array.from(new Set([...SUPER_ADMIN_ABSOLUTE_KEYS, ...Object.keys(configured || {})])).forEach((key) => {
    absolute[key] = true;
  });
  return absolute;
};

export async function resolveRoleFeatures(role: string): Promise<Record<string, boolean>> {
  const normalizedRole = normalizeRoleValue(role);
  const defaults = ROLE_FEATURE_DEFAULTS[normalizedRole] || {};
  try {
    const { db } = await import("../db");
    const { roleFeatures } = await import("@shared/schema");
    const { eq } = await import("drizzle-orm");
    if (normalizedRole === "super_admin") {
      const configuredRows = await db
        .select({ features: roleFeatures.features })
        .from(roleFeatures);
      const discoveredKeys = configuredRows.flatMap((row: any) =>
        Object.keys((row?.features || {}) as Record<string, boolean>),
      );
      const discoveredFeatureMap = Object.fromEntries(discoveredKeys.map((key) => [key, true])) as Record<
        string,
        boolean
      >;
      return buildSuperAdminAbsoluteFeatures(discoveredFeatureMap);
    }

    const [configured] = await db
      .select({ features: roleFeatures.features })
      .from(roleFeatures)
      .where(eq(roleFeatures.role, normalizedRole as any))
      .limit(1);
    const configuredFeatures = (configured?.features || {}) as Record<string, boolean>;
    const merged = { ...defaults, ...configuredFeatures };
    if (normalizedRole === "rider") {
      merged["maps.view"] = true;
    }
    return merged;
  } catch {
    if (normalizedRole === "super_admin") {
      return buildSuperAdminAbsoluteFeatures();
    }
    if (normalizedRole === "rider") {
      return { ...defaults, "maps.view": true };
    }
    return defaults;
  }
}

export function requireRoleFeature(...features: string[]) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    // Self-service safety net:
    // Never lock authenticated users out of managing their own profile due to
    // stale/misconfigured role-feature rows.
    if (features.every((f) => f === "profile.manage")) {
      return next();
    }

    const requesterRole = normalizeRoleValue(req.user.role);
    if (requesterRole === "super_admin") {
      return next();
    }

    const resolved = await resolveRoleFeatures(requesterRole);
    // Keep profile editing available even if role-feature configuration is stale.
    const missing = features.filter((f) => f !== "profile.manage" && resolved[f] !== true);
    if (missing.length > 0) {
      console.warn(`[RBAC] Role feature denied user=${req.user.id} role=${req.user.role} missing=${missing.join(",")}`);
      return res.status(403).json({
        error: "Feature access denied",
        missingFeatures: missing,
      });
    }

    return next();
  };
}

export function requireRoleFeatureIfRole(roles: string[], ...features: string[]) {
  const featureMiddleware = requireRoleFeature(...features);
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: "Authentication required" });
    }
    const requesterRole = normalizeRoleValue(req.user.role);
    const normalizedRoles = roles.map((role) => normalizeRoleValue(role));
    if (!normalizedRoles.includes(requesterRole)) {
      return next();
    }
    return featureMiddleware(req, res, next);
  };
}
