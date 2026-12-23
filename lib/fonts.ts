import {
  DM_Sans,
  Figtree,
  Geist,
  Geist_Mono,
  Inter,
  Manrope,
  Montserrat,
  Outfit,
  Plus_Jakarta_Sans,
  Poppins,
  Space_Grotesk,
} from "next/font/google";

// Fonts of Settings › General (design/general/SPEC-v3.md §6). Geist is the
// default and preloads. The others use preload: false: a font file is only
// downloaded when that font is in use. globals.css maps data-font to them.

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const manrope = Manrope({ subsets: ["latin"], preload: false, variable: "--font-manrope" });
const dmSans = DM_Sans({ subsets: ["latin"], preload: false, variable: "--font-dm-sans" });
// Poppins is not a variable font: only the weights the app uses.
const poppins = Poppins({ subsets: ["latin"], preload: false, variable: "--font-poppins", weight: ["400", "500", "600"] });
const montserrat = Montserrat({ subsets: ["latin"], preload: false, variable: "--font-montserrat" });
const outfit = Outfit({ subsets: ["latin"], preload: false, variable: "--font-outfit" });
// Batch 16c: only for Configuration › Form settings › Appearance (the public forms' fonts).
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], preload: false, variable: "--font-jakarta" });
const inter = Inter({ subsets: ["latin"], preload: false, variable: "--font-inter" });
const figtree = Figtree({ subsets: ["latin"], preload: false, variable: "--font-figtree" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], preload: false, variable: "--font-space-grotesk" });

/** All font variables, for the class of <html>. */
export const FONT_VARIABLES = [
  geistSans,
  geistMono,
  dmSans,
  manrope,
  poppins,
  montserrat,
  outfit,
  figtree,
  spaceGrotesk,
  jakarta,
  inter,
]
  .map((font) => font.variable)
  .join(" ");
