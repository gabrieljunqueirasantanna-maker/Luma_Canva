import { CustomFontRecord } from '../types/studio';

export type FontGroupCategory =
  | 'Bold & Poster'
  | 'Modern Sans'
  | 'Editorial Serif'
  | 'Slab Serif'
  | 'Handwriting'
  | 'Calligraphy & Script'
  | 'Retro & Groovy'
  | 'Rounded & Playful'
  | 'Tech & Sci-Fi'
  | 'Pixel & Gaming'
  | 'Gothic & Tattoo'
  | 'Monospace & Code';

export const FONT_GROUP_CATEGORIES: Array<'All' | FontGroupCategory> = [
  'All',
  'Bold & Poster',
  'Modern Sans',
  'Editorial Serif',
  'Slab Serif',
  'Handwriting',
  'Calligraphy & Script',
  'Retro & Groovy',
  'Rounded & Playful',
  'Tech & Sci-Fi',
  'Pixel & Gaming',
  'Gothic & Tattoo',
  'Monospace & Code',
];

export type FontLicenseId = "OFL-1.1" | "Apache-2.0" | "UFL-1.0";

export interface OpenSourceFontMeta {
  family: string;
  category: FontGroupCategory;
  weights: number[];
  sample: string;
  license: FontLicenseId;
  author: string;
  bundled?: boolean;
}

