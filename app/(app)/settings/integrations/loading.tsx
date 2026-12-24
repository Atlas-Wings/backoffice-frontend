import { IntegrationsView } from "@/components/app/integrations/integrations-view";

// Loader rule: the same one card as the page (the first row open), with bones for every value.
export default function IntegrationsLoading() {
  return <IntegrationsView skeleton />;
}
