export const overlayThemes = [
  {
    id: "broadcast_blue",
    number: 1,
    name: "Classic Royal",
    title: "Royal Blue / Orange",
    description: "A classic ODI broadcast lower third with royal navy panels, orange scoring accents, and the pinwheel boundary burst.",
    preview: { background: "linear-gradient(100deg, #061036, #0D236B 48%, #071442)", accent: "#FF5E1A", foreground: "#FFFFFF", detail: "linear-gradient(90deg, #E0F2FE, #BAE6FD)" },
  },
  {
    id: "modern_carbon",
    number: 2,
    name: "Modern Carbon",
    title: "Smoked Glass / Neon",
    description: "A smoked-glass T20 package with emerald laser cuts, gold highlights, and kinetic slash transitions.",
    preview: { background: "linear-gradient(105deg, #090D16, #111827 55%, #060A12)", accent: "#10B981", foreground: "#FDE047", detail: "linear-gradient(90deg, #10B981, #FACC15)" },
  },
  {
    id: "royal_saffron",
    number: 3,
    name: "Royal Blue / Saffron",
    title: "International Broadcast",
    description: "A bold blue and saffron live package with rolling scores, match context, squad cards, and animated event lower thirds.",
    preview: { background: "linear-gradient(105deg, #071A49, #123C91 52%, #081638)", accent: "#F59E0B", foreground: "#FFFFFF", detail: "linear-gradient(90deg, #F59E0B, #FDBA74)" },
  },
  {
    id: "emerald_diagonal",
    number: 4,
    name: "Emerald Diagonal Broadcast",
    title: "Emerald Forest / Gold",
    description: "A diagonal emerald broadcast package with crisp white data bars and gold accents.",
    preview: { background: "linear-gradient(105deg, #0B4E24, #0F6A30 52%, #063317)", accent: "#FFD600", foreground: "#FFFFFF", detail: "linear-gradient(90deg, #FFD600, #F2C94C)" },
  },
] as const;

export type OverlayThemeId = (typeof overlayThemes)[number]["id"];
