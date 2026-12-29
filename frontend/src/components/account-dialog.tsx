"use client";

import { Check, KeyRound } from "lucide-react";
import { useState } from "react";
import { stepName } from "@backend/lib/steps";
import { send } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { Button, Dialog, DialogActions, Field, FormError, Input, Tile, useSubmit } from "./ui/kit";
import { say } from "./ui/toast";

const ROLE = { admin: "Administrator", manager: "Manager", employee: "Step employee" };

/** Who is logged in, and changing the own password. */
export function AccountDialog({ user, onClose }: { user: Profile; onClose: () => void }) {
  const [changing, setChanging] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const { onSubmit, busy, error } = useSubmit(async () => {
    if (next !== again) throw new Error("The two new passwords are not the same.");
    await send("POST", "/api/password", { current, next });
    say("Password changed. Other devices are logged out.");
    onClose();
  });
  return (
    <Dialog title={changing ? "Change Password" : "My Account"} onClose={onClose}>
      {changing ? (
        <form onSubmit={onSubmit} className="grid gap-4">
          <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
          <Field label="Present password"><Input autoFocus type="password" autoComplete="current-password" required value={current} onChange={(event) => setCurrent(event.target.value)} /></Field>
          <Field label="New password" note="At least 8 characters"><Input type="password" autoComplete="new-password" required minLength={8} maxLength={200} value={next} onChange={(event) => setNext(event.target.value)} /></Field>
          <Field label="New password again"><Input type="password" autoComplete="new-password" required value={again} onChange={(event) => setAgain(event.target.value)} /></Field>
          <div><FormError>{error}</FormError><DialogActions><Button onClick={() => setChanging(false)}>Back</Button><Button type="submit" look="primary" icon={Check} busy={busy}>Save Password</Button></DialogActions></div>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 rounded-2xl bg-subtle p-4.5">
            <Tile label="Name">{user.name}</Tile><Tile label="Login ID">{user.username}</Tile>
            <Tile label="Role">{ROLE[user.role]}</Tile><Tile label="Department">{user.department}</Tile>
            {user.role === "employee" && <Tile label="My steps" className="col-span-2">{user.steps.map((no) => `${no}. ${stepName(no)}`).join(", ") || "None yet"}</Tile>}
          </div>
          <DialogActions><Button onClick={onClose}>Close</Button><Button look="primary" icon={KeyRound} onClick={() => setChanging(true)}>Change Password</Button></DialogActions>
        </>
      )}
    </Dialog>
  );
}
