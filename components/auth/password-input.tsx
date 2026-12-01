"use client";

import { useState } from "react";
import { IconEye, IconEyeOff } from "@/components/app/icons";
import { Tip } from "@/components/app/tip";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<React.ComponentProps<typeof Input>, "type">;

/** Password field with a 44px "show / hide" button inside (on phones). */
export function PasswordInput({ className, ...props }: PasswordInputProps) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className={cn("pr-11 md:pr-9", className)} />
      <Tip label={show ? "Hide password" : "Show password"}>
        <button
          type="button"
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
          onClick={() => setShow((s) => !s)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 md:w-9 [&_svg]:size-4"
        >
          {show ? <IconEyeOff /> : <IconEye />}
        </button>
      </Tip>
    </div>
  );
}
