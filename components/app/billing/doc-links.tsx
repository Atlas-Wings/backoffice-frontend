"use client";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { TableTip } from "@/components/app/data-table/table-tip";
import { useMyRole } from "@/components/app/permissions";
import { ApiError } from "@/lib/api";
import { BILLING_ERRORS, billingApi, issuedText, openPdf, type BillingDoc } from "@/lib/billing";
import { cn } from "@/lib/utils";
import { IconDownloadDoc, IconView } from "./icons";

/** Who may create an invoice: the owner (contract: "owner to create invoices"). */
export function useCanInvoice() {
  return useMyRole() === "OWNER";
}

const BTN =
  "inline-grid size-7 shrink-0 place-items-center rounded-(--radius-control) text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 max-md:size-9";

/** A document: its number (and the day it was issued), View (new tab) and Download. */
export function DocLinks({ doc, kind, date = true, className }: { doc: BillingDoc; kind: "Receipt" | "Invoice"; date?: boolean; className?: string }) {
  return (
    <span className={cn("flex min-w-0 items-center gap-1.5", className)}>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-mono text-[length:calc(calc(var(--aw-px)*12)*var(--aw-text-scale))] font-semibold tracking-[0.02em]">{doc.number}</span>
        {date && <small className="truncate text-[length:calc(calc(var(--aw-px)*11.5)*var(--aw-text-scale))] text-muted-foreground">{issuedText(doc.issuedAt)}</small>}
      </span>
      <span className="ml-auto flex shrink-0 items-center" onClick={(e) => e.stopPropagation()}>
        <TableTip label={`View the ${kind.toLowerCase()}`}>
          <button type="button" aria-label={`View ${kind.toLowerCase()} ${doc.number}`} className={BTN} onClick={() => openPdf(doc)}>
            <IconView />
          </button>
        </TableTip>
        <TableTip label={`Download ${doc.number}.pdf`}>
          <button type="button" aria-label={`Download ${kind.toLowerCase()} ${doc.number}`} className={BTN} onClick={() => openPdf(doc, true)}>
            <IconDownloadDoc />
          </button>
        </TableTip>
      </span>
    </span>
  );
}

/**
 * "Create invoice?" It takes the next number (F-YYYY-NNNN) and can't be changed or deleted, so it asks first.
 * 409 invoice_exists (made in the meantime): `onDone(null)` = reload to show it.
 */
export function CreateInvoiceDialog({
  booking,
  onClose,
  onDone,
}: {
  booking: { id: string; reference: string } | null;
  onClose: () => void;
  onDone: (doc: BillingDoc | null, message: string) => void;
}) {
  return (
    <ConfirmDialog
      open={Boolean(booking)}
      onOpenChange={(o) => !o && onClose()}
      title={`Create an invoice for ${booking?.reference ?? "this booking"}?`}
      description="It gets the next invoice number and keeps the booking as it is now. An invoice can't be changed or deleted later."
      confirmLabel="Create invoice"
      pendingLabel="Creating…"
      onConfirm={async () => {
        if (!booking) return;
        try {
          const doc = await billingApi.createInvoice(booking.id);
          onDone(doc, `Invoice ${doc.number} created.`);
        } catch (e) {
          if (e instanceof ApiError && e.code === "invoice_exists") {
            onDone(null, BILLING_ERRORS.invoiceExists(e.data?.number));
            return;
          }
          throw e;
        }
      }}
    />
  );
}
