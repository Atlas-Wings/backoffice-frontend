import { FillPage } from "@/components/app/data-table/fill-page";
import { ChannelsView } from "@/components/app/config/channels-view";

// No dates here: the loader is prerendered (no clock). It only needs the label "Last 30 days".
// Loader rule: the real frame with skeleton rows of the real height (the visits cell: 2 bones + a 120 × 30 bone).
export default function ChannelsLoading() {
  return (
    <FillPage>
      <ChannelsView channels={null} brands={[]} stats={null} range={{ key: "30d", from: "", to: "" }} loading />
    </FillPage>
  );
}
