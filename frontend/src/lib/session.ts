"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { forget, send, useApi, useLiveUpdates } from "./api";
import { forgetKept } from "./keep";
import type { Profile, Role } from "./types";

export const homeOf = (role: Role) => (role === "employee" ? "/step" : "/dashboard");

/** The signed-in person. Sends others to the log in page, or to their own home page. */
export function useSession(...roles: Role[]): Profile | null {
  const router = useRouter();
  const { data, error } = useApi<{ user: Profile }>("/api/session");
  const user = data?.user;
  const allowed = !!user && roles.includes(user.role);
  useEffect(() => {
    if (error?.status === 401) router.replace("/login");
    else if (user && !allowed) router.replace(homeOf(user.role));
  }, [error, user, allowed, router]);
  useLiveUpdates(allowed);
  return allowed ? user : null;
}

export function useLogout() {
  const router = useRouter();
  return async () => {
    await send("POST", "/api/logout");
    forget();
    forgetKept();
    router.replace("/login");
  };
}
