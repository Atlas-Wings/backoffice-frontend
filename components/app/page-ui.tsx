import type { ReactNode } from "react";
import { IconAccessDenied, IconEmpty, IconLoadError } from "@/components/app/icons";

/** Page title, one line under it, and an optional button on the right. */
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Centered icon, title, text and an optional action (lists with nothing in them). */
export function EmptyState({
  icon = <IconEmpty />,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-6">
        {icon}
      </div>
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        {text && <p className="text-sm text-muted-foreground">{text}</p>}
      </div>
      {action}
    </div>
  );
}

/** The backend said 403: show it calmly instead of an error page. */
export function AccessDenied() {
  return (
    <EmptyState
      icon={<IconAccessDenied />}
      title="You can't open this page"
      text="Your role does not allow it. Ask the owner if you need access."
    />
  );
}

/** The backend did not answer or failed. */
export function LoadError() {
  return (
    <EmptyState
      icon={<IconLoadError />}
      title="Can't load this right now"
      text="Please reload the page in a moment."
    />
  );
}
