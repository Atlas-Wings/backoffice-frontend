import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/app/page-ui";

export const metadata: Metadata = { title: "Help" };

type Section = { title: string; points: string[] };

/** Short how-to per role. A placeholder until real guides are written. */
const OFFICE: Section[] = [
  {
    title: "Your team",
    points: [
      "Users › All users lists everyone you may manage. Open a person to disable, enable or change them.",
      "Invite someone with the Invite button. They get an email with a link to choose a password.",
      "Users › Invitations shows invites not accepted yet. Open one to resend or cancel it.",
    ],
  },
  {
    title: "Action log",
    points: ["Every important action is saved: who did what, and when. Use Filters to find one."],
  },
  {
    title: "Your account",
    points: [
      "Settings › Security: change your password, turn on two-factor, get new backup codes.",
      "Settings › General: the theme (light, dark, or follow your device).",
    ],
  },
];

const FLEET: Section[] = [
  { title: "My trips", points: ["Your trips show here when the office gives you one."] },
  {
    title: "Your account",
    points: [
      "Settings › Security: change your password and manage two-factor.",
      "Lost your phone? Ask the office to reset your two-factor.",
    ],
  },
];

export default async function HelpPage() {
  const user = await requireUser("/help");
  const sections = user.role === "FLEET" ? FLEET : OFFICE;
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Help" description="How to use the back office." />
      {sections.map((section) => (
        <section key={section.title} className="space-y-2 rounded-xl border p-4">
          <h2 className="font-semibold">{section.title}</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
            {section.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      ))}
      <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm">
        <span className="font-medium">Need help?</span> Contact the Owner.
      </p>
    </div>
  );
}
