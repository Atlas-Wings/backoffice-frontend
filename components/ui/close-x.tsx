"use client"

import type { ComponentType } from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import * as Isx from "iconsax-react"
import { cn } from "cn"

import { Tip } from "@/components/app/tip"
import { Button } from "@/components/ui/button"

const CloseIcon = Isx.CloseCircle as unknown as ComponentType<{ variant: "Bulk"; color: string; className?: string; "aria-hidden"?: boolean }>

/**
 * The one Close (X) of every dialog and sheet (design/dialogs.md): same icon,
 * same place (top right). DialogContent and SheetContent show it by default;
 * confirms (ConfirmDialog / AlertDialog) never have one. Use it by hand only
 * inside a custom popup that turned the default off.
 */
function CloseX({ disabled, className }: { disabled?: boolean; className?: string }) {
  return (
    <Tip label="Close">
      <DialogPrimitive.Close
        data-slot="close-x"
        disabled={disabled}
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Close"
            className={cn("absolute top-3 right-3 z-10 text-muted-foreground max-md:min-h-0", className)}
          />
        }
      >
        <CloseIcon variant="Bulk" color="currentColor" aria-hidden className="size-[calc(var(--aw-px)*18)]" />
      </DialogPrimitive.Close>
    </Tip>
  )
}

export { CloseX }
