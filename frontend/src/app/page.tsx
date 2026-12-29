"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loading } from "@/components/ui/kit";
import { useApi } from "@/lib/api";
import { homeOf } from "@/lib/session";
import type { Profile } from "@/lib/types";

export default function Start() {
  const router = useRouter();
  const { data, error } = useApi<{ user: Profile }>("/api/session");
  useEffect(() => {
    if (data) router.replace(homeOf(data.user.role));
    else if (error?.status === 401) router.replace("/login");
  }, [data, error, router]);
  return <><title>SSI Mudra Tracking</title><Loading error={error && error.status !== 401 ? error : undefined} /></>;
}
