"use client";

import { Layers, Pencil, Plus, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { NameDialog } from "@/components/name-dialog";
import { Badge, Button, Card, CardHead, Empty, IconButton, Loading, PageHead } from "@/components/ui/kit";
import { say } from "@/components/ui/toast";
import { send, useApi } from "@/lib/api";
import { useKept } from "@/lib/keep";
import { count } from "@/lib/format";
import type { CatalogItem, InstrumentType } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function TypesPage() {
  const { data, error } = useApi<{ types: InstrumentType[]; instruments: CatalogItem[] }>("/api/catalog");
  const [picked, setPicked] = useKept("types-picked", "");
  const [dialog, setDialog] = useState<"type" | "rename" | "instrument" | CatalogItem | null>(null);
  if (!data) return <><PageHead title="Instruments" /><Loading error={error} /></>;
  const type = data.types.find((t) => t.id === picked) ?? data.types[0];
  const items = data.instruments.filter((i) => i.typeId === type?.id);
  const unsure = data.instruments.filter((i) => i.checkName).length;
  const close = () => setDialog(null);

  return (
    <>
      <PageHead title="Instruments" note="The lists to choose from when a code is added">
        <Button icon={Plus} onClick={() => setDialog("type")}>Add Type</Button>
      </PageHead>
      {unsure > 0 && <p className="mb-4 flex items-center gap-3 rounded-xl bg-warning-bg px-4.5 py-3 text-sm text-warning"><TriangleAlert className="size-4.5 shrink-0" />{count(unsure, "name")} could not be read fully. They are marked Check name until you save the full name.</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[272px_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHead title="Types" note={`${count(data.types.length, "type")}, ${count(data.instruments.length, "instrument")}`} />
          <ul className="divide-y divide-line max-lg:max-h-60 max-lg:overflow-y-auto">
            {data.types.map((t) => {
              const checks = data.instruments.filter((i) => i.typeId === t.id && i.checkName).length;
              return (
                <li key={t.id}>
                  <button type="button" aria-current={t.id === type?.id} onClick={() => setPicked(t.id)} className={cn("flex w-full items-center justify-between gap-3 px-5 py-3 text-left font-medium transition", t.id === type?.id ? "bg-tint" : "hover:bg-subtle")}>
                    <span>{t.name}</span><span className="flex items-center gap-2 text-sm font-normal text-grey tabular-nums">{checks > 0 && <i className="size-2 rounded-full bg-warning" title={`${checks} to check`} />}{data.instruments.filter((i) => i.typeId === t.id).length}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
        {type && (
          <Card>
            <CardHead title={type.name} note={count(items.length, "instrument")}><Button size="sm" icon={Pencil} className="ml-auto" onClick={() => setDialog("rename")}>Rename Type</Button><Button size="sm" look="primary" icon={Plus} onClick={() => setDialog("instrument")}>Add Instrument</Button></CardHead>
            {items.length ? (
              <ul className="grid gap-2.5 p-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((i) => (
                  <li key={i.id} className={cn("flex min-h-13 items-center justify-between gap-2 rounded-xl border border-line py-1.5 pr-2 pl-4", i.hidden && "bg-subtle text-grey")}>
                    <span className="grid justify-items-start gap-1.5 text-sm font-medium">{i.name}{i.checkName && <Badge tone="amber">Check name</Badge>}{i.hidden && <Badge tone="grey" dot={false}>Hidden</Badge>}</span>
                    <IconButton icon={Pencil} label={`Change ${i.name}`} onClick={() => setDialog(i)} />
                  </li>
                ))}
              </ul>
            ) : <Empty icon={Layers} title="No instruments in this type yet" />}
          </Card>
        )}
      </div>
      {dialog === "type" && <NameDialog title="Add Type" label="Name of the type" onClose={close} onSave={async (name) => { const { type: made } = await send<{ type: InstrumentType }>("POST", "/api/catalog/types", { name }); setPicked(made.id); say(`${made.name} added.`); }} />}
      {dialog === "rename" && type && <NameDialog title="Rename Type" note="Instruments already in orders keep the old name." label="Name of the type" start={type.name} onClose={close} onSave={async (name) => { await send("PATCH", `/api/catalog/types/${type.id}`, { name }); say(`${name} saved.`); }} />}
      {dialog === "instrument" && type && <NameDialog title="Add Instrument" note={type.name} label="Name of the instrument" onClose={close} onSave={async (name) => { await send("POST", "/api/catalog/instruments", { typeId: type.id, name }); say(`${name} added.`); }} />}
      {dialog && typeof dialog === "object" && <NameDialog title="Edit Instrument" note={type?.name} label="Name of the instrument" start={dialog.name} hidden={!!dialog.hidden} onClose={close} onSave={async (name, hidden) => { await send("PATCH", `/api/catalog/instruments/${dialog.id}`, { name, hidden }); say(`${name} saved.`); }} />}
    </>
  );
}
