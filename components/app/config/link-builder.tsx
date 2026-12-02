"use client";

import { useEffect, useState } from "react";
import { IconChevronDown } from "@/components/app/icons";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SheetClose } from "@/components/ui/sheet";
import { api, errorMessage } from "@/lib/api";
import { CAMPAIGN, CHANNEL_MEMORY_DAYS, PAGE_PATH, siteOf, trackingLinkPath, type Brand, type Channel, type TrackingLink } from "@/lib/config";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";
import { IconCopyB, IconLink, IconOn } from "./kit";
import { ConfigSheet, FIELD, Field, Note, Prefixed, PREFIXED_INPUT, Section } from "./sheet-kit";

// The link's coloured parts: channel = accent, brand = amber, campaign = teal.
const PART = {
  channel: "rounded-[3px] bg-primary-soft px-0.5 text-foreground",
  brand: "rounded-[3px] bg-amber-500/15 px-0.5 text-amber-800 dark:text-amber-300",
  campaign: "rounded-[3px] bg-teal-500/15 px-0.5 text-teal-800 dark:text-teal-300",
};
const DOT = { channel: "bg-primary/40", brand: "bg-amber-500/45", campaign: "bg-teal-500/45" };
const PARAM_PART: Record<string, keyof typeof PART> = { utm_source: "channel", utm_medium: "channel", utm_campaign: "campaign", aw_brand: "brand" };

/** The server's link, with each known parameter value coloured. */
function ColouredUrl({ url }: { url: string }) {
  const [base, query = ""] = url.split("?");
  return (
    <>
      <span>{base}</span>
      {query.split("&").map((pair, i) => {
        const [k, v = ""] = pair.split("=");
        const part = PARAM_PART[k];
        return (
          <span key={k + i}>
            <span className="text-muted-foreground">
              {i === 0 ? "?" : "&"}
              {k}=
            </span>
            <span className={part ? PART[part] : undefined}>{v}</span>
          </span>
        );
      })}
    </>
  );
}

/** Copy, then "Copied" with a tick for 2 seconds. */
function useCopied() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return [copied, setCopied] as const;
}

/**
 * Make a tracking link (SPEC §6, CFG-14): brand (active only), channel chips
 * (active, not Direct / SEO), page + campaign, the live link and Copy link.
 * The server builds the link (GET /config/tracking-link); nothing is saved.
 */
