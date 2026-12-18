const palettes = [
  ["#0B1120", "#10B981", "#F8FAFC"],
  ["#071347", "#F59E0B", "#FFF7DB"],
  ["#3B0A27", "#FB7185", "#FFF1F2"],
  ["#102A43", "#38BDF8", "#E0F2FE"],
  ["#25200B", "#FACC15", "#FEFCE8"],
  ["#172554", "#A78BFA", "#F5F3FF"],
] as const;

export function teamLogoSvg(code: string, style = 0) {
  const [background, accent, ink] = palettes[((style % palettes.length) + palettes.length) % palettes.length];
  const label = (code.trim().slice(0, 5) || "TEAM").toUpperCase();
  const fontSize = label.length > 4 ? 22 : label.length > 3 ? 26 : 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${accent}"/><stop offset="1" stop-color="${background}"/></linearGradient></defs><path d="M60 4 108 22v34c0 29-19 48-48 60C31 104 12 85 12 56V22L60 4Z" fill="${background}" stroke="${accent}" stroke-width="5"/><path d="M60 14 98 28v28c0 22-14 38-38 49-24-11-38-27-38-49V28l38-14Z" fill="url(#g)" stroke="${ink}" stroke-opacity=".65" stroke-width="2"/><path d="M25 72h70" stroke="${ink}" stroke-opacity=".55" stroke-width="2"/><circle cx="60" cy="47" r="24" fill="${background}" fill-opacity=".42" stroke="${ink}" stroke-opacity=".72" stroke-width="2"/><text x="60" y="56" text-anchor="middle" font-family="Arial,sans-serif" font-size="${fontSize}" font-weight="900" fill="${ink}" letter-spacing="-1">${label.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</text><path d="m42 84 11 10 25-20" fill="none" stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

export function teamLogoDataUrl(code: string, style = 0) {
  return `data:image/svg+xml,${encodeURIComponent(teamLogoSvg(code, style))}`;
}
