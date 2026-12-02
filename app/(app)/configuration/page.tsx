import { permanentRedirect } from "next/navigation";

export const instant = false;

// /configuration opens Categories (design/configuration/SPEC.md §1).
export default function ConfigurationPage() {
  permanentRedirect("/configuration/categories");
}
