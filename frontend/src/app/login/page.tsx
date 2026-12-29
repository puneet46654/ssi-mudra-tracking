"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { Brand } from "@/components/brand";
import { LineArt } from "@/components/line-art";
import { Button, Field, FormError, Input, useSubmit } from "@/components/ui/kit";
import { forget, send } from "@/lib/api";
import { homeOf } from "@/lib/session";
import type { Profile } from "@/lib/types";

// Written out in full so that the build leaves the local tools out of the production files.
const LocalData = process.env.NEXT_PUBLIC_DATA_MODE === "browser" ? dynamic(() => import("@/components/local-data")) : null;

const never = () => () => {};

export default function Login() {
  const router = useRouter();
  // The fields keep their own text, so what was typed or filled in before the page script ran still counts.
  const nameBox = useRef<HTMLInputElement>(null);
  const passwordBox = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  // Until the page script runs, the browser would send the form by itself, so the button waits for it.
  // method="post" keeps the password out of the address in every case.
  const ready = useSyncExternalStore(never, () => true, () => false);
  const { onSubmit, busy, error } = useSubmit(async () => {
    const { user } = await send<{ user: Profile }>("POST", "/api/login", { username: nameBox.current!.value, password: passwordBox.current!.value });
    forget();
    router.replace(homeOf(user.role));
  });

  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(60%_70%_at_0%_10%,#b6bfde,transparent),radial-gradient(60%_70%_at_100%_5%,#b3d3de,transparent),radial-gradient(60%_70%_at_100%_100%,#bfe5df,transparent),radial-gradient(60%_60%_at_0%_100%,#d0d5e9,transparent)] bg-tint p-4 sm:p-8">
      <title>Log in | SSI Mudra Tracking</title>
      <div className="w-full max-w-[1040px]">
        <div className="grid overflow-hidden rounded-[36px] border border-white bg-[linear-gradient(160deg,#e4e8f9,#dcebf1_60%,#dcf0ea)] shadow-dialog md:min-h-[600px] md:grid-cols-2">
          <section className="flex flex-col justify-between gap-8 overflow-hidden p-8 sm:p-12">
            <Brand square name="SS Innovations" />
            <LineArt className="max-md:hidden" />
            <div>
              <h1 className="text-[clamp(32px,4.200vw,44px)] leading-[1.140] font-semibold tracking-[-0.03em]">SSI Mudra Tracking</h1>
              <p className="mt-3 max-w-sm text-lg text-ink2">Follow every Mudra instrument by its code, from RFID burn to store.</p>
            </div>
          </section>
          <section className="flex flex-col justify-center rounded-[36px] bg-white p-8 sm:p-14">
            <h2 className="text-3xl font-semibold tracking-[-0.03em]">Log in</h2>
            <p className="mt-1 text-grey">Use the login ID given by your administrator.</p>
            <form method="post" onSubmit={onSubmit} className="mt-6 grid gap-5">
              <Field label="Login ID"><Input ref={nameBox} className="h-12.5" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus required /></Field>
              <Field label="Password">
                <span className="relative block">
                  <Input ref={passwordBox} name="password" type={visible ? "text" : "password"} autoComplete="current-password" required className="h-12.5 pr-12" />
                  <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"} className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-ink2 hover:bg-tint">
                    {visible ? <Eye className="size-4.5" /> : <EyeOff className="size-4.5" />}
                  </button>
                </span>
              </Field>
              <div>
                <Button type="submit" look="primary" size="lg" icon={ArrowRight} busy={busy} disabled={!ready} className="w-full">Log in</Button>
                <FormError>{error}</FormError>
              </div>
            </form>
            <p className="mt-5 text-sm text-grey">Forgot your password? Ask your administrator to reset it.</p>
          </section>
        </div>
        {LocalData && <LocalData onPick={(name, secret) => { nameBox.current!.value = name; passwordBox.current!.value = secret; }} />}
      </div>
    </main>
  );
}
