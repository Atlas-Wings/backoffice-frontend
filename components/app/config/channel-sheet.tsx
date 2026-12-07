"use client";

import { useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { ApiError, api, errorMessage } from "@/lib/api";
import { CHANNEL_CODE, codeFromName, CONFIG_PATHS, itemPath, type Channel } from "@/lib/config";
import { IconHierarchy } from "./kit";
import { ActiveRow, ConfigSheet, FIELD, Field, Section, SheetAlert } from "./sheet-kit";


/** New / Edit channel (SPEC §6). The code is filled from the name until you edit it. */
export function ChannelSheet({
  open,
  onOpenChange,
  channel,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channel: Channel | null;
  onSaved: (text: string) => void;
}) {
  const edit = Boolean(channel);
  const [name, setName] = useState(channel?.name ?? "");
  const [code, setCode] = useState(channel?.code ?? "");
  const [codeTouched, setCodeTouched] = useState(edit);
  const [active, setActive] = useState(channel?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const el = event.currentTarget;
    const cleanName = name.trim();
    setError(null);
    if (cleanName.length < 2) {
      setNameError(cleanName ? "Use 2 characters or more." : "Enter a name.");
      (el.elements.namedItem("name") as HTMLInputElement).focus();
      return;
    }
    if (!CHANNEL_CODE.test(code)) {
      setCodeError("Use small letters, numbers and - only, 24 at most.");
      (el.elements.namedItem("code") as HTMLInputElement).focus();
      return;
    }
    setPending(true);
    try {
      const body = { name: cleanName, code, active };
      if (channel) await api(itemPath("channels", channel.id), { method: "PUT", body });
      else await api(CONFIG_PATHS.channels, { method: "POST", body });
      onSaved(channel ? `${cleanName} is saved.` : `${cleanName} is created.`);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && (err.code === "channel_code_taken")) {
        setError("Could not save. Check the short code below.");
        setCodeError("Another channel already uses this code.");
        (el.elements.namedItem("code") as HTMLInputElement).focus();
      } else if (err instanceof ApiError && (err.code === "channel_name_taken")) {
        setError("Could not save. Check the name below.");
        setNameError("A channel with this name already exists.");
      } else setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={<IconHierarchy />}
      title={edit ? "Edit channel" : "New channel"}
      sub={channel ? channel.name : "Where visitors come from, like Instagram."}
      pending={pending}
      submitLabel={edit ? "Save changes" : "Create channel"}
      pendingLabel={edit ? "Saving…" : "Creating…"}
      onSubmit={onSubmit}
    >
      {error && <SheetAlert>{error}</SheetAlert>}
      <Section title="Details">
        {/* Name 2/3 and Short code 1/3 on one row (owner); they stack on phone. */}
        <div className="grid gap-x-3 gap-y-5 sm:grid-cols-3">
          <div className="min-w-0 sm:col-span-2">
            <Field id="ch-name" label="Name" help="Shown in lists, filters and reports." error={nameError}>
              <Input
                id="ch-name"
                name="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!codeTouched) setCode(codeFromName(e.target.value));
                  if (nameError) setNameError(null);
                }}
                placeholder="e.g. TikTok"
                maxLength={40}
                autoFocus={!edit}
                autoComplete="off"
                readOnly={pending}
                aria-invalid={Boolean(nameError) || undefined}
                aria-describedby={nameError ? "ch-name-error" : "ch-name-help"}
                className={FIELD}
              />
            </Field>
          </div>
          <div className="min-w-0">
            <Field
              id="ch-code"
              label="Short code"
              help={
                edit
                  ? "Used in tracking links. Changing it stops old links from counting for this channel."
                  : "Used in tracking links. Small letters, numbers and -, 24 at most."
              }
              error={codeError}
            >
              <Input
                id="ch-code"
                name="code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24));
                  setCodeTouched(true);
                  if (codeError) setCodeError(null);
                }}
                placeholder="e.g. tiktok"
                maxLength={24}
                autoCapitalize="none"
                autoComplete="off"
                spellCheck={false}
                readOnly={pending}
                aria-invalid={Boolean(codeError) || undefined}
                aria-describedby={codeError ? "ch-code-error" : "ch-code-help"}
                className={`${FIELD} font-mono`}
              />
            </Field>
          </div>
        </div>
      </Section>
      <Section title="Status">
        <ActiveRow checked={active} onChange={setActive} disabled={pending} help="Inactive: no new links. Old requests keep this channel." />
      </Section>
    </ConfigSheet>
  );
}
