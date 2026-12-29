"use client";

import { createContext, useContext } from "react";
import type { Profile } from "./types";

/** The signed-in person, for the office pages. */
export const Me = createContext<Profile | null>(null);
export const useMe = () => useContext(Me);
/** Administrators change things; managers only look. */
export const useIsAdmin = () => useContext(Me)?.role === "admin";
