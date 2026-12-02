import { NoAccessScreen } from "@/components/app/error-screens";

/** 403: logged in, but this role may not see the page (requireRole → forbidden()). */
export default function Forbidden() {
  return <NoAccessScreen />;
}
