"use client";

import { CalendarDays, Download, Nfc, PackageCheck, Pencil, ScanLine, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AddCode } from "@/components/add-code";
import { Figures } from "@/components/figures";
import { LineStrip } from "@/components/line-board";
import { OrderDialog } from "@/components/order-dialog";
import { nowAt, StatusBadge } from "@/components/status";
import { Button, Card, CardHead, Code, Dialog, DialogActions, Empty, IconButton, Loading, PageHead, Row, Table, usePages } from "@/components/ui/kit";
import { say } from "@/components/ui/toast";
import { send, useApi } from "@/lib/api";
import { saveExcel } from "@/lib/export";
import { dayTime, dueIn, fullDay, plainDay, useNow } from "@/lib/format";
import { useIsAdmin } from "@/lib/me";
import type { CatalogItem, Instrument, InstrumentType, Order } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function OrderPage() {
  const { no } = useParams<{ no: string }>();
  const { data, error } = useApi<{ order: Order; instruments: Instrument[] }>(`/api/orders/${no}`);
  const catalog = useApi<{ types: InstrumentType[]; instruments: CatalogItem[] }>("/api/catalog").data;
  const admin = useIsAdmin();
  const now = useNow();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState<Instrument | null>(null);
  const { rows, footer } = usePages(data?.instruments ?? [], `order-${no}`);
  if (!data) return <><PageHead title={`Order ${no}`} home="/orders" /><Loading error={error} /></>;
  const { order, instruments } = data;
  const left = order.quantity - order.added;
  const due = dueIn(order.dueDate, now);
  const adding = admin && left > 0;

  return (
    <>
      <PageHead title={`Order ${order.no}`} home="/orders" note={`Created by ${order.createdBy}, ${dayTime(order.createdAt)}`}>
        {admin && <Button icon={Pencil} onClick={() => setEditing(true)}>Edit Order</Button>}
        <Button icon={Download} disabled={!instruments.length} onClick={() => saveExcel({
          file: `Order-${order.no}`, title: `Order ${order.no}`, subtitle: `${order.added} of ${order.quantity} codes added, due ${fullDay(order.dueDate)}`, rows: instruments,
          columns: [
            { title: "Code on the back", width: 24, value: (i) => i.display }, { title: "Instrument", width: 32, value: (i) => i.name }, { title: "Type", width: 28, value: (i) => i.typeName },
            { title: "Date on code", width: 14, value: (i) => plainDay(i.codeDate) }, { title: "Code added", value: (i) => dayTime(i.createdAt) }, { title: "Now at", width: 12, value: nowAt }, { title: "Defects", width: 10, value: (i) => i.defects },
          ],
        })}>Excel</Button>
      </PageHead>
      <Figures items={[
        { label: "Codes added", icon: ScanLine, value: `${order.added} of ${order.quantity}`, note: left ? `${left} left to add` : "all added" },
        { label: "Received in store", value: `${order.completed} of ${order.quantity}`, note: order.completed ? undefined : "none yet", icon: PackageCheck },
        { label: "Due", icon: CalendarDays, value: fullDay(order.dueDate), note: order.status === "open" ? due.text : "completed", tone: due.late && order.status === "open" ? "red" : undefined },
      ]} />
      {instruments.length > 0 && <Card className="mb-4 max-md:hidden"><LineStrip instruments={instruments} /></Card>}

      <div className={cn("grid items-start gap-4", adding && "lg:grid-cols-[340px_minmax(0,1fr)]")}>
        {adding && (
          <Card className="lg:sticky lg:top-25">
            <CardHead title="Add instrument code" />
            <div className="p-5">
              <AddCode memory={`order-${order.no}`} types={catalog?.types ?? []} instruments={catalog?.instruments ?? []}
                onSave={async (entry) => { await send("POST", `/api/orders/${order.no}/codes`, entry); say("Code saved. The instrument now waits at Step 1."); }} />
            </div>
          </Card>
        )}
        <Card>
          <CardHead title="Instruments in this order"><p className="text-sm text-grey">Newest first</p></CardHead>
          {rows.length ? (
            <Table head={["Code", "Instrument", "Now at", "Status", "", ""]}>
              {rows.map((i) => (
                <Row key={i.code} to={`/trace?code=${i.code}`}>
                  <td><Link href={`/trace?code=${i.code}`} className="hover:underline"><Code>{i.display}</Code></Link></td>
                  <td><span className="font-medium">{i.name}</span><span className="block text-sm text-grey">{i.typeName}</span></td>
                  <td className="whitespace-nowrap text-ink2">{nowAt(i)}</td>
                  <td className="state"><StatusBadge status={i.state} /></td>
                  <td>{admin && i.step === 1 && i.state === "waiting" && !i.startedAt && <IconButton icon={Trash2} label={`Remove code ${i.display}`} onClick={() => setRemoving(i)} className="-my-1.5 ml-auto hover:bg-danger-bg hover:text-danger" />}</td>
                </Row>
              ))}
            </Table>
          ) : <Empty icon={Nfc} title="No codes yet">{adding ? "Choose the type and the instrument, then type or scan the first code." : "The administrator adds the codes."}</Empty>}
          {footer}
        </Card>
      </div>

      {editing && <OrderDialog order={order} onClose={() => setEditing(false)} />}
      {removing && (
        <Dialog title="Remove this code?" onClose={() => setRemoving(null)}>
          <div className="rounded-xl bg-subtle p-4"><Code className="text-xl">{removing.display}</Code><p className="mt-1 text-ink2">{removing.name}</p></div>
          <p className="mt-4 text-ink2">Use this when the code was typed wrongly. Work on this instrument has not started.</p>
          <DialogActions>
            <Button onClick={() => setRemoving(null)}>Cancel</Button>
            <Button look="danger" icon={Trash2} onClick={async () => { await send("DELETE", `/api/instruments/${removing.code}`); setRemoving(null); say("Code removed."); }}>Remove Code</Button>
          </DialogActions>
        </Dialog>
      )}
    </>
  );
}
