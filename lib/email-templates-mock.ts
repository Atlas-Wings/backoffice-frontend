// In-memory backend for Configuration › Email templates (lib/email-templates.ts, EMAIL_TEMPLATES_MOCK).
// Follows design/batch-22/email-templates-contract.md "FINAL" + backend 24dfd1c (blocks brand/intro/card/staff/help,
// 400 body {code, message, reasons, allowed}, saved HTML comes back cleaned): the 8 templates, {{var}} (escaped, missing →
// empty), {{#if var}}…{{/if}} (no else, no nesting), {{block.name}}; an unknown variable / block or an
// unclosed if → 400 invalid_template {reasons, allowed}. Resets on a full reload.

import { ApiError } from "./api";
import type { Audience, BookingChoice, Rendered, TemplateBlock, TemplateContent, TemplateDetail, TemplateRow, TemplateVar } from "./email-templates";

const ME = { id: "u-owner", name: "Hicham Owner" };
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

// ---------- variables, blocks and their sample data ----------

const V = (name: string, description: string, sample: string): TemplateVar => ({ name, description, sample });
const B = (name: string, description: string): TemplateBlock => ({ name, description });
const BRAND = [V("brand.name", "The brand's name", "Atlas Wings"), V("brand.email", "The brand's email", "hello@atlaswings.ma")];
const CUSTOMER = [V("customer.firstName", "The customer's first name", "Sara"), V("customer.name", "The customer's full name", "Sara Bennani"), V("customer.email", "The customer's email", "sara@example.com")];
const BOOKING = [
  V("booking.reference", "The booking reference", "AW-24817"),
  V("booking.date", "The trip date", "Sat 12 Jul 2027"),
  V("booking.shortDate", "The trip date, short", "12 Jul"),
  V("booking.time", "The start time", "06:00"),
  V("product.name", "The product", "Sunrise balloon flight"),
  V("option.name", "The option", "Shared basket"),
  V("booking.total", "The total", "€44.20"),
  V("booking.link", "The customer's booking page", "https://book.atlaswings.ma/b/AW-24817"),
  V("booking.note", "The customer's note (empty when none)", "We are celebrating a birthday!"),
];
/** The receipt's own words (booking_confirmed / booking_new_staff): the heading and the first line. */
const RECEIPT = [V("email.heading", "The big heading", "Your booking is confirmed"), V("email.intro", "The first line", "Thank you, Sara! Here is your receipt.")];
const PAY = [V("payment.link", "The payment link", "https://book.atlaswings.ma/pay/7f3a"), V("payment.amount", "The amount to pay", "€13.26"), V("payment.deadline", "Pay before", "Fri 11 Jul, 18:00")];
const USER = [V("user.name", "The user's name", "Yassine Alaoui"), V("user.email", "The user's email", "yassine@atlaswings.ma")];

const BLOCK_HTML: Record<string, string> = {
  brand: `<div style="padding:18px 0;font-weight:700;font-size:16px;border-bottom:1px solid #e2e8f0">Atlas Wings</div>`,
  // Filled after the blocks, so it uses the template's own words.
  intro: `<h1 style="margin:20px 0 6px;font-size:20px">{{email.heading}}</h1><p style="margin:0 0 12px;font-size:14px;color:#334155">{{email.intro}}</p>`,
  card: `<div style="border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin:12px 0;font-size:14px;color:#334155"><b>Sunrise balloon flight</b> · Shared basket<br>Sat 12 Jul 2027 at 06:00 · Ref AW-24817<table role="presentation" width="100%" style="margin-top:10px;font-size:14px"><tr><td style="padding:3px 0">2 × Adult</td><td align="right">€34</td></tr><tr><td style="padding:3px 0">1 × Child</td><td align="right">€10.20</td></tr><tr><td style="padding:8px 0 0;border-top:1px dashed #cbd5e1;font-weight:600">Total</td><td align="right" style="padding:8px 0 0;border-top:1px dashed #cbd5e1;font-weight:600">€44.20</td></tr><tr><td style="color:#64748b">Paid</td><td align="right" style="color:#64748b">€13.26</td></tr></table></div>`,
  help: `<p style="margin:16px 0 0;font-size:12px;color:#64748b">Questions? Reply to this email or write to hello@atlaswings.ma.</p>`,
  staff: `<p style="margin:12px 0;font-size:13px;color:#334155">Phone +212 6 00 00 00 00 · Pickup: Riad Dar Anika · Assigned: nobody yet</p>`,
};
/** The receipt's blocks (booking_confirmed / booking_new_staff); the other emails get brand + help. */
const BLOCKS_RECEIPT = [B("brand", "The brand logo and name"), B("intro", "The heading and first line ({{email.heading}}, {{email.intro}})"), B("card", "The trip, the ticket lines and the totals"), B("help", "How to reach you")];
const BLOCKS_BASIC = [B("brand", "The brand logo and name"), B("help", "How to reach you")];

