"use client";

import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { NameDialog } from "@/components/name-dialog";
import { Badge, Button, Card, IconButton, Loading, PageHead } from "@/components/ui/kit";
import { say } from "@/components/ui/toast";
import { send, useApi } from "@/lib/api";
import { count } from "@/lib/format";
import { useIsAdmin } from "@/lib/me";
import type { DefectType } from "@/lib/types";

export default function DefectTypesPage() {
  const admin = useIsAdmin();
  const { data, error } = useApi<{ types: (DefectType & { usedThisMonth: number })[] }>("/api/defect-types");
  const [dialog, setDialog] = useState<"new" | DefectType | null>(null);
  const most = Math.max(1, ...(data?.types.map((t) => t.usedThisMonth) ?? []));
  return (
    <>
      <PageHead title="Defect Types" note="What employees choose from when an instrument is defective">
        {admin && <Button look="primary" icon={Plus} onClick={() => setDialog("new")}>Add Defect Type</Button>}
      </PageHead>
      {!data ? <Loading error={error} /> : (
        <Card className="max-w-4xl">
          <ul className="divide-y divide-line">
            {data.types.map((t) => (
              <li key={t.id} className="flex min-h-15 items-center gap-4 py-1.5 pr-3 pl-5">
                <span className="flex flex-1 items-center gap-2 font-medium">{t.name}{t.hidden && <Badge tone="grey" dot={false}>Hidden</Badge>}</span>
                <span aria-hidden className="h-2 w-52 overflow-hidden rounded-full bg-mist2 max-md:hidden"><i className="block h-full rounded-full bg-held" style={{ width: `${(t.usedThisMonth / most) * 100}%` }} /></span>
                <span className="w-36 text-right text-sm text-grey">{t.usedThisMonth ? `${count(t.usedThisMonth, "time")} this month` : "Not used this month"}</span>
                {admin && <IconButton icon={Pencil} label={`Change ${t.name}`} onClick={() => setDialog(t)} />}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {dialog === "new" && <NameDialog title="Add Defect Type" note="Employees can choose it on the tablet." label="Name of the defect" onClose={() => setDialog(null)} onSave={async (name) => { await send("POST", "/api/defect-types", { name }); say(`${name} added.`); }} />}
      {dialog && dialog !== "new" && <NameDialog title="Edit Defect Type" label="Name of the defect" start={dialog.name} hidden={!!dialog.hidden} onClose={() => setDialog(null)} onSave={async (name, hidden) => { await send("PATCH", `/api/defect-types/${dialog.id}`, { name, hidden }); say(`${name} saved.`); }} />}
    </>
  );
}
