import Image from "next/image";
import { cn } from "@/lib/utils";

export function Brand({ square, name = "SSI Mudra Tracking", className }: { square?: boolean; name?: string; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span className={cn("grid size-10 shrink-0 place-items-center bg-white shadow-card", square ? "rounded-xl" : "rounded-full bg-tint")}>
        <Image src="/brand/ssi-logo.png" alt="" width={24} height={28} className="h-6 w-auto" />
      </span>
      <span className="text-[16px] font-semibold tracking-[-0.01em]">{name}</span>
    </span>
  );
}
