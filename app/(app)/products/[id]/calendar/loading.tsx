import { FillPage } from "@/components/app/data-table/fill-page";
import { ProductCalendarView } from "@/components/app/products/calendar/calendar-view";

export default function ProductCalendarLoading() {
  return (
    <FillPage>
      <ProductCalendarView id="" userId="" skeleton />
    </FillPage>
  );
}
