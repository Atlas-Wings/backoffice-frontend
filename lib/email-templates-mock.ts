// In-memory backend for Configuration › Email templates (lib/email-templates.ts, EMAIL_TEMPLATES_MOCK).
// Shapes from design/batch-22/email-templates-contract.md; resets on a full reload. A {{name}} that
// the template does not have gives 400 unknown_variable with the allowed names, like the server.

import { ApiError } from "./api";
import type { Audience, TemplateContent, TemplateDetail, TemplateRow, TemplateVar } from "./email-templates";

const ME = { id: "u-owner", name: "Hicham Owner" };
const wait = (ms = 300) => new Promise((r) => setTimeout(r, ms));

// ---------- the variables ----------

const V = (name: string, label: string, example: string, block = false): TemplateVar => ({ name, label, example, ...(block ? { block } : {}) });
const BRAND = [V("brand.name", "Brand name", "Atlas Wings"), V("brand.email", "Brand email", "hello@atlaswings.ma"), V("brand.phone", "Brand phone", "+212 6 00 00 00 00")];
const CUSTOMER = [V("customer.name", "Customer name", "Sara Bennani"), V("customer.email", "Customer email", "sara@example.com")];
const BOOKING = [
  V("booking.reference", "Booking reference", "AW-24817"),
  V("booking.date", "Date", "Sat 12 Jul 2027"),
  V("booking.time", "Time", "06:00"),
  V("product.name", "Product", "Sunrise balloon flight"),
  V("option.name", "Option", "Shared basket"),
  V("booking.total", "Total", "€44.20"),
  V("booking.link", "Booking page link", "https://book.atlaswings.ma/b/AW-24817"),
];
const LINES = V(
  "receipt.lines",
  "Receipt lines (block)",
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#334155"><tr><td style="padding:4px 0">2 × Adult</td><td align="right">€34</td></tr><tr><td style="padding:4px 0">1 × Child</td><td align="right">€10.20</td></tr><tr><td style="padding:8px 0 0;border-top:1px dashed #cbd5e1;font-weight:600;color:#0f172a">Total</td><td align="right" style="padding:8px 0 0;border-top:1px dashed #cbd5e1;font-weight:600;color:#0f172a">€44.20</td></tr></table>`,
  true
);
const PAY = [V("payment.link", "Payment link", "https://book.atlaswings.ma/pay/7f3a"), V("payment.amount", "Amount to pay", "€13.26"), V("payment.deadline", "Pay before", "Fri 11 Jul, 18:00")];
const USER = [V("user.name", "User name", "Yassine Alaoui"), V("user.email", "User email", "yassine@atlaswings.ma")];

// ---------- the default HTML ----------

