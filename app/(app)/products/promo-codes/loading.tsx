import { FillPage } from "@/components/app/data-table/fill-page";
import { PromoView } from "@/components/app/promo/promo-view";

export default function PromoCodesLoading() {
  return (
    <FillPage>
      <PromoView loading />
    </FillPage>
  );
}
