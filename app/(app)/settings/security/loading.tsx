import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { IconDevices, IconMail, IconRefresh, IconSecurity } from "@/components/app/icons";
import { PageHeader } from "@/components/app/page-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BONE, LockNote, Row, Section, TEXT_BONE } from "../general/parts";
import { COPY, PAGE_DESCRIPTION, PAGE_TITLE, ROW_BUTTON, TwoFactorStatus } from "./security-parts";
import { SessionsFrame, SessionsTable } from "./sessions-section";

// Loader rule: the page's own sections and rows with their real labels and
// help; buttons are bones of their real size (the real button, invisible).
// The two-factor state comes with the session (the layout already asked, cached),
// so the loader shows the same rows as the page: nothing moves when it comes.
export default async function SecurityLoading() {
  const user = await getCurrentUser();
  const on = Boolean(user?.twoFactorEnabled);
  const locked = on && Boolean(user?.twoFactorRequired);
  return (
    <div className="pb-4" aria-busy="true" aria-label="Loading security">
      <PageHeader title={PAGE_TITLE} description={PAGE_DESCRIPTION} />
      <Section title="Password">
        <Row label={COPY.password.label} help={COPY.password.help}>
          <ButtonBone outline icon={<IconMail />} text={COPY.password.button} />
        </Row>
      </Section>
      <Section
        title="Two-factor login"
        aside={<TwoFactorStatus on={on} className={cn(TEXT_BONE, "[&_svg]:opacity-0")} />}
      >
        <Row label={COPY.twoFactor.label} help={on ? COPY.twoFactor.helpOn : COPY.twoFactor.helpOff}>
          {!on ? (
            <ButtonBone icon={<IconSecurity />} text={COPY.twoFactor.turnOn} />
          ) : locked ? (
            <LockNote text={COPY.twoFactor.required} />
          ) : (
            <ButtonBone outline text={COPY.twoFactor.turnOff} />
          )}
        </Row>
        {on && (
          <Row label={COPY.backup.label} help={COPY.backup.help}>
            <ButtonBone outline icon={<IconRefresh />} text={COPY.backup.button} />
          </Row>
        )}
      </Section>
      <SessionsFrame action={<ButtonBone outline icon={<IconDevices />} text={COPY.sessions.button} />} table={<SessionsTable sessions={null} />} />
    </div>
  );
}

/** The page's button, invisible on a bone: the same size. */
function ButtonBone({ icon, text }: { outline?: boolean; icon?: ReactNode; text: string }) {
  return (
    <Button
      variant="ghost"
      tabIndex={-1}
      aria-hidden
      className={cn(ROW_BUTTON, BONE, "pointer-events-none text-transparent [&_svg]:opacity-0")}
    >
      {icon}
      {text}
    </Button>
  );
}
