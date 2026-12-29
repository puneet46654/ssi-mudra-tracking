"use client";

import { createContext, useContext } from "react";

/** The signed-in person, for the office pages. */
export const Me = createContext(null);
export const useMe = () => useContext(Me);
/** Administrators change things; managers only look. */
export const useIsAdmin = () => useContext(Me)?.role === "admin";
