"use client";

import { ClipboardList, Clock, FileClock, PackageCheck, Plus, ScanLine } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Figures, Progress } from "@/components/figures";
import { OrderDialog } from "@/components/order-dialog";
import { Badge, Button, Card, Empty, Filters, Loading, PageHead, Row, SearchBox, Segmented, Table, usePages, useSort } from "@/components/ui/kit";
import { useApi } from "@/lib/api";
import { dueIn, fullDay, useNow } from "@/lib/format";
import { useKept } from "@/lib/keep";
import { useIsAdmin } from "@/lib/me";
import type { Order } from "@/lib/types";

const TABS = [{ value: "open", label: "Open" }, { value: "completed", label: "Completed" }, { value: "all", label: "All" }] as const;

export default function OrdersPage() {
  const { data, error } = useApi<{ orders: Order[]; nextNo: number }>("/api/orders");
  const admin = useIsAdmin();
  const now = useNow();
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useKept<(typeof TABS)[number]["value"]>("orders-tab", "open");
  const [search, setSearch] = useKept("orders-search", "");
  const all = data?.orders ?? [];
  const inTab = (value: string) => all.filter((o) => value === "all" || o.status === value);
  const running = inTab("open");
  const late = running.filter((o) => dueIn(o.dueDate, now).late).length;
  const number = search.replace(/\D/g, "");
  // A number is looked up in all orders, whichever tab is open.
  const { sorted, column } = useSort<Order>("orders", { no: (o) => o.no, due: (o) => o.dueDate, added: (o) => o.added / o.quantity, done: (o) => o.completed / o.quantity }, "-no");
  const { rows, footer } = usePages(sorted(number ? all.filter((o) => String(o.no).includes(number)) : inTab(tab)), "orders");

  return (
    <>
      <PageHead title="Orders">{admin && data && <Button look="primary" icon={Plus} onClick={() => setCreating(true)}>New Order</Button>}</PageHead>
      {data && all.length > 0 && (
        <Figures items={[
          { label: "Open orders", value: running.length, icon: ClipboardList },
          { label: "Codes still to add", value: running.reduce((sum, o) => sum + o.quantity - o.added, 0), icon: ScanLine },
          { label: "Still to come to store", value: running.reduce((sum, o) => sum + o.quantity - o.completed, 0), icon: PackageCheck },
          { label: "Orders past the due date", value: late, icon: Clock, tone: late ? "red" : undefined },
        ]} />
      )}
      {!data ? <Loading error={error} /> : (
        <Card>
          <Filters>
            <Segmented label="Status" value={tab} onChange={setTab} options={TABS.map(({ value, label }) => ({ value, label: <>{label}<span className="text-grey tabular-nums">{inTab(value).length}</span></> }))} />
            <SearchBox aria-label="Order number" placeholder="Order number" value={search} onChange={(event) => setSearch(event.target.value)} className="ml-auto w-50" />
          </Filters>
          {rows.length ? (
            <Table head={[column("Order", "no", "largest"), column("Due", "due"), column("Codes added", "added"), column("Received in store", "done", "largest"), "Status", ""]}>
              {rows.map((o) => {
                const due = dueIn(o.dueDate, now);
                return (
                  <Row key={o.no} to={`/orders/${o.no}`}>
                    <td className="whitespace-nowrap"><Link href={`/orders/${o.no}`} className="text-[16px] font-semibold hover:underline">Order {o.no}</Link></td>
                    <td className="whitespace-nowrap">{fullDay(o.dueDate)}{o.status === "open" && <span className={due.late ? "ml-2 text-sm font-medium text-danger-ink max-sm:ml-0 max-sm:block" : "ml-2 text-sm text-grey max-sm:ml-0 max-sm:block"}>{due.text}</span>}</td>
                    <td><Progress value={o.added} total={o.quantity} /></td>
                    <td><Progress value={o.completed} total={o.quantity} tone="bg-done" /></td>
                    <td className="state"><Badge tone={o.status === "open" ? "blue" : "green"}>{o.status === "open" ? "Open" : "Completed"}</Badge></td>
                  </Row>
                );
              })}
            </Table>
          ) : (
            <Empty icon={FileClock} title={!all.length ? "No orders yet" : number ? `No order with ${number}` : `No ${tab} orders`}>
              {!all.length && admin && <Button look="primary" icon={Plus} className="mt-3" onClick={() => setCreating(true)}>Make the First Order</Button>}
            </Empty>
          )}
          {footer}
        </Card>
      )}
      {creating && data && <OrderDialog nextNo={data.nextNo} onClose={() => setCreating(false)} />}
    </>
  );
}
