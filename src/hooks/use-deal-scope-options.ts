"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  dealsApi,
  getApiErrorMessage,
  type DealScopeOption,
} from "@/lib/api";

export function useDealScopeOptions(enabled = true) {
  const [options, setOptions] = useState<DealScopeOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await dealsApi.getScopeOfWorkOptions();
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      setOptions(Array.isArray(res.options) ? res.options : []);
      setLoaded(true);
    } catch (err) {
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      setError(
        getApiErrorMessage(err, "Failed to load scope of work options."),
      );
      setLoaded(false);
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void load();
    return () => {
      requestIdRef.current += 1;
    };
  }, [enabled, load]);

  const labelByValue = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of options) {
      map.set(opt.value, opt.label);
    }
    return map;
  }, [options]);

  const labelFor = useCallback(
    (value: string) => labelByValue.get(value) ?? value,
    [labelByValue],
  );

  return { options, loading, error, loaded, reload: load, labelFor };
}
