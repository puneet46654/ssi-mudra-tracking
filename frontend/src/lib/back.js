"use client";

import { useRouter } from "next/navigation";

/** Goes to the page the person came from; opened directly by its address, a page goes to `home`. */
export function useBack(home) {
  const router = useRouter();
  return () => {
    const { navigation } = window;
    const before = navigation?.entries()[navigation.currentEntry.index - 1]?.url;
    if (before && !/^\/(login)?$/.test(new URL(before).pathname)) router.back();
    else router.push(home);
  };
}
