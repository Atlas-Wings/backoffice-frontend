import {
  DM_Sans,
  Figtree,
  Geist,
  Geist_Mono,
  Inter,
  Lexend,
  Lora,
  Manrope,
  Montserrat,
  Nunito,
  Outfit,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins,
  Quicksand,
  Rubik,
  Source_Sans_3,
  Space_Grotesk,
  Work_Sans,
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
// Owner (26 Dec): ten more fonts for the public forms (Form settings › Appearance › Font). Only the
// preview uses them here; Figtree and Montserrat above are shared with Settings › General.
const workSans = Work_Sans({ subsets: ["latin"], preload: false, variable: "--font-work-sans" });
const sourceSans = Source_Sans_3({ subsets: ["latin"], preload: false, variable: "--font-source-sans-3" });
const lexend = Lexend({ subsets: ["latin"], preload: false, variable: "--font-lexend" });
const nunito = Nunito({ subsets: ["latin"], preload: false, variable: "--font-nunito" });
const quicksand = Quicksand({ subsets: ["latin"], preload: false, variable: "--font-quicksand" });
const rubik = Rubik({ subsets: ["latin"], preload: false, variable: "--font-rubik" });
const lora = Lora({ subsets: ["latin"], preload: false, variable: "--font-lora" });
const playfair = Playfair_Display({ subsets: ["latin"], preload: false, variable: "--font-playfair" });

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
  workSans,
  sourceSans,
  lexend,
  nunito,
  quicksand,
  rubik,
  lora,
  playfair,
]
  .map((font) => font.variable)
  .join(" ");
