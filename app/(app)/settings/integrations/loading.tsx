import { IntegrationsView } from "@/components/app/integrations/integrations-view";

// Loader rule: the page itself (title, cards, slot heads, value labels) with bones for the values.
export default function IntegrationsLoading() {
  return <IntegrationsView skeleton />;
}