export const BUNDLED_OPEN_SOURCE_FONTS: OpenSourceFontMeta[] = [
  { family: "Anton", category: "Bold & Poster", weights: [400], sample: "HIGH CONTRAST", license: "OFL-1.1", author: "Vernon Adams", bundled: true },
  { family: "Bebas Neue", category: "Bold & Poster", weights: [400], sample: "IMPACT POSTER", license: "OFL-1.1", author: "Ryoichi Tsunekawa", bundled: true },
  { family: "Oswald", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "BOLD HEADLINE", license: "OFL-1.1", author: "Vernon Adams, Kalapi Gajjar, Cyreal", bundled: true },
  { family: "Archivo Black", category: "Bold & Poster", weights: [400], sample: "HEAVY BLOCK", license: "OFL-1.1", author: "Omnibus-Type", bundled: true },
  { family: "Fjalla One", category: "Bold & Poster", weights: [400], sample: "CONDENSED TITLE", license: "OFL-1.1", author: "Sorkin Type, Irina Smirnova", bundled: true },
  { family: "Black Ops One", category: "Bold & Poster", weights: [400], sample: "STENCIL BOLD", license: "OFL-1.1", author: "James Grieshaber, Eben Sorkin", bundled: true },
  { family: "Bowlby One SC", category: "Bold & Poster", weights: [400], sample: "ULTRA DISPLAY", license: "OFL-1.1", author: "Vernon Adams", bundled: true },
  { family: "Passion One", category: "Bold & Poster", weights: [400, 700], sample: "HEAVY IMPACT", license: "OFL-1.1", author: "Fontstage", bundled: true },
  { family: "Staatliches", category: "Bold & Poster", weights: [400], sample: "POSTER CONDENSED", license: "OFL-1.1", author: "Brian LaRossa, Erica Carras", bundled: true },
  { family: "Titan One", category: "Bold & Poster", weights: [400], sample: "Chunky Heavy", license: "OFL-1.1", author: "Rodrigo Fuenzalida", bundled: true },
  { family: "Fugaz One", category: "Bold & Poster", weights: [400], sample: "SPORT ITALIC", license: "OFL-1.1", author: "LatinoType", bundled: true },
  { family: "Bungee", category: "Bold & Poster", weights: [400], sample: "URBAN SIGNAGE", license: "OFL-1.1", author: "David Jonathan Ross", bundled: true },
  { family: "Barlow Condensed", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Jeremy Tribby" },
  { family: "Roboto Condensed", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Christian Robertson" },
  { family: "Squada One", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Joe Prince" },
  { family: "Big Shoulders", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Patric King" },
  { family: "Teko", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Indian Type Foundry" },
  { family: "League Gothic", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Tyler Finck, Caroline Hadilaksono, Micah Rich" },
  { family: "Francois One", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Pathway Gothic One", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Eduardo Tunni" },
  { family: "Six Caps", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Changa One", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Eduardo Tunni" },
  { family: "Jockey One", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "TypeTogether" },
  { family: "Hammersmith One", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Nicole Fally" },
  { family: "Saira Condensed", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Omnibus-Type" },
  { family: "Saira Extra Condensed", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Omnibus-Type" },
  { family: "Alegreya Sans SC", category: "Bold & Poster", weights: [400, 500, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Juan Pablo del Peral, HT Fonts" },
  { family: "Anton SC", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Paytone One", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Rowdies", category: "Bold & Poster", weights: [400, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Jaikishan Patel" },
  { family: "Kanit", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Cadson Demak" },
  { family: "Black Han Sans", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Zess Type" },
  { family: "Khand", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Indian Type Foundry" },
  { family: "Ropa Sans", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Botjo Nikoltchev" },
  { family: "Yanone Kaffeesatz", category: "Bold & Poster", weights: [400, 500, 600, 700], sample: "Bold & Poster", license: "OFL-1.1", author: "Yanone, Cyreal" },
  { family: "Candal", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Ultra", category: "Bold & Poster", weights: [400], sample: "FAT SLAB", license: "Apache-2.0", author: "Astigmatic", bundled: true },
  { family: "Seymour One", category: "Bold & Poster", weights: [400], sample: "Bold & Poster", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Inter", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Precision UI", license: "OFL-1.1", author: "Rasmus Andersson", bundled: true },
  { family: "Plus Jakarta Sans", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Studio", license: "OFL-1.1", author: "Tokotype", bundled: true },
  { family: "DM Sans", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Clean Clarity", license: "OFL-1.1", author: "Colophon Foundry", bundled: true },
  { family: "Poppins", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Friendly Round", license: "OFL-1.1", author: "Indian Type Foundry, Jonny Pinhorn, Ninad Kale", bundled: true },
  { family: "Montserrat", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Urban Classic", license: "OFL-1.1", author: "Julieta Ulanovsky, Sol Matas, Juan Pablo del Peral, Jacques Le Bailly", bundled: true },
  { family: "Outfit", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Geometric Sans", license: "OFL-1.1", author: "Smartsheet Inc, Rodrigo Fuenzalida", bundled: true },
  { family: "Urbanist", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Neo Geometric", license: "OFL-1.1", author: "Corey Hu", bundled: true },
  { family: "Manrope", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Grotesque", license: "OFL-1.1", author: "Mikhail Sharanda", bundled: true },
  { family: "Figtree", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Crisp Interface", license: "OFL-1.1", author: "Erik Kennedy", bundled: true },
  { family: "Sora", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Sharp Tech", license: "OFL-1.1", author: "Jonathan Barnbrook, Julián Moncada", bundled: true },
  { family: "Rubik", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Soft Corners", license: "OFL-1.1", author: "Hubert and Fischer, Meir Sadan, Cyreal, Daniel Grumer, Omaima Dajani", bundled: true },
  { family: "Lexend", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Easy Reading", license: "OFL-1.1", author: "Bonnie Shaver-Troup, Thomas Jockin, Santiago Orozco, Héctor Gómez, Superunion", bundled: true },
  { family: "Work Sans", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Editorial Body", license: "OFL-1.1", author: "Wei Huang", bundled: true },
  { family: "Space Grotesk", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Quirky Grotesk", license: "OFL-1.1", author: "Florian Karsten", bundled: true },
  { family: "Archivo", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Clean Grotesque", license: "OFL-1.1", author: "Omnibus-Type", bundled: true },
  { family: "Barlow", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Industrial Sans", license: "OFL-1.1", author: "Jeremy Tribby", bundled: true },
  { family: "Cabin", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Humanist Sans", license: "OFL-1.1", author: "Impallari Type, Rodrigo Fuenzalida", bundled: true },
  { family: "Karla", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Editorial Grotesk", license: "OFL-1.1", author: "Jonny Pinhorn", bundled: true },
  { family: "Lato", category: "Modern Sans", weights: [400, 700], sample: "Balanced Neutral", license: "OFL-1.1", author: "Łukasz Dziedzic", bundled: true },
  { family: "Mulish", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Minimal Sans", license: "OFL-1.1", author: "Vernon Adams, Cyreal, Jacques Le Bailly", bundled: true },
  { family: "Nunito", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Soft Rounded", license: "OFL-1.1", author: "Vernon Adams, Cyreal, Jacques Le Bailly", bundled: true },
  { family: "Open Sans", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Everyday Clean", license: "OFL-1.1", author: "Steve Matteson", bundled: true },
  { family: "PT Sans", category: "Modern Sans", weights: [400, 700], sample: "Universal Sans", license: "OFL-1.1", author: "ParaType", bundled: true },
  { family: "Quicksand", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Airy Geometric", license: "OFL-1.1", author: "Andrew Paglinawan", bundled: true },
  { family: "Raleway", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Refined Thin", license: "OFL-1.1", author: "Matt McInerney, Pablo Impallari, Rodrigo Fuenzalida", bundled: true },
  { family: "Roboto", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "System Neutral", license: "OFL-1.1", author: "Christian Robertson, ParaType, Font Bureau", bundled: true },
  { family: "Source Sans 3", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Open Editorial", license: "OFL-1.1", author: "Paul D. Hunt", bundled: true },
  { family: "Josefin Sans", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Vintage Geometric", license: "OFL-1.1", author: "Santiago Orozco", bundled: true },
  { family: "Bricolage Grotesque", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Expressive Type", license: "OFL-1.1", author: "Mathieu Triay", bundled: true },
  { family: "Onest", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Dmitri Voloshin, Andrey Kudryavtsev" },
  { family: "Instrument Sans", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Rodrigo Fuenzalida, Jordan Egstad" },
  { family: "Red Hat Display", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "MCKL" },
  { family: "Schibsted Grotesk", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Bakken & Bæck, Henrik Kongsvoll" },
  { family: "Albert Sans", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Andreas Rasmussen" },
  { family: "Geist", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Andrés Briganti, Mateo Zaragoza, Guillermo Rauch, Evil Rabbit, José Rago, Facundo Santana" },
  { family: "Hanken Grotesk", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Alfredo Marco Pradil, Hanken Design Co." },
  { family: "Be Vietnam Pro", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Lâm Bảo, Tony Le, ViệtAnh Nguyễn" },
  { family: "Epilogue", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Tyler Finck, ETC" },
  { family: "Jost", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Owen Earl" },
  { family: "Commissioner", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Kostas Bartsokas" },
  { family: "Public Sans", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "USWDS, Dan Williams, Pablo Impallari, Rodrigo Fuenzalida" },
  { family: "Syne", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Avant Garde", license: "OFL-1.1", author: "Bonjour Monde, Lucas Descroix, George Triantafyllakos", bundled: true },
  { family: "Heebo", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Oded Ezer" },
  { family: "Hind", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Indian Type Foundry" },
  { family: "Oxygen", category: "Modern Sans", weights: [400, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Varela Round", category: "Modern Sans", weights: [400], sample: "Modern Sans", license: "OFL-1.1", author: "Joe Prince" },
  { family: "Questrial", category: "Modern Sans", weights: [400], sample: "Modern Sans", license: "OFL-1.1", author: "Joe Prince, Laura Meseguer" },
  { family: "Asap", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Omnibus-Type" },
  { family: "Exo", category: "Modern Sans", weights: [400, 500, 600, 700], sample: "Modern Sans", license: "OFL-1.1", author: "Natanael Gama, Robin Mientjes" },
  { family: "Playfair Display", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Grace", license: "OFL-1.1", author: "Claus Eggers Sørensen", bundled: true },
  { family: "Cormorant Garamond", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Classic Luxury", license: "OFL-1.1", author: "Christian Thalmann", bundled: true },
  { family: "Bodoni Moda", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Runway High", license: "OFL-1.1", author: "Owen Earl", bundled: true },
  { family: "Fraunces", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Warm Craft", license: "OFL-1.1", author: "Undercase Type, Phaedra Charles, Flavia Zimbardi", bundled: true },
  { family: "Lora", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Literary Prose", license: "OFL-1.1", author: "Cyreal", bundled: true },
  { family: "Newsreader", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Magazine Print", license: "OFL-1.1", author: "Production Type", bundled: true },
  { family: "Merriweather", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Crisp Serif", license: "OFL-1.1", author: "Sorkin Type", bundled: true },
  { family: "EB Garamond", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Heritage Print", license: "OFL-1.1", author: "Georg Duffner, Octavio Pardo", bundled: true },
  { family: "Crimson Pro", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Book Editorial", license: "OFL-1.1", author: "Jacques Le Bailly", bundled: true },
  { family: "Libre Baskerville", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Book Classic", license: "OFL-1.1", author: "Impallari Type", bundled: true },
  { family: "Cinzel", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "ROMAN MONUMENT", license: "OFL-1.1", author: "Natanael Gama", bundled: true },
  { family: "Prata", category: "Editorial Serif", weights: [400], sample: "High Contrast", license: "OFL-1.1", author: "Cyreal", bundled: true },
  { family: "Instrument Serif", category: "Editorial Serif", weights: [400], sample: "Tall Editorial", license: "OFL-1.1", author: "Rodrigo Fuenzalida, Jordan Egstad", bundled: true },
  { family: "Cardo", category: "Editorial Serif", weights: [400, 700], sample: "Scholarly Classic", license: "OFL-1.1", author: "David Perry", bundled: true },
  { family: "Spectral", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Screen Serif", license: "OFL-1.1", author: "Production Type", bundled: true },
  { family: "Vollkorn", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Robust Book", license: "OFL-1.1", author: "Friedrich Althausen", bundled: true },
  { family: "Yeseva One", category: "Editorial Serif", weights: [400], sample: "Ornate Serif", license: "OFL-1.1", author: "Jovanny Lemonad", bundled: true },
  { family: "DM Serif Display", category: "Editorial Serif", weights: [400], sample: "Headline Serif", license: "OFL-1.1", author: "Colophon Foundry", bundled: true },
  { family: "DM Serif Text", category: "Editorial Serif", weights: [400], sample: "Editorial Serif", license: "OFL-1.1", author: "Colophon Foundry" },
  { family: "Baskervville", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "ANRT" },
  { family: "Playfair", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Claus Eggers Sørensen" },
  { family: "Cormorant", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Christian Thalmann" },
  { family: "Cormorant Infant", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Christian Thalmann" },
  { family: "Gelasio", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Eben Sorkin" },
  { family: "Brygada 1918", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Capitalics, Mateusz Machalski, Borys Kosmynka, Ania Wieluńska, Przemysław Hoffer" },
  { family: "PT Serif", category: "Editorial Serif", weights: [400, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "ParaType" },
  { family: "Noto Serif", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Google" },
  { family: "Source Serif 4", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Frank Grießhammer" },
  { family: "Gideon Roman", category: "Editorial Serif", weights: [400], sample: "Editorial Serif", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Lustria", category: "Editorial Serif", weights: [400], sample: "Editorial Serif", license: "OFL-1.1", author: "MADType" },
  { family: "Vidaloka", category: "Editorial Serif", weights: [400], sample: "Editorial Serif", license: "OFL-1.1", author: "Cyreal" },
  { family: "Bentham", category: "Editorial Serif", weights: [400], sample: "Editorial Serif", license: "OFL-1.1", author: "Ben Weiner" },
  { family: "Marcellus", category: "Editorial Serif", weights: [400], sample: "Editorial Serif", license: "OFL-1.1", author: "Astigmatic" },
  { family: "Cinzel Decorative", category: "Editorial Serif", weights: [400, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Natanael Gama" },
  { family: "Abhaya Libre", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Mooniak" },
  { family: "Alegreya", category: "Editorial Serif", weights: [400, 500, 600, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Juan Pablo del Peral, HT Fonts" },
  { family: "Tinos", category: "Editorial Serif", weights: [400, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Steve Matteson" },
  { family: "Amiri", category: "Editorial Serif", weights: [400, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Khaled Hosny, Sebastian Kosch" },
  { family: "David Libre", category: "Editorial Serif", weights: [400, 500, 700], sample: "Editorial Serif", license: "OFL-1.1", author: "Monotype Imaging Inc., SIL International, Meir Sadan" },
  { family: "Arvo", category: "Slab Serif", weights: [400, 700], sample: "Geometric Slab", license: "OFL-1.1", author: "Anton Koovit", bundled: true },
  { family: "Bitter", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Editorial Slab", license: "OFL-1.1", author: "Sol Matas", bundled: true },
  { family: "Zilla Slab", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Modern Slab", license: "OFL-1.1", author: "Typotheque", bundled: true },
  { family: "Bree Serif", category: "Slab Serif", weights: [400], sample: "Friendly Serif", license: "OFL-1.1", author: "TypeTogether", bundled: true },
  { family: "Alfa Slab One", category: "Slab Serif", weights: [400], sample: "Slab Poster", license: "OFL-1.1", author: "JM Solé", bundled: true },
  { family: "Roboto Slab", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "Apache-2.0", author: "Christian Robertson" },
  { family: "Rokkitt", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Crete Round", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "TypeTogether" },
  { family: "Patua One", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "LatinoType" },
  { family: "Sanchez", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "Daniel Hernandez" },
  { family: "Coustard", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Slabo 27px", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "John Hudson" },
  { family: "Trocchi", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Josefin Slab", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Santiago Orozco" },
  { family: "Bevan", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Copse", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "Dan Rhatigan" },
  { family: "Enriqueta", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "FontFuror" },
  { family: "Glegoo", category: "Slab Serif", weights: [400, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Eduardo Tunni" },
  { family: "Kreon", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Julia Petretta" },
  { family: "Podkova", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Cyreal" },
  { family: "Scope One", category: "Slab Serif", weights: [400], sample: "Slab Serif", license: "OFL-1.1", author: "Dalton Maag" },
  { family: "Vesper Libre", category: "Slab Serif", weights: [400, 500, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Mota Italic" },
  { family: "Hepta Slab", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Mike LaGattuta" },
  { family: "BioRhyme", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Aoife Mooney" },
  { family: "Chivo", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Omnibus-Type" },
  { family: "Besley", category: "Slab Serif", weights: [400, 500, 600, 700], sample: "Slab Serif", license: "OFL-1.1", author: "Owen Earl" },
  { family: "Caveat", category: "Handwriting", weights: [400, 500, 600, 700], sample: "Handwritten Note", license: "OFL-1.1", author: "Impallari Type", bundled: true },
  { family: "Indie Flower", category: "Handwriting", weights: [400], sample: "Casual Note", license: "OFL-1.1", author: "Kimberly Geswein", bundled: true },
  { family: "Patrick Hand", category: "Handwriting", weights: [400], sample: "Sketch Journal", license: "OFL-1.1", author: "Patrick Wagesreiter", bundled: true },
  { family: "Shadows Into Light", category: "Handwriting", weights: [400], sample: "Neat Handwriting", license: "OFL-1.1", author: "Kimberly Geswein", bundled: true },
  { family: "Permanent Marker", category: "Handwriting", weights: [400], sample: "Street Marker", license: "Apache-2.0", author: "Font Diner", bundled: true },
  { family: "Amatic SC", category: "Handwriting", weights: [400, 700], sample: "Tall Marker", license: "OFL-1.1", author: "Vernon Adams, Ben Nathan, Thomas Jockin", bundled: true },
  { family: "Kalam", category: "Handwriting", weights: [400, 700], sample: "Handwriting", license: "OFL-1.1", author: "Indian Type Foundry" },
  { family: "Handlee", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Joe Prince" },
  { family: "Reenie Beanie", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "James Grieshaber" },
  { family: "Nothing You Could Do", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Architects Daughter", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Gloria Hallelujah", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Rock Salt", category: "Handwriting", weights: [400], sample: "Handwriting", license: "Apache-2.0", author: "Sideshow" },
  { family: "Homemade Apple", category: "Handwriting", weights: [400], sample: "Handwriting", license: "Apache-2.0", author: "Font Diner" },
  { family: "Just Another Hand", category: "Handwriting", weights: [400], sample: "Handwriting", license: "Apache-2.0", author: "Astigmatic" },
  { family: "Covered By Your Grace", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Nanum Pen Script", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Sandoll Communication" },
  { family: "Waiting for the Sunrise", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Schoolbell", category: "Handwriting", weights: [400], sample: "Handwriting", license: "Apache-2.0", author: "Font Diner" },
  { family: "Coming Soon", category: "Handwriting", weights: [400], sample: "Handwriting", license: "Apache-2.0", author: "Open Window" },
  { family: "Neucha", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Jovanny Lemonad" },
  { family: "Bad Script", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Gaslight" },
  { family: "Annie Use Your Telescope", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Crafty Girls", category: "Handwriting", weights: [400], sample: "Handwriting", license: "Apache-2.0", author: "Tart Workshop" },
  { family: "Walter Turncoat", category: "Handwriting", weights: [400], sample: "Handwriting", license: "Apache-2.0", author: "Sideshow" },
  { family: "Give You Glory", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Sue Ellen Francisco", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Loved by the King", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Over the Rainbow", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Cedarville Cursive", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "La Belle Aurore", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Dawning of a New Day", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Zeyada", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Swanky and Moo Moo", category: "Handwriting", weights: [400], sample: "Handwriting", license: "OFL-1.1", author: "Kimberly Geswein" },
  { family: "Great Vibes", category: "Calligraphy & Script", weights: [400], sample: "Wedding Formal", license: "OFL-1.1", author: "Robert Leuschke", bundled: true },
  { family: "Alex Brush", category: "Calligraphy & Script", weights: [400], sample: "Alex Brush", license: "OFL-1.1", author: "Robert Leuschke", bundled: true },
  { family: "Allura", category: "Calligraphy & Script", weights: [400], sample: "Allura Script", license: "OFL-1.1", author: "Robert Leuschke", bundled: true },
  { family: "Dancing Script", category: "Calligraphy & Script", weights: [400, 500, 600, 700], sample: "Flowing Ink", license: "OFL-1.1", author: "Impallari Type", bundled: true },
  { family: "Pacifico", category: "Calligraphy & Script", weights: [400], sample: "Brush Script", license: "OFL-1.1", author: "Vernon Adams, Jacques Le Bailly, Botjo Nikoltchev, Ani Petrova", bundled: true },
  { family: "Sacramento", category: "Calligraphy & Script", weights: [400], sample: "Delicate Signature", license: "OFL-1.1", author: "Astigmatic", bundled: true },
  { family: "Parisienne", category: "Calligraphy & Script", weights: [400], sample: "Boutique Script", license: "OFL-1.1", author: "Astigmatic", bundled: true },
  { family: "Cookie", category: "Calligraphy & Script", weights: [400], sample: "Brush Calligraphy", license: "OFL-1.1", author: "Ania Kruk", bundled: true },
  { family: "Courgette", category: "Calligraphy & Script", weights: [400], sample: "Warm Script", license: "OFL-1.1", author: "Karolina Lach", bundled: true },
  { family: "Kaushan Script", category: "Calligraphy & Script", weights: [400], sample: "Energetic Brush", license: "OFL-1.1", author: "Impallari Type", bundled: true },
  { family: "Satisfy", category: "Calligraphy & Script", weights: [400], sample: "Retro Brush", license: "Apache-2.0", author: "Sideshow", bundled: true },
  { family: "Yellowtail", category: "Calligraphy & Script", weights: [400], sample: "Vintage Diner", license: "Apache-2.0", author: "Astigmatic", bundled: true },
  { family: "Tangerine", category: "Calligraphy & Script", weights: [400, 700], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Toshi Omagari" },
  { family: "Pinyon Script", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Nicole Fally" },
  { family: "Mr De Haviland", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Sudtipos" },
  { family: "Mrs Saint Delafield", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Sudtipos" },
  { family: "Petit Formal Script", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Impallari Type" },
  { family: "Herr Von Muellerhoff", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Sudtipos" },
  { family: "Rochester", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "Apache-2.0", author: "Sideshow" },
  { family: "Engagement", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Astigmatic" },
  { family: "Italianno", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Marck Script", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Denis Masharov" },
  { family: "Niconne", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Norican", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Playball", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Qwigley", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Rouge Script", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Sabrina Mariela Lopez" },
  { family: "Sofia", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "LatinoType" },
  { family: "Clicker Script", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Astigmatic" },
  { family: "MonteCarlo", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Fleur De Leah", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Lavishly Yours", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Birthstone", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Whisper", category: "Calligraphy & Script", weights: [400], sample: "Calligraphy & Script", license: "OFL-1.1", author: "Robert Leuschke" },
  { family: "Shrikhand", category: "Retro & Groovy", weights: [400], sample: "Groovy Italic", license: "OFL-1.1", author: "Jonny Pinhorn", bundled: true },
  { family: "Righteous", category: "Retro & Groovy", weights: [400], sample: "Retro Deco", license: "OFL-1.1", author: "Astigmatic", bundled: true },
  { family: "Lobster", category: "Retro & Groovy", weights: [400], sample: "Signage Script", license: "OFL-1.1", author: "Impallari Type", bundled: true },
  { family: "Abril Fatface", category: "Retro & Groovy", weights: [400], sample: "Fashion Bold", license: "OFL-1.1", author: "TypeTogether", bundled: true },
  { family: "Monoton", category: "Retro & Groovy", weights: [400], sample: "NEON LINES", license: "OFL-1.1", author: "Vernon Adams", bundled: true },
  { family: "Poiret One", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Denis Masharov" },
  { family: "Limelight", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Nicole Fally, Sorkin Type" },
  { family: "Fascinate", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Astigmatic" },
  { family: "Fascinate Inline", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Astigmatic" },
  { family: "Rye", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Nicole Fally" },
  { family: "Smokum", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "Apache-2.0", author: "Astigmatic" },
  { family: "Sancreek", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Ewert", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Johan Kallas, Mihkel Virkus" },
  { family: "Corben", category: "Retro & Groovy", weights: [400, 700], sample: "Retro & Groovy", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Elsie", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Alejandro Inler" },
  { family: "Gravitas One", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Riccardo De Franceschi" },
  { family: "Poller One", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Yvonne Schüttler" },
  { family: "Spicy Rice", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Astigmatic" },
  { family: "Oleo Script", category: "Retro & Groovy", weights: [400, 700], sample: "Retro & Groovy", license: "OFL-1.1", author: "soytutype fonts" },
  { family: "Chicle", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Sudtipos" },
  { family: "Plaster", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Sorkin Type" },
  { family: "Bungee Shade", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "David Jonathan Ross" },
  { family: "Bungee Inline", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "David Jonathan Ross" },
  { family: "Faster One", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Eduardo Tunni" },
  { family: "Rampart One", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Fontworks Inc." },
  { family: "Modak", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Ek Type" },
  { family: "Barrio", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Omnibus-Type" },
  { family: "Barriecito", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Omnibus-Type" },
  { family: "Rubik Bubbles", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "NaN, Luke Prowse" },
  { family: "Lobster Two", category: "Retro & Groovy", weights: [400, 700], sample: "Retro & Groovy", license: "OFL-1.1", author: "Impallari Type" },
  { family: "Spirax", category: "Retro & Groovy", weights: [400], sample: "Retro & Groovy", license: "OFL-1.1", author: "Brenda Gallo" },
  { family: "Fredoka", category: "Rounded & Playful", weights: [400, 500, 600, 700], sample: "Playful Rounded", license: "OFL-1.1", author: "Milena Brandão, Hafontia", bundled: true },
  { family: "Comfortaa", category: "Rounded & Playful", weights: [400, 500, 600, 700], sample: "Rounded Soft", license: "OFL-1.1", author: "Johan Aakerlund", bundled: true },
  { family: "Bagel Fat One", category: "Rounded & Playful", weights: [400], sample: "Bubble Pop", license: "OFL-1.1", author: "Kyungwon Kim, JAMO", bundled: true },
  { family: "Lilita One", category: "Rounded & Playful", weights: [400], sample: "Chunky Poster", license: "OFL-1.1", author: "Juan Montoreano", bundled: true },
  { family: "Luckiest Guy", category: "Rounded & Playful", weights: [400], sample: "ARCADE FUN", license: "Apache-2.0", author: "Astigmatic", bundled: true },
  { family: "Bangers", category: "Rounded & Playful", weights: [400], sample: "COMIC POP!", license: "OFL-1.1", author: "Vernon Adams", bundled: true },
  { family: "Bubblegum Sans", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "Sudtipos" },
  { family: "Baloo 2", category: "Rounded & Playful", weights: [400, 500, 600, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Ek Type" },
  { family: "Chewy", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "Apache-2.0", author: "Sideshow" },
  { family: "Boogaloo", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "John Vargas Beltrán" },
  { family: "Comic Neue", category: "Rounded & Playful", weights: [400, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Craig Rozynski, Hrant Papazian" },
  { family: "Sniglet", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "Haley Fiege" },
  { family: "DynaPuff", category: "Rounded & Playful", weights: [400, 500, 600, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Toshi Omagari, Jennifer Daniel" },
  { family: "Jua", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "Woowahan Brothers" },
  { family: "Gochi Hand", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "HT Fonts" },
  { family: "Patrick Hand SC", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "Patrick Wagesreiter" },
  { family: "Cherry Bomb One", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "Satsuyako" },
  { family: "Mochiy Pop One", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "FONTDASU" },
  { family: "Sour Gummy", category: "Rounded & Playful", weights: [400, 500, 600, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Stefie Justprince" },
  { family: "Balsamiq Sans", category: "Rounded & Playful", weights: [400, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Michael Angeles" },
  { family: "Bellota", category: "Rounded & Playful", weights: [400, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Kemie Guaida" },
  { family: "Coiny", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "Marcelo Magalhães" },
  { family: "Concert One", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "Johan Kallas, Mihkel Virkus" },
  { family: "Dosis", category: "Rounded & Playful", weights: [400, 500, 600, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Impallari Type" },
  { family: "Mali", category: "Rounded & Playful", weights: [400, 500, 600, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Cadson Demak" },
  { family: "Merienda", category: "Rounded & Playful", weights: [400, 500, 600, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "Eduardo Tunni" },
  { family: "Itim", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "Cadson Demak" },
  { family: "Short Stack", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "James Grieshaber" },
  { family: "Single Day", category: "Rounded & Playful", weights: [400], sample: "Rounded & Playful", license: "OFL-1.1", author: "DXKorea Inc" },
  { family: "Gaegu", category: "Rounded & Playful", weights: [400, 700], sample: "Rounded & Playful", license: "OFL-1.1", author: "JIKJI SOFT" },
  { family: "Orbitron", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "CYBER HUD", license: "OFL-1.1", author: "Matt McInerney", bundled: true },
  { family: "Audiowide", category: "Tech & Sci-Fi", weights: [400], sample: "FUTURE TECH", license: "OFL-1.1", author: "Astigmatic", bundled: true },
  { family: "Russo One", category: "Tech & Sci-Fi", weights: [400], sample: "SPORT TECH", license: "OFL-1.1", author: "Jovanny Lemonad", bundled: true },
  { family: "Unbounded", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "WIDE FUTURE", license: "OFL-1.1", author: "NaN", bundled: true },
  { family: "Michroma", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Rajdhani", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Indian Type Foundry" },
  { family: "Chakra Petch", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Cadson Demak" },
  { family: "Exo 2", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Natanael Gama" },
  { family: "Syncopate", category: "Tech & Sci-Fi", weights: [400, 700], sample: "Tech & Sci-Fi", license: "Apache-2.0", author: "Astigmatic" },
  { family: "Electrolize", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Gaslight" },
  { family: "Bruno Ace SC", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Astigmatic" },
  { family: "Iceland", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Cyreal" },
  { family: "Quantico", category: "Tech & Sci-Fi", weights: [400, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "MADType" },
  { family: "Sarpanch", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Indian Type Foundry" },
  { family: "Tektur", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Adam Jagosz" },
  { family: "Turret Road", category: "Tech & Sci-Fi", weights: [400, 500, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Dale Sattler" },
  { family: "Aldrich", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "MADType" },
  { family: "Geo", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Ben Weiner" },
  { family: "Jura", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Daniel Johnson, Cyreal" },
  { family: "Krona One", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Yvonne Schüttler" },
  { family: "Major Mono Display", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Emre Parlak" },
  { family: "Megrim", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Daniel Johnson" },
  { family: "Nova Square", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Wojciech Kalinowski" },
  { family: "Oxanium", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Severin Meyer" },
  { family: "Share", category: "Tech & Sci-Fi", weights: [400, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Carrois Apostrophe" },
  { family: "Tomorrow", category: "Tech & Sci-Fi", weights: [400, 500, 600, 700], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Tony de Marco, Monica Rizzolli" },
  { family: "Zen Dots", category: "Tech & Sci-Fi", weights: [400], sample: "Tech & Sci-Fi", license: "OFL-1.1", author: "Yoshimichi Ohira" },
  { family: "Press Start 2P", category: "Pixel & Gaming", weights: [400], sample: "8-BIT PIXEL", license: "OFL-1.1", author: "CodeMan38", bundled: true },
  { family: "Silkscreen", category: "Pixel & Gaming", weights: [400, 700], sample: "PIXEL MINI", license: "OFL-1.1", author: "Jason Kottke", bundled: true },
  { family: "VT323", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Peter Hull" },
  { family: "Pixelify Sans", category: "Pixel & Gaming", weights: [400, 500, 600, 700], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Stefie Justprince" },
  { family: "DotGothic16", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Fontworks Inc." },
  { family: "Jersey 10", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Sarah Cadigan-Fried" },
  { family: "Jersey 15", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Sarah Cadigan-Fried" },
  { family: "Jersey 20", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Sarah Cadigan-Fried" },
  { family: "Jersey 25", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Sarah Cadigan-Fried" },
  { family: "Jacquard 12", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Sarah Cadigan-Fried" },
  { family: "Jacquard 24", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Sarah Cadigan-Fried" },
  { family: "Tiny5", category: "Pixel & Gaming", weights: [400, 500, 600, 700], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Stefan Schmidt" },
  { family: "Micro 5", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Sarah Cadigan-Fried" },
  { family: "Bytesized", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Baltdev" },
  { family: "Doto", category: "Pixel & Gaming", weights: [400, 500, 600, 700], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Óliver Lalan" },
  { family: "Coral Pixels", category: "Pixel & Gaming", weights: [400], sample: "Pixel & Gaming", license: "OFL-1.1", author: "Tanukizamurai" },
  { family: "UnifrakturMaguntia", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "j. 'mach' wust" },
  { family: "UnifrakturCook", category: "Gothic & Tattoo", weights: [700], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "j. 'mach' wust" },
  { family: "Pirata One", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Rodrigo Fuenzalida, Nicolas Massi" },
  { family: "Metal Mania", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Open Window" },
  { family: "Nosifer", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Typomondo" },
  { family: "Creepster", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Sideshow" },
  { family: "Germania One", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "John Vargas Beltrán" },
  { family: "MedievalSharp", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Wojciech Kalinowski" },
  { family: "Almendra", category: "Gothic & Tattoo", weights: [400, 700], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Ana Sanfelippo" },
  { family: "Almendra Display", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Ana Sanfelippo" },
  { family: "Eater", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Typomondo" },
  { family: "Butcherman", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Typomondo" },
  { family: "Frijole", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Sideshow" },
  { family: "Jolly Lodger", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Font Diner" },
  { family: "New Rocker", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Impallari Type" },
  { family: "Syne Tactile", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Bonjour Monde, Lucas Descroix" },
  { family: "Underdog", category: "Gothic & Tattoo", weights: [400], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Sergey Steblina, Jovanny Lemonad" },
  { family: "Grenze Gotisch", category: "Gothic & Tattoo", weights: [400, 500, 600, 700], sample: "Gothic & Tattoo", license: "OFL-1.1", author: "Omnibus-Type" },
  { family: "JetBrains Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "01234 CODE", license: "OFL-1.1", author: "JetBrains, Philipp Nurullin, Konstantin Bulenkov", bundled: true },
  { family: "Fira Code", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Code Ligatures", license: "OFL-1.1", author: "The Mozilla Foundation, Telefonica S.A., Nikita Prokopov", bundled: true },
  { family: "IBM Plex Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "System Mono", license: "OFL-1.1", author: "Mike Abbink, Bold Monday", bundled: true },
  { family: "Space Mono", category: "Monospace & Code", weights: [400, 700], sample: "TECH SPEC", license: "OFL-1.1", author: "Colophon Foundry", bundled: true },
  { family: "Roboto Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Data Readout", license: "OFL-1.1", author: "Christian Robertson", bundled: true },
  { family: "Inconsolata", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Clean Terminal", license: "OFL-1.1", author: "Raph Levien", bundled: true },
  { family: "Courier Prime", category: "Monospace & Code", weights: [400, 700], sample: "Screenplay Mono", license: "OFL-1.1", author: "Alan Dague-Greene", bundled: true },
  { family: "Source Code Pro", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Paul D. Hunt" },
  { family: "Ubuntu Mono", category: "Monospace & Code", weights: [400, 700], sample: "Monospace & Code", license: "UFL-1.0", author: "Dalton Maag" },
  { family: "Share Tech Mono", category: "Monospace & Code", weights: [400], sample: "Monospace & Code", license: "OFL-1.1", author: "Carrois Apostrophe" },
  { family: "Anonymous Pro", category: "Monospace & Code", weights: [400, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Mark Simonson" },
  { family: "Cousine", category: "Monospace & Code", weights: [400, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Steve Matteson" },
  { family: "DM Mono", category: "Monospace & Code", weights: [400, 500], sample: "Monospace & Code", license: "OFL-1.1", author: "Colophon Foundry" },
  { family: "Fira Mono", category: "Monospace & Code", weights: [400, 500, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Carrois Apostrophe" },
  { family: "Overpass Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Delve Withrington, Dave Bailey, Thomas Jockin" },
  { family: "PT Mono", category: "Monospace & Code", weights: [400], sample: "Monospace & Code", license: "OFL-1.1", author: "ParaType" },
  { family: "Red Hat Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "MCKL" },
  { family: "Spline Sans Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Eben Sorkin, Mirko Velimirović" },
  { family: "Syne Mono", category: "Monospace & Code", weights: [400], sample: "Monospace & Code", license: "OFL-1.1", author: "Bonjour Monde, Lucas Descroix" },
  { family: "Victor Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Rune Bjørnerås" },
  { family: "Azeret Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Displaay, Martin Vácha" },
  { family: "Cutive Mono", category: "Monospace & Code", weights: [400], sample: "Monospace & Code", license: "OFL-1.1", author: "Vernon Adams" },
  { family: "Nanum Gothic Coding", category: "Monospace & Code", weights: [400, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Sandoll Communication" },
  { family: "Martian Mono", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Roman Shamin, Evil Martians" },
  { family: "Recursive", category: "Monospace & Code", weights: [400, 500, 600, 700], sample: "Monospace & Code", license: "OFL-1.1", author: "Arrow Type, Stephen Nixon" },
];

const BUNDLED_FONT_MAP = new Map(BUNDLED_OPEN_SOURCE_FONTS.map((f) => [f.family, f]));
const BUNDLED_OFFLINE_SET = new Set(
  BUNDLED_OPEN_SOURCE_FONTS.filter((f) => f.bundled).map((f) => f.family)
);
const loadedFontPromises = new Map<string, Promise<void>>();
const requestedLinkFamilies = new Set<string>();

export function isBundledOfflineFont(family: string): boolean {
  return BUNDLED_OFFLINE_SET.has(family);
}

export function ensureOpenSourceFontLoaded(
  family: string,
  onLoaded?: () => void
): Promise<void> {
  if (!family || typeof document === 'undefined') return Promise.resolve();
  if (BUNDLED_OFFLINE_SET.has(family)) return Promise.resolve();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve();
  const meta = BUNDLED_FONT_MAP.get(family);
  if (!meta) return Promise.resolve();

  const existing = loadedFontPromises.get(family);
  if (existing) {
    if (onLoaded) existing.then(onLoaded).catch(() => {});
    return existing;
  }

  const promise = new Promise<void>((resolve) => {
    if (!requestedLinkFamilies.has(family)) {
      requestedLinkFamilies.add(family);
      const weights = meta.weights.length > 0 ? meta.weights : [400];
      const wParam = weights.length > 1 || weights[0] !== 400 ? `:wght@${weights.join(';')}` : '';
      const href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}${wParam}&display=swap`;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.crossOrigin = 'anonymous';
      link.onload = () => {
        Promise.all(
          weights.map((w) => document.fonts.load(`${w} 24px "${family}"`).catch(() => []))
        ).finally(() => {
          onLoaded?.();
          resolve();
        });
      };
      link.onerror = () => resolve();
      document.head.appendChild(link);
    } else {
      resolve();
    }
  });

  loadedFontPromises.set(family, promise);
  return promise;
}

export function ensureOpenSourceFontBatchLoaded(
  families: string[],
  onBatchLoaded?: () => void
): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const pending = families.filter(
    (f) => f && !BUNDLED_OFFLINE_SET.has(f) && BUNDLED_FONT_MAP.has(f) && !requestedLinkFamilies.has(f)
  );
  if (pending.length === 0) return;
  Promise.all(pending.map((f) => ensureOpenSourceFontLoaded(f))).then(() => {
    onBatchLoaded?.();
  });
}

const registeredCustomFonts = new Set<string>();

export async function registerFontFace(record: CustomFontRecord): Promise<void> {
  const alreadyInDoc =
    registeredCustomFonts.has(record.family) &&
    typeof document !== 'undefined' &&
    Array.from(document.fonts).some(
      (df) => df.family.replace(/['"]/g, '') === record.family && df.status === 'loaded'
    );
  if (alreadyInDoc) return;
  try {
    const face = new FontFace(record.family, `url(${record.dataUrl})`);
    const loaded = await face.load();
    document.fonts.add(loaded);
    registeredCustomFonts.add(record.family);
  } catch (err) {
    console.warn('Could not register custom font:', record.family, err);
  }
}

export function cleanFontNameFromFile(fileName: string): string {
  return (
    fileName
      .replace(/\.(ttf|otf|woff2?|eot)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim() || 'Custom Font'
  );
}

export function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