/** The built-in layout: a centred white card on light grey, the brand on top, a footer. */
function layout(title: string, body: string, button?: { label: string; href: string }) {
  const cta = button
    ? `
      <tr><td style="padding:8px 32px 28px">
        <a href="${button.href}" style="display:inline-block;background:#008768;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px">${button.label}</a>
      </td></tr>`
    : "";
  return `<!doctype html>
<html>
<body style="margin:0;background:#f2f3f5;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
        <tr><td style="padding:22px 32px;border-bottom:1px solid #e2e8f0;font-weight:700;font-size:16px">{{brand.name}}</td></tr>
        <tr><td style="padding:28px 32px 8px">
          <h1 style="margin:0 0 12px;font-size:20px">${title}</h1>
          ${body}
        </td></tr>${cta}
        <tr><td style="padding:18px 32px;background:#f8fafc;font-size:12px;color:#64748b">Questions? Write to {{brand.email}} or call {{brand.phone}}.</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
const P = (t: string) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#334155">${t}</p>`;
const SUMMARY = `${P("<b>{{product.name}}</b> · {{option.name}}<br>{{booking.date}} at {{booking.time}} · Ref {{booking.reference}}")}
          {{receipt.lines}}`;

type Seed = { key: string; name: string; audience: Audience; trigger: string; vars: TemplateVar[]; subject: string; html: string; customised?: TemplateContent; updatedAt?: string };

const SEEDS: Seed[] = [
  {
    key: "booking_received",
    name: "Booking received",
    audience: "customer",
    trigger: "When a customer books on a form",
    vars: [...CUSTOMER, ...BOOKING, LINES, ...BRAND],
    subject: "Your booking {{booking.reference}} is received",
    html: layout("Thank you, {{customer.name}}!", `${P("We have your booking. Here is your receipt.")}\n          ${SUMMARY}`, { label: "See my booking", href: "{{booking.link}}" }),
  },
  {
    key: "booking_confirmed",
    name: "Booking confirmed",
    audience: "customer",
    trigger: "When the booking is confirmed",
    vars: [...CUSTOMER, ...BOOKING, LINES, ...BRAND],
    subject: "{{product.name}} is confirmed for {{booking.date}}",
    html: layout("You're all set, {{customer.name}}", `${P("Your booking is confirmed. See you soon!")}\n          ${SUMMARY}`, { label: "See my booking", href: "{{booking.link}}" }),
    customised: {
      subject: "✈️ {{product.name}} is confirmed: {{booking.date}}",
      html: layout("See you in the sky, {{customer.name}}!", `${P("Your booking is confirmed. Please come 20 minutes early.")}\n          ${SUMMARY}`, { label: "See my booking", href: "{{booking.link}}" }),
    },
    updatedAt: "2026-12-20T16:42:00Z",
  },
  {
    key: "payment_link",
    name: "Payment link",
    audience: "customer",
    trigger: "When staff send a payment link",
    vars: [...CUSTOMER, ...BOOKING, ...PAY, ...BRAND],
    subject: "Pay {{payment.amount}} for {{booking.reference}}",
    html: layout("Your payment link", P("Hello {{customer.name}}, please pay {{payment.amount}} before {{payment.deadline}} to keep your booking."), { label: "Pay {{payment.amount}}", href: "{{payment.link}}" }),
  },
  {
    key: "payment_received",
    name: "Payment received",
    audience: "customer",
    trigger: "When a payment succeeds",
    vars: [...CUSTOMER, ...BOOKING, LINES, ...BRAND],
    subject: "Payment received for {{booking.reference}}",
    html: layout("Thank you for your payment", `${P("We received your payment, {{customer.name}}.")}\n          ${SUMMARY}`),
  },
  {
    key: "booking_cancelled",
    name: "Booking cancelled",
    audience: "customer",
    trigger: "When a booking is cancelled",
    vars: [...CUSTOMER, ...BOOKING, ...BRAND],
    subject: "Your booking {{booking.reference}} is cancelled",
    html: layout("Your booking is cancelled", P("Hello {{customer.name}}, your booking for {{product.name}} on {{booking.date}} is cancelled.")),
  },
  {
    key: "refund_issued",
    name: "Refund issued",
    audience: "customer",
    trigger: "When a refund is made",
    vars: [...CUSTOMER, ...BOOKING, V("refund.amount", "Refund amount", "€44.20"), ...BRAND],
    subject: "We refunded {{refund.amount}}",
    html: layout("Your refund is on its way", P("Hello {{customer.name}}, we refunded {{refund.amount}} for {{booking.reference}}. It can take 5 to 10 days to show on your card.")),
  },
  {
    key: "hold_expired",
    name: "Hold expired",
    audience: "customer",
    trigger: "When the time to pay runs out",
    vars: [...CUSTOMER, ...BOOKING, ...BRAND],
    subject: "Your spots for {{product.name}} were freed",
    html: layout("Your time ran out", P("Hello {{customer.name}}, we could not keep your spots for {{booking.date}}. You can book again any time."), { label: "Book again", href: "{{booking.link}}" }),
  },
  {
    key: "pickup_later",
    name: "Pickup details later",
    audience: "customer",
    trigger: "When the pickup place is sent later",
    vars: [...CUSTOMER, ...BOOKING, V("pickup.place", "Pickup place", "Riad Dar Anika, Marrakech"), V("pickup.time", "Pickup time", "05:15"), ...BRAND],
    subject: "Your pickup for {{booking.date}}",
    html: layout("Your pickup", P("Hello {{customer.name}}, we pick you up at {{pickup.time}} at {{pickup.place}}.")),
  },
  {
    key: "new_booking_staff",
    name: "New booking",
    audience: "staff",
    trigger: "When a customer books (to the team)",
    vars: [...CUSTOMER, ...BOOKING, LINES, ...BRAND],
    subject: "New booking {{booking.reference}}: {{product.name}}",
    html: layout("New booking", `${P("{{customer.name}} ({{customer.email}}) booked.")}\n          ${SUMMARY}`, { label: "Open the booking", href: "{{booking.link}}" }),
    customised: { subject: "🆕 {{booking.reference}} · {{product.name}} · {{booking.date}}", html: layout("New booking", `${P("{{customer.name}} booked.")}\n          ${SUMMARY}`) },
    updatedAt: "2026-12-18T09:05:00Z",
  },
  {
    key: "user_invite",
    name: "Invitation",
    audience: "user",
    trigger: "When someone is invited to the back office",
    vars: [...USER, V("invite.link", "Invitation link", "https://admin.atlaswings.ma/invite/9c1e"), V("invite.by", "Invited by", "Hicham Owner"), ...BRAND],
    subject: "{{invite.by}} invited you to {{brand.name}}",
    html: layout("You're invited", P("Hello {{user.name}}, {{invite.by}} invited you to the {{brand.name}} back office."), { label: "Accept the invitation", href: "{{invite.link}}" }),
  },
  {
    key: "password_reset",
    name: "Password reset",
    audience: "user",
    trigger: "When a user asks for a new password",
    vars: [...USER, V("reset.link", "Reset link", "https://admin.atlaswings.ma/reset/41bd"), ...BRAND],
    subject: "Reset your password",
    html: layout("Reset your password", P("Hello {{user.name}}, use the button to choose a new password. The link works for 1 hour."), { label: "Choose a new password", href: "{{reset.link}}" }),
  },
  {
    key: "two_factor_code",
    name: "Sign-in code",
    audience: "user",
    trigger: "When a sign-in needs a code",
    vars: [...USER, V("code", "Code", "482 913"), ...BRAND],
    subject: "Your sign-in code: {{code}}",
    html: layout("Your sign-in code", `${P("Hello {{user.name}}, here is your code. It works for 10 minutes.")}\n          <p style="margin:8px 0 16px;font-size:28px;font-weight:700;letter-spacing:4px">{{code}}</p>`),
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
const row = (t: Stored): TemplateRow => ({
  key: t.seed.key,
  name: t.seed.name,
  audience: t.seed.audience,
  trigger: t.seed.trigger,
  customised: t.override !== null,
  updatedAt: t.updatedAt,
  updatedBy: t.updatedBy,
});
const detail = (t: Stored): TemplateDetail => ({ ...row(t), default: { subject: t.seed.subject, html: t.seed.html }, override: t.override, variables: t.seed.vars });

function check(t: Stored, body: TemplateContent) {
  const allowed = new Set(t.seed.vars.map((v) => v.name));
  const used = [...`${body.subject}\n${body.html}`.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]);
  const bad = [...new Set(used.filter((n) => !allowed.has(n)))];
  const reasons: string[] = [];
  if (!body.subject.trim()) reasons.push("subject: required");
  if (!body.html.trim()) reasons.push("html: required");
  for (const n of bad) reasons.push(`html: unknown variable {{${n}}}`);
  if (reasons.length) throw new ApiError(400, bad.length ? "unknown_variable" : "invalid_email_template", "Check the template.", { error: bad.length ? "unknown_variable" : "invalid_email_template", reasons, allowed: [...allowed] });
}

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
  t.override = { subject: body.subject.trim(), html: body.html };
  t.updatedAt = new Date().toISOString();
  t.updatedBy = ME;
  return detail(t);
}
export async function reset(key: string): Promise<TemplateDetail> {
  await wait(400);
  const t = find(key);
  t.override = null;
  t.updatedAt = new Date().toISOString();
  t.updatedBy = ME;
  return detail(t);
}
export async function test(key: string, body: TemplateContent): Promise<{ to: string }> {
  await wait(700);
  check(find(key), body);
  return { to: "owner@atlaswings.ma" };
}
