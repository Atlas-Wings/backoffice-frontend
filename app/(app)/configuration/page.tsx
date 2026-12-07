import { permanentRedirect } from "next/navigation";

export const instant = false;

// /configuration opens Brands (Categories moved to Products › Categories).
export default function ConfigurationPage() {
  permanentRedirect("/configuration/brands");
}