export function LinkBuilder({
  open,
  onOpenChange,
  brands,
  channels,
  channelId,
  say,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brands: Brand[];
  channels: Channel[];
  /** "Make a tracking link" from a row: this channel is chosen. */
  channelId: string | null;
  say: (text: string) => void;
}) {
  const usableBrands = brands.filter((b) => b.active);
  const usableChannels = channels.filter((c) => c.active && !c.builtIn);
  const [brandId, setBrandId] = useState(usableBrands[0]?.id ?? "");
  const [chId, setChId] = useState(channelId && usableChannels.some((c) => c.id === channelId) ? channelId : "");
  const [page, setPage] = useState("");
  const [campaign, setCampaign] = useState("");
  const [result, setResult] = useState<{ key: string; link: TrackingLink | null; error: string | null } | null>(null);
  const [copied, setCopied] = useCopied();
  const brand = usableBrands.find((b) => b.id === brandId) ?? null;
  const channel = usableChannels.find((c) => c.id === chId) ?? null;
  const pageBad = !PAGE_PATH.test(page.replace(/^\/+/, ""));
  const campaignBad = !CAMPAIGN.test(campaign);
  const ready = Boolean(brand && channel && !pageBad && !campaignBad);
  const key = ready ? trackingLinkPath(brandId, chId, page.replace(/^\/+/, ""), campaign.replace(/^-+|-+$/g, "")) : "";

  // Ask the server 250 ms after the last change.
  useEffect(() => {
    if (!open || !key) return;
    let live = true;
    const t = setTimeout(() => {
      api<TrackingLink>(key).then(
        (link) => live && setResult({ key, link, error: null }),
        (err) => live && setResult({ key, link: null, error: errorMessage(err) })
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, key]);
  const current = result && result.key === key ? result : null;
  const link = current?.link ?? null;

  const copy = () => {
    if (!link) return;
    void navigator.clipboard.writeText(link.url).then(
      () => {
        setCopied(true);
        say("Link copied.");
      },
      () => say("Could not copy. Select the link and copy it.")
    );
  };
  const copyButton = (big: boolean) => (
    <Button type="button" onClick={copy} disabled={!link} size={big ? "lg" : "default"} className={cn(big && "h-11 w-full")}>
      {copied ? <IconOn /> : <IconCopyB />}
      {copied ? "Copied" : "Copy link"}
    </Button>
  );

  const waitText = pageBad
    ? "Fix the page to see the link."
    : campaignBad
      ? "Fix the campaign name to see the link."
      : !brand || !channel
        ? "Choose a brand and a channel to see the link."
        : (current?.error ?? "Making the link…");

  return (
    <ConfigSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={<IconLink />}
      title="Make a tracking link"
      sub="For an ad, a post or an email."
      footer={(phone) => (
        <>
          <SheetClose render={<Button type="button" variant="outline" size={phone ? "lg" : "default"} className={cn(phone && "h-11 w-full")} />}>Close</SheetClose>
          {!phone && copyButton(false)}
        </>
      )}
    >
      <Section title="Brand">
        {usableBrands.length === 0 ? (
          <Note>No active brand yet. Add one on the Brands page first.</Note>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Brand"
              className="flex h-[38px] w-full min-w-0 items-center gap-2 rounded-(--radius-control) border bg-background px-2.5 text-left text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:border-ring max-md:h-11"
            >
              {brand && <BrandLogo brand={brand} size={20} />}
              <span className="min-w-0 flex-1 truncate">
                <b className="font-semibold">{brand?.name ?? "Choose a brand"}</b>
                {brand && <span className="text-muted-foreground"> · {siteOf(brand)}</span>}
              </span>
              <IconChevronDown className="size-3.5 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-(--anchor-width) min-w-[260px]">
              <DropdownMenuRadioGroup value={brandId} onValueChange={(v) => setBrandId(String(v))}>
                {usableBrands.map((b) => (
                  <DropdownMenuRadioItem key={b.id} value={b.id} className="gap-2">
                    <BrandLogo brand={b} size={20} />
                    <span className="min-w-0 truncate">
                      <b className="font-medium">{b.name}</b>
                      <span className="text-muted-foreground"> · {siteOf(b)}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </Section>

      <Section title="Channel">
        {usableChannels.length === 0 ? (
          <Note>No active channel with links yet. Add one first, like Instagram.</Note>
        ) : (
          <div role="radiogroup" aria-label="Channel" className="flex flex-wrap gap-1.5">
            {usableChannels.map((c) => {
              const on = c.id === chId;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setChId(c.id)}
                  className={cn(
                    "h-[30px] max-w-full truncate rounded-(--radius-control) border px-2.5 text-[length:calc(12.5px*var(--aw-text-scale))] outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-11",
                    on && "border-foreground font-semibold ring-1 ring-foreground hover:bg-transparent"
                  )}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        )}
      </Section>

      <Section title="Page and campaign">
        <Field id="lb-page" label="Page on the website" help="Leave empty for the home page." error={pageBad ? "Use letters, numbers and - . _ / only." : null}>
          <Prefixed prefix={`${brand ? siteOf(brand) : "website"}/`} invalid={pageBad}>
            <input
              id="lb-page"
              value={page}
              onChange={(e) => setPage(e.target.value.replace(/\s/g, ""))}
              placeholder="e.g. airport-transfer"
              maxLength={200}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={pageBad || undefined}
              aria-describedby={pageBad ? "lb-page-error" : "lb-page-help"}
              className={PREFIXED_INPUT}
            />
          </Prefixed>
        </Field>
        <Field
          id="lb-camp"
          label={
            <>
              Campaign name <span className="font-normal text-muted-foreground">(optional)</span>
            </>
          }
          help="To tell your links apart, e.g. summer-2027. Small letters, numbers and -."
          error={campaignBad ? "Use small letters, numbers and - only." : null}
        >
          <Input
            id="lb-camp"
            value={campaign}
            onChange={(e) => setCampaign(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
            placeholder="e.g. summer-2027"
            maxLength={60}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={campaignBad || undefined}
            aria-describedby={campaignBad ? "lb-camp-error" : "lb-camp-help"}
            className={`${FIELD} font-mono`}
          />
        </Field>
      </Section>

      <section aria-label="Your link" className="space-y-2.5 rounded-[calc(var(--radius)*1.1)] border bg-muted/50 p-4">
        <p className="flex items-center gap-2 text-[length:calc(13px*var(--aw-text-scale))] font-semibold">
          <IconLink className="size-4 text-muted-foreground" />
          Your link
          {link && (
            <span className="ml-auto flex items-center gap-1 text-[length:calc(11.5px*var(--aw-text-scale))] font-medium">
              <IconOn className="size-3 text-emerald-600 dark:text-emerald-400" />
              Ready
            </span>
          )}
        </p>
        <div aria-live="polite" className="min-h-[3.4em] rounded-(--radius-control) border bg-background px-3 py-2.5 font-mono text-[length:calc(12px*var(--aw-text-scale))] leading-relaxed break-all">
          {link ? (
            <span className="select-all">
              <ColouredUrl url={link.url} />
            </span>
          ) : (
            <span className={cn("font-sans", current?.error ? "text-destructive" : "text-muted-foreground")}>{waitText}</span>
          )}
        </div>
        {link && brand && channel && (
          <p className="flex flex-wrap gap-x-3.5 gap-y-1 text-[length:calc(11.5px*var(--aw-text-scale))] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <i className={cn("size-2 rounded-[2px]", DOT.channel)} />
              Channel: {channel.name}
            </span>
            <span className="flex items-center gap-1.5">
              <i className={cn("size-2 rounded-[2px]", DOT.brand)} />
              Brand: {brand.name}
            </span>
            {link.campaign && (
              <span className="flex items-center gap-1.5">
                <i className={cn("size-2 rounded-[2px]", DOT.campaign)} />
                Campaign
              </span>
            )}
          </p>
        )}
        {copyButton(true)}
        <Note>We remember the channel for {CHANNEL_MEMORY_DAYS} days, even if the visitor looks at other pages before booking.</Note>
      </section>
    </ConfigSheet>
  );
}