/** The built-in layout: white card on light grey, a heading, the body, an optional button. */
function layout(title: string | null, body: string, button?: { label: string; href: string }) {
  const cta = button ? `\n      <p style="margin:20px 0"><a href="${button.href}" style="display:inline-block;background:#008768;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px">${button.label}</a></p>` : "";
  return `<div style="background:#f2f3f5;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:8px 28px 24px">
      {{block.brand}}
      ${title === null ? "" : `<h1 style="margin:20px 0 10px;font-size:20px">${title}</h1>\n      `}${body}${cta}
      {{block.help}}
  </div>
</div>`;
}
const P = (t: string) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#334155">${t}</p>`;

type Seed = { key: string; name: string; audience: Audience; trigger: string; vars: TemplateVar[]; blocks: TemplateBlock[]; subject: string; html: string; customised?: TemplateContent; updatedAt?: string };

const SEEDS: Seed[] = [
  {
    key: "booking_confirmed",
    name: "Booking confirmed",
    audience: "customer",
    trigger: "When a booking is confirmed (the receipt)",
    vars: [...RECEIPT, ...CUSTOMER, ...BOOKING, ...BRAND],
    blocks: BLOCKS_RECEIPT,
    subject: "Your booking {{booking.reference}} is confirmed",
    html: layout(
      null,
      `{{block.intro}}
      {{block.card}}
      {{#if booking.note}}${P("Your note: {{booking.note}}")}{{/if}}`,
      { label: "See my booking", href: "{{booking.link}}" }
    ),
    customised: {
      subject: "✈️ {{product.name}} is confirmed: {{booking.date}}",
      html: layout(
        "See you in the sky, {{customer.firstName}}!",
        `${P("Your booking is confirmed. Please come 20 minutes early.")}
      {{block.card}}`,
        { label: "See my booking", href: "{{booking.link}}" }
      ),
    },
    updatedAt: "2026-12-20T16:42:00Z",
  },
  {
    // Owner 2026-12-31 (Backend b53f94e): every manual booking emails the client; a request not confirmed yet gets this one.
    key: "booking_received",
    name: "Booking request received",
    audience: "customer",
    trigger: "When a booking is received and not confirmed yet",
    vars: [...RECEIPT, ...CUSTOMER, ...BOOKING, ...BRAND],
    blocks: BLOCKS_RECEIPT,
    subject: "We received your booking {{booking.reference}}",
    html: layout(null, `{{block.intro}}\n      {{block.card}}`, { label: "See my booking", href: "{{booking.link}}" }),
  },
  {
    key: "booking_new_staff",
    name: "New booking",
    audience: "staff",
    trigger: "When a customer books (to the team)",
    vars: [...RECEIPT, ...CUSTOMER, ...BOOKING, ...BRAND],
    blocks: [...BLOCKS_RECEIPT, B("staff", "Phone, pickup and who is assigned")],
    subject: "New booking {{booking.reference}}: {{product.name}}",
    html: layout("New booking", `${P("{{customer.name}} ({{customer.email}}) booked.")}\n      {{block.card}}\n      {{block.staff}}`),
  },
  {
    key: "payment_link",
    name: "Payment link",
    audience: "customer",
    trigger: "When staff send a payment link",
    vars: [...CUSTOMER, ...BOOKING, ...PAY, ...BRAND],
    blocks: BLOCKS_BASIC,
    subject: "Pay {{payment.amount}} for {{booking.reference}}",
    html: layout("Your payment link", `${P("Hello {{customer.firstName}}, please pay {{payment.amount}} before {{payment.deadline}} to keep your booking.")}`, { label: "Pay {{payment.amount}}", href: "{{payment.link}}" }),
  },
  {
    key: "late_payment_customer",
    name: "Late payment",
    audience: "customer",
    trigger: "When the time to pay runs out",
    vars: [...CUSTOMER, ...BOOKING, ...PAY, ...BRAND],
    blocks: BLOCKS_BASIC,
    subject: "Your booking {{booking.reference}} is not paid yet",
    html: layout("Your time to pay ran out", `${P("Hello {{customer.firstName}}, we did not get your payment for {{product.name}}. Pay now to keep your spots.")}`, { label: "Pay {{payment.amount}}", href: "{{payment.link}}" }),
  },
  {
    key: "late_payment_staff",
    name: "Late payment (team)",
    audience: "staff",
    trigger: "When a booking is not paid in time",
    vars: [...CUSTOMER, ...BOOKING, ...BRAND],
    blocks: [...BLOCKS_BASIC, B("staff", "Phone, pickup and who is assigned")],
    subject: "Not paid: {{booking.reference}} ({{customer.name}})",
    html: layout("A booking is not paid", `${P("{{customer.name}} did not pay in time.")}\n      {{block.staff}}`),
    customised: { subject: "⚠️ Not paid: {{booking.reference}}", html: layout("Not paid in time", `${P("Call {{customer.name}} today.")}\n      {{block.staff}}`) },
    updatedAt: "2026-12-18T09:05:00Z",
  },
  {
    key: "password_reset",
    name: "Password reset",
    audience: "user",
    trigger: "When a user asks for a new password",
    vars: [...USER, V("reset.link", "The reset link", "https://admin.atlaswings.ma/reset/41bd"), ...BRAND],
    blocks: BLOCKS_BASIC,
    subject: "Reset your password",
    html: layout("Reset your password", P("Hello {{user.name}}, use the button to choose a new password. The link works for 1 hour."), { label: "Choose a new password", href: "{{reset.link}}" }),
  },
  {
    key: "user_invite",
    name: "Invitation",
    audience: "user",
    trigger: "When someone is invited to the back office",
    vars: [...USER, V("invite.link", "The invitation link", "https://admin.atlaswings.ma/invite/9c1e"), V("invite.by", "Who invited them", "Hicham Owner"), ...BRAND],
    blocks: BLOCKS_BASIC,
    subject: "{{invite.by}} invited you to {{brand.name}}",
    html: layout("You're invited", P("Hello {{user.name}}, {{invite.by}} invited you to the {{brand.name}} back office."), { label: "Accept the invitation", href: "{{invite.link}}" }),
  },
  {
    key: "login_email_changed",
    name: "Sign-in email changed",
    audience: "user",
    trigger: "When a user's sign-in email changes",
    vars: [...USER, V("user.oldEmail", "The old email", "y.alaoui@gmail.com"), ...BRAND],
    blocks: BLOCKS_BASIC,
    subject: "Your sign-in email was changed",
    html: layout("Your sign-in email changed", P("Hello {{user.name}}, you now sign in with {{user.email}} instead of {{user.oldEmail}}. Not you? Reply to this email.")),
  },
];

