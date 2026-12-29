"use client";

import { Database } from "lucide-react";
import { useState } from "react";
import { SAMPLE_PASSWORD } from "@backend/sample/sample-data";
import { Button, Dialog, DialogActions } from "./ui/kit";
import { say } from "./ui/toast";
import { forget } from "@/lib/api";
import { resetLocalData } from "@/lib/local-backend";

/** Only in local use: who can log in, and starting the browser's data over. */
export default function LocalData({ onPick }: { onPick: (username: string, password: string) => void }) {
  const [asking, setAsking] = useState<"sample" | "empty" | null>(null);
  const fill = (username: string) => onPick(username, SAMPLE_PASSWORD);
  return (
    <section className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[24px] border border-white bg-white/80 px-6 py-4">
      <p className="flex items-center gap-3"><Database className="size-5 shrink-0 text-primary" /><span><b className="font-semibold">Local use.</b> The data is kept in this browser only.</span></p>
      <div className="flex flex-wrap gap-2 md:ml-auto">
        {[["admin", "Administrator"], ["manager", "Manager"], ["neha.joshi", "Step employee"]].map(([username, label]) => (
          <Button key={username} size="sm" onClick={() => fill(username)}>{label}</Button>
        ))}
        <Button size="sm" onClick={() => setAsking("sample")}>Reset Sample</Button>
        <Button size="sm" onClick={() => setAsking("empty")}>Start Empty</Button>
      </div>
      {asking && (
        <Dialog title={asking === "sample" ? "Reset the sample data?" : "Start empty?"} onClose={() => setAsking(null)}>
          <p className="text-ink2">
            Everything saved in this browser is deleted and cannot be brought back.{" "}
            {asking === "sample" ? "The sample employees, orders and instruments are added again." : "Only the sample administrator and the lists stay."}
          </p>
          <DialogActions>
            <Button onClick={() => setAsking(null)}>Cancel</Button>
            <Button look="danger" onClick={async () => {
              await resetLocalData(asking);
              forget();
              setAsking(null);
              say(asking === "sample" ? "Sample data added again." : "Everything deleted. Log in as the administrator to begin.");
            }}>{asking === "sample" ? "Reset Sample" : "Delete Everything"}</Button>
          </DialogActions>
        </Dialog>
      )}
    </section>
  );
}
