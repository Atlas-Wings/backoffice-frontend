import { FillPage } from "@/components/app/data-table/fill-page";
import { BillingView } from "@/components/app/billing/billing-view";

export default function BillingLoading() {
  return (
    <FillPage>
      <BillingView loading />
    </FillPage>
  );
}