// ---------- the store ----------

type Stored = { seed: Seed; override: TemplateContent | null; updatedAt: string | null; updatedBy: { id: string; name: string } | null };
let store: Map<string, Stored> | null = null;
function db() {
  store ??= new Map(SEEDS.map((s) => [s.key, { seed: s, override: s.customised ?? null, updatedAt: s.updatedAt ?? null, updatedBy: s.customised ? ME : null }]));
  return store;
}
function find(key: string): Stored {
  const t = db().get(key);
  if (!t) throw new ApiError(404, "template_not_found", "This email template does not exist.");
  return t;
}
const sampleOf = (t: Stored) => Object.fromEntries(t.seed.vars.map((v) => [v.name, v.sample]));
const row = (t: Stored): TemplateRow => ({ key: t.seed.key, name: t.seed.name, audience: t.seed.audience, trigger: t.seed.trigger, customised: t.override !== null, updatedAt: t.updatedAt, updatedBy: t.updatedBy });
const detail = (t: Stored): TemplateDetail => ({
  ...row(t),
  default: { subject: t.seed.subject, html: t.seed.html },
  override: t.override,
  variables: t.seed.vars,
  blocks: t.seed.blocks,
  sample: sampleOf(t),
});

// ---------- the template language ----------

const TAG = /\{\{\s*(#if\s+[\w.]+|\/if|[\w.]+)\s*\}\}/g;
function problems(t: Stored, body: TemplateContent): string[] {
  const vars = new Set(t.seed.vars.map((v) => v.name));
  const blocks = new Set(t.seed.blocks.map((b) => b.name));
  const out: string[] = [];
  for (const field of ["subject", "html"] as const) {
    let open = false;
    for (const m of body[field].matchAll(TAG)) {
      const tag = m[1];
      if (tag.startsWith("#if")) {
        const name = tag.slice(3).trim();
        if (field === "subject") out.push(`subject: {{#if}} only works in the HTML`);
        else if (open) out.push(`html: {{#if}} inside {{#if}} is not allowed`);
        if (!vars.has(name)) out.push(`${field}: unknown variable {{${name}}}`);
        open = true;
      } else if (tag === "/if") {
        if (!open) out.push(`${field}: {{/if}} without {{#if}}`);
        open = false;
      } else if (tag.startsWith("block.")) {
        if (field === "subject") out.push(`subject: blocks only work in the HTML`);
        else if (!blocks.has(tag.slice(6))) out.push(`html: unknown block {{${tag}}}`);
      } else if (!vars.has(tag)) out.push(`${field}: unknown variable {{${tag}}}`);
    }
    if (open) out.push(`${field}: {{#if}} is not closed with {{/if}}`);
  }
  if (!body.subject.trim()) out.push("subject: required");
  if (!body.html.trim()) out.push("html: required");
  if (body.subject.length > 200) out.push("subject: max 200 characters");
  return [...new Set(out)];
}
function check(t: Stored, body: TemplateContent) {
  const reasons = problems(t, body);
  if (reasons.length)
    throw new ApiError(400, "invalid_template", "Check the template.", { code: "invalid_template", message: "The template is not valid.", reasons, allowed: [...t.seed.vars.map((v) => v.name), ...t.seed.blocks.map((b) => `block.${b.name}`)] });
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function render(text: string, data: Record<string, string>, html: boolean) {
  return text
    .replace(/\{\{\s*#if\s+([\w.]+)\s*\}\}([\s\S]*?)\{\{\s*\/if\s*\}\}/g, (_a, name: string, inner: string) => (data[name] ? inner : ""))
    .replace(/\{\{\s*block\.(\w+)\s*\}\}/g, (_a, name: string) => BLOCK_HTML[name] ?? "")
    .replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_a, name: string) => (html ? esc(data[name] ?? "") : (data[name] ?? "")));
}

// ---------- the endpoints ----------

const BOOKINGS: (BookingChoice & { data: Record<string, string> })[] = [
  { id: "b-1", label: "AW-25102 · Lina Haddad · Desert quad ride", data: { "customer.firstName": "Lina", "customer.name": "Lina Haddad", "booking.reference": "AW-25102", "product.name": "Desert quad ride", "option.name": "Solo quad", "booking.date": "Mon 4 Jan 2027", "booking.time": "15:00", "booking.total": "€120" } },
  { id: "b-2", label: "AW-25097 · Tom Becker · Sunrise balloon flight", data: { "customer.firstName": "Tom", "customer.name": "Tom Becker", "booking.reference": "AW-25097", "booking.date": "Sun 3 Jan 2027", "booking.total": "€380", "booking.note": "" } },
];

const clean = (html: string) => html.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();

export async function list(): Promise<TemplateRow[]> {
  await wait();
  return [...db().values()].map(row);
}
export async function get(key: string): Promise<TemplateDetail> {
  await wait();
  return detail(find(key));
}
export async function save(key: string, body: TemplateContent): Promise<TemplateDetail> {
  await wait(450);
  const t = find(key);
  check(t, body);
  // Like the server: the saved HTML comes back cleaned (here: no spaces at line ends, no runs of empty lines).
  t.override = { subject: body.subject.trim(), html: clean(body.html) };
  t.updatedAt = new Date().toISOString();
  t.updatedBy = ME;
  return detail(t);
}
export async function reset(key: string): Promise<void> {
  await wait(400);
  const t = find(key);
  t.override = null;
  t.updatedAt = new Date().toISOString();
  t.updatedBy = ME;
}
export async function preview(key: string, body: TemplateContent & { bookingId?: string | null }): Promise<Rendered> {
  await wait(250);
  const t = find(key);
  check(t, body);
  const data = { ...sampleOf(t), ...(BOOKINGS.find((b) => b.id === body.bookingId)?.data ?? {}) };
  const html = render(body.html, data, true);
  return { subject: render(body.subject, data, false), html, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() };
}
export async function test(key: string, body: TemplateContent & { bookingId?: string | null }): Promise<void> {
  await wait(700);
  check(find(key), body);
}
export async function bookings(): Promise<BookingChoice[]> {
  await wait(200);
  return BOOKINGS.map(({ id, label }) => ({ id, label }));
}
