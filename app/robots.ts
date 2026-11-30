import type { MetadataRoute } from "next";

// Private back office: ask every search engine to stay out.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
