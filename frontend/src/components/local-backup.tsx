"use client";

import { Download, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { dayOf } from "@backend/lib/dates";
import { forget } from "@/lib/api";
import { count, dayTime } from "@/lib/format";
import { forgetKept } from "@/lib/keep";
import { readBackup, restoreBackup, takeBackup, type Backup } from "@/lib/local-backend";
import { Button, Card, CardHead, Dialog, DialogActions } from "./ui/kit";
import { say, sayError } from "./ui/toast";

/** Only in local use: the data lives in this browser, so it can be saved to a file and put back. */
export default function LocalBackup() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Backup | null>(null);
  return (
    <Card className="mt-4">
      <CardHead title="Backup" note="The data is only in this browser. Clearing the browser deletes it, so keep a backup file. The file holds all employees and orders: keep it private.">
        <div className="flex flex-wrap gap-2.5">
          <Button icon={Download} onClick={async () => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(await takeBackup());
            link.download = `SSI-Mudra-backup-${dayOf(Date.now())}.json`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
            say("Backup saved in your downloads.");
          }}>Save Backup</Button>
          <Button icon={Upload} onClick={() => picker.current?.click()}>Restore Backup</Button>
          <input ref={picker} type="file" accept=".json,application/json" aria-label="Backup file" hidden onChange={async (event) => {
            const [file] = event.target.files ?? [];
            event.target.value = "";
            if (file) try { setFound(readBackup(await file.text())); } catch (err) { sayError(err); }
          }} />
        </div>
      </CardHead>
      {found && (
        <Dialog title="Restore this backup?" onClose={() => setFound(null)}>
          <p className="text-ink2">Saved {dayTime(found.savedAt)}, with {count(found.rows.filter((r) => r.PK.startsWith("ORDER#")).length, "order")} and {count(found.rows.filter((r) => r.PK.startsWith("USER#")).length, "employee")}.</p>
          <p className="mt-2 font-medium text-danger-ink">Everything in this browser now is replaced by it. This cannot be undone.</p>
          <DialogActions>
            <Button onClick={() => setFound(null)}>Cancel</Button>
            <Button look="danger" onClick={async () => { await restoreBackup(found); forget(); forgetKept(); say("Backup restored. Please log in."); router.replace("/login"); }}>Replace Everything</Button>
          </DialogActions>
        </Dialog>
      )}
    </Card>
  );
}
