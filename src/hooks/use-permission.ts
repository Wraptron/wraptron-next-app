"use client";

import { useCallback } from "react";
import { useOrganization } from "@/contexts/organization-context";
import { hasPermission } from "@/lib/nav-access";

/** `can("invoices.update")` for the active org; owners and super admins always pass. */
export function usePermission() {
  const { permissions, isOwner } = useOrganization();
  return useCallback(
    (name: string) => isOwner || hasPermission(permissions, name),
    [isOwner, permissions],
  );
}
