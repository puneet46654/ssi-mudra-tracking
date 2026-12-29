"use client";

import { Check, Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addDays, dayOf } from "@backend/lib/dates";
import { MAX_QUANTITY } from "@backend/lib/orders";
import { send } from "@/lib/api";
import { dueIn, fullDay, useNow } from "@/lib/format";
import type { Order } from "@/lib/types";
import { Button, Dialog, DialogActions, Field, FormError, IconButton, Input, useSubmit } from "./ui/kit";
import { say } from "./ui/toast";

/** New order, or changing the number and due date of an existing one. */
export function OrderDialog({ order, nextNo, onClose }: { order?: Order; nextNo?: number; onClose: () => void }) {
  const router = useRouter();
  const now = useNow();
  const [today] = useState(() => dayOf(Date.now()));
  const [quantity, setQuantity] = useState(String(order?.quantity ?? 10));
  const [dueDate, setDueDate] = useState(order?.dueDate ?? addDays(today, 18));
  const least = Math.max(1, order?.added ?? 1);
  const amount = Number(quantity) || 0;
  const { onSubmit, busy, error } = useSubmit(async () => {
    if (order) {
      await send("PATCH", `/api/orders/${order.no}`, { quantity: amount, dueDate });
      say("Order saved.");
      onClose();
    } else {
      const { order: made } = await send<{ order: Order }>("POST", "/api/orders", { quantity: amount, dueDate });
      say(`Order ${made.no} created. Now add the instruments.`);
      router.push(`/orders/${made.no}`);
    }
  });
  return (
    <Dialog title={order ? "Edit Order" : "New Order"} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <div className="flex items-center justify-between rounded-2xl bg-subtle p-4">
          <div><p className="text-sm text-grey">Order number</p><p className="font-semibold">Order {order?.no ?? nextNo}</p></div>
          <p className="text-sm text-grey">{order ? `${order.added} codes added` : "Next free number"}</p>
        </div>
        <div className="mt-5">
          <label htmlFor="quantity" className="mb-1.5 block text-sm font-medium">How many instruments?</label>
          <div className="flex items-center gap-2.5">
            <IconButton icon={Minus} label="One less" disabled={amount <= least} onClick={() => setQuantity(String(amount - 1))} className="size-10.5 rounded-field border border-line disabled:opacity-40" />
            <Input id="quantity" type="text" inputMode="numeric" required value={quantity} onFocus={(event) => event.target.select()} onChange={(event) => setQuantity(event.target.value.replace(/\D/g, "").slice(0, 3))} className="w-24 text-center text-lg font-semibold tabular-nums" />
            <IconButton icon={Plus} label="One more" disabled={amount >= MAX_QUANTITY} onClick={() => setQuantity(String(amount + 1))} className="size-10.5 rounded-field border border-line disabled:opacity-40" />
          </div>
        </div>
        <Field label="Due date" note={dueDate && `${fullDay(dueDate)}, ${dueIn(dueDate, now).text}`} className="mt-5"><Input type="date" required min={order ? undefined : today} value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></Field>
        {!order && <p className="mt-4 text-sm text-grey">You add the type, the instrument and the code of each one after the order is created.</p>}
        <FormError>{error}</FormError>
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button type="submit" look="primary" icon={Check} busy={busy}>{order ? "Save Order" : "Create Order"}</Button></DialogActions>
        {order?.added === 0 && (
          <Button look="dangerOutline" className="mt-3 w-full" onClick={async () => {
            await send("DELETE", `/api/orders/${order.no}`);
            say(`Order ${order.no} deleted.`);
            router.replace("/orders");
          }}>Delete This Empty Order</Button>
        )}
      </form>
    </Dialog>
  );
}
