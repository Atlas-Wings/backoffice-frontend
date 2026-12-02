import { FillPage } from "@/components/app/data-table/fill-page";
import { IconComingSoon, type AppIcon } from "@/components/app/icons";
import { cn } from "@/lib/utils";

/** The icon of every "Coming soon" page (owner: Iconsax BoxTime, grey, no tile). Change it here and every page follows. */
export const COMING_SOON_ICON: AppIcon = IconComingSoon;

/**
 * A page that is not ready yet (design/coming-soon/SPEC.md): an icon,
 * "Coming soon" and one short line, in the middle of the full-height content
 * card. The sidebar and the top bar stay; the breadcrumb says where you are.
 *
 *   <ComingSoon text="Guides and answers will be here." />
 */
export function ComingSoon({ text, icon: Icon = COMING_SOON_ICON }: { text?: string; icon?: AppIcon }) {
  return (
    // Same full-height page as the tables (FillPage): the card never scrolls.
    <FillPage>
      <section aria-labelledby="coming-soon-title" className="grid flex-1 place-items-center px-5 pt-6 pb-12 md:pb-16">
        {/* A soft fade-up once; Reduce motion turns it off (globals.css). */}
        <div
          className={cn(
            "flex max-w-[300px] flex-col items-center text-center md:max-w-[360px]",
            "animate-in fade-in-0 slide-in-from-bottom-2 duration-[420ms] ease-[cubic-bezier(.2,.7,.2,1)] fill-mode-both motion-reduce:animate-none"
          )}
        >
          <Icon className="mb-3 size-10 text-muted-foreground" />
          <h1 id="coming-soon-title" className="text-[19px] leading-tight font-[650] tracking-[-0.015em] md:text-[20px]">
            Coming soon
          </h1>
          {text && <p className="mt-1.5 text-[13.5px] leading-normal text-muted-foreground">{text}</p>}
        </div>
      </section>
    </FillPage>
  );
}
