"use client";

import { useEffect, useMemo, useState } from "react";
import { useOrganization } from "@/contexts/organization-context";
import { organizationsApi, projectsApi } from "@/lib/api";
import { formatOwnerName } from "@/lib/deal-qualification";

export interface DealOwnerOption {
  id: number;
  label: string;
}

/**
 * Loads active team members eligible to be assigned as a deal owner.
 * Uses org members first and falls back to staff managers when unavailable.
 */
export function useDealOwners(enabled = true) {
  const { activeOrg } = useOrganization();
  const [owners, setOwners] = useState<DealOwnerOption[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setLoading(true);

    const loadOwners = async () => {
      if (activeOrg?.id) {
        try {
          const res = await organizationsApi.listMembers(activeOrg.id);
          if (!cancelled) {
            const activeMembers = (res.members ?? []).filter(
              (m) => m.is_active,
            );
            setOwners(
              activeMembers.map((m) => ({
                id: m.user_id,
                label: formatOwnerName(
                  m.first_name,
                  m.last_name,
                  m.email,
                  "Team member",
                ),
              })),
            );
          }
          return;
        } catch {
          // Fall back to staff managers when caller cannot list org members.
        }
      }

      try {
        const res = await projectsApi.getStaffManagers();
        if (!cancelled) {
          setOwners(
            (res.data ?? []).map((u) => ({
              id: u.id,
              label: formatOwnerName(
                u.first_name,
                u.last_name,
                u.email,
                "Team member",
              ),
            })),
          );
        }
      } catch {
        if (!cancelled) setOwners([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadOwners().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, activeOrg?.id]);

  const ownerMap = useMemo(() => {
    const map: Record<number, string> = {};
    for (const owner of owners) {
      map[owner.id] = owner.label;
    }
    return map;
  }, [owners]);

  return { owners, ownerMap, loading };
}
