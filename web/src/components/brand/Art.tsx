// "Living Shield" illustration family: one glass tile, one light source, one set of brand colors.
// Inline SVG (no image files to load or break), decorative by default (aria-hidden).
import { useId, type ReactNode } from "react";

export type ArtName =
  | "shield" | "investigate" | "protect" | "educate" | "assistant" | "personal" | "business"
  | "urgency" | "impersonation" | "credentials" | "payment" | "authority" | "challenge";

const C = { teal: "#2DD4BF", mint: "#5EEAD4", cyan: "#22D3EE", blue: "#38BDF8", violet: "#8B5CF6", lavender: "#C4B5FD", navy: "#1E3A8A" };

const ACCENTS: Record<ArtName, [string, string]> = {
  shield: [C.teal, C.violet], investigate: [C.teal, C.cyan], protect: [C.teal, C.blue], educate: [C.violet, C.lavender],
  assistant: [C.violet, C.cyan], personal: [C.teal, C.violet], business: [C.blue, C.navy],
  urgency: [C.cyan, C.teal], impersonation: [C.violet, C.teal], credentials: [C.teal, C.blue], payment: [C.cyan, C.violet],
  authority: [C.blue, C.violet], challenge: [C.violet, C.cyan],
};

const SHIELD = "M80 28 L118 42 V78 C118 104 101 122 80 132 C59 122 42 104 42 78 V42 Z";

function symbol(name: ArtName, g: string, f: string): ReactNode {
  const S = { stroke: `url(#${g})`, strokeWidth: 4, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const glass = { fill: `url(#${f})`, stroke: `url(#${g})`, strokeWidth: 2.5 };
  const white = { stroke: "#F8FAFC", strokeWidth: 5, fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "shield":
      return (<g className="art-glow"><path d={SHIELD} {...glass} /><path d="M80 40 L108 51 V78 C108 98 96 111 80 119 C64 111 52 98 52 78 V51 Z" stroke="#F8FAFC" strokeOpacity=".18" strokeWidth="1.5" fill="none" /><path d="M64 79 L76 91 L98 67" {...white} strokeWidth={6} /></g>);
    case "investigate":
      return (<g><rect x="34" y="42" width="72" height="52" rx="9" {...glass} /><path d="M46 58 H92 M46 68 H84 M46 78 H72" stroke="#CBD5E1" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" /><circle cx="94" cy="78" r="4" fill="#FBBF24" /><g className="art-scan"><circle cx="100" cy="94" r="19" {...S} strokeWidth={5} fill="#0B1428" fillOpacity=".55" /><path d="M114 108 L130 124" {...S} strokeWidth={8} /></g></g>);
    case "protect":
      return (<g className="art-glow"><path d={SHIELD} {...glass} /><rect x="64" y="76" width="32" height="26" rx="5" fill="#F8FAFC" fillOpacity=".92" /><path d="M70 76 V68 a10 10 0 0 1 20 0 V76" {...white} strokeWidth={4.5} /><circle cx="80" cy="88" r="3.5" fill={C.navy} /></g>);
    case "educate":
      return (<g className="art-pages"><path d="M80 66 C68 58 52 58 38 62 V112 C52 108 68 108 80 116 Z" {...glass} /><path d="M80 66 C92 58 108 58 122 62 V112 C108 108 92 108 80 116 Z" {...glass} /><path d="M48 74 H70 M48 84 H70 M90 74 H112 M90 84 H112" stroke="#F8FAFC" strokeOpacity=".55" strokeWidth="2.5" strokeLinecap="round" /><path d="M80 30 L112 42 L80 54 L48 42 Z" fill="#F8FAFC" fillOpacity=".9" /><path d="M106 45 V60" {...S} strokeWidth={3} /></g>);
    case "assistant":
      return (<g><path d="M80 36 V46" {...S} /><circle cx="80" cy="32" r="5" fill={`url(#${g})`} /><rect x="42" y="46" width="76" height="62" rx="24" {...glass} /><rect x="52" y="58" width="56" height="32" rx="14" fill="#0B1428" fillOpacity=".75" /><g className="art-blink"><circle cx="68" cy="74" r="5" fill={C.cyan} /><circle cx="92" cy="74" r="5" fill={C.cyan} /></g><path d="M72 98 Q80 103 88 98" stroke="#F8FAFC" strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M58 108 L52 124 L72 108" fill={`url(#${f})`} stroke={`url(#${g})`} strokeWidth="2.5" strokeLinejoin="round" /></g>);
    case "personal":
      return (<g><circle cx="80" cy="80" r="44" {...S} strokeWidth={2} strokeDasharray="6 8" opacity=".8" /><circle cx="80" cy="68" r="13" fill="#F8FAFC" fillOpacity=".92" /><path d="M56 108 C56 90 104 90 104 108 Z" fill="#F8FAFC" fillOpacity=".92" /><path d="M110 90 L126 96 V108 C126 117 119 123 110 127 C101 123 94 117 94 108 V96 Z" {...glass} /><path d="M103 108 L108 113 L117 103" {...white} strokeWidth={3} /></g>);
    case "business":
      return (<g><path d="M30 120 H130" {...S} strokeWidth={2.5} /><rect x="36" y="70" width="22" height="50" rx="3" {...glass} /><rect x="102" y="62" width="22" height="58" rx="3" {...glass} /><path d="M58 96 H68 M92 96 H102" {...S} strokeWidth={2} strokeDasharray="3 4" /><path d="M80 52 L100 60 V80 C100 95 91 104 80 110 C69 104 60 95 60 80 V60 Z" {...glass} /><path d="M71 80 L78 87 L90 74" {...white} strokeWidth={4} /><path d="M42 80 H52 M42 92 H52 M42 104 H52 M108 74 H118 M108 86 H118 M108 98 H118" stroke="#F8FAFC" strokeOpacity=".6" strokeWidth="3" /></g>);
    case "urgency":
      return (<g><circle cx="76" cy="84" r="34" {...glass} /><path d="M76 64 V84 L90 92" {...white} /><circle cx="112" cy="48" r="13" fill="#FBBF24" /><path d="M112 41 V49 M112 54 V55" stroke="#0B1428" strokeWidth="3.5" strokeLinecap="round" /></g>);
    case "impersonation":
      return (<g><rect x="34" y="52" width="58" height="72" rx="10" {...glass} opacity=".6" strokeDasharray="5 5" /><rect x="66" y="38" width="58" height="72" rx="10" {...glass} /><circle cx="95" cy="64" r="10" fill="#F8FAFC" fillOpacity=".9" /><path d="M78 96 C78 82 112 82 112 96" fill="#F8FAFC" fillOpacity=".9" /><circle cx="52" cy="76" r="8" fill="#F8FAFC" fillOpacity=".35" /><text x="52" y="108" textAnchor="middle" fontSize="18" fontWeight="700" fill="#FBBF24">?</text></g>);
    case "credentials":
      return (<g><circle cx="58" cy="84" r="17" {...glass} /><circle cx="58" cy="84" r="6" fill="#0B1428" /><path d="M75 84 H118 M104 84 V96 M114 84 V93" {...white} strokeWidth={6} /><path d="M108 38 L124 44 V56 C124 65 117 71 108 75 C99 71 92 65 92 56 V44 Z" {...glass} /><path d="M102 56 L106 60 L115 50" stroke="#F8FAFC" strokeWidth="3" fill="none" strokeLinecap="round" /></g>);
    case "payment":
      return (<g><rect x="32" y="54" width="86" height="56" rx="10" {...glass} /><path d="M32 70 H118" stroke="#0B1428" strokeOpacity=".7" strokeWidth="9" /><rect x="44" y="82" width="16" height="12" rx="2.5" fill="#FBBF24" fillOpacity=".9" /><path d="M70 98 H100" stroke="#F8FAFC" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" /><path d="M116 92 L132 120 H100 Z" fill="#FBBF24" stroke="#0B1428" strokeWidth="1.5" strokeLinejoin="round" /><path d="M116 102 V110 M116 114 V115" stroke="#0B1428" strokeWidth="3" strokeLinecap="round" /></g>);
    case "authority":
      return (<g><path d="M40 62 L80 40 L120 62 Z" {...glass} /><path d="M50 70 V110 M70 70 V110 M90 70 V110 M110 70 V110" {...white} strokeWidth={6} /><path d="M38 118 H122" {...S} strokeWidth={5} /><circle cx="118" cy="44" r="12" fill="#FBBF24" /><path d="M118 38 V46 M118 50 V51" stroke="#0B1428" strokeWidth="3.5" strokeLinecap="round" /></g>);
    case "challenge":
      return (<g><path d="M44 52 L80 80 L118 48 M44 112 L80 80 L118 114 M30 82 H52 M108 82 H130" {...S} strokeWidth={2} opacity=".8" />{[[44,52],[118,48],[44,112],[118,114],[30,82],[130,82]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="6" fill={`url(#${g})`} />)}<path d="M80 54 L100 62 V80 C100 95 91 104 80 110 C69 104 60 95 60 80 V62 Z" {...glass} /><path d="M71 81 L78 88 L90 75" {...white} strokeWidth={4} /></g>);
  }
}

export default function Art({ name, className = "", title }: { name: ArtName; className?: string; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [a, b] = ACCENTS[name];
  const g = `g${id}`, f = `f${id}`, bg = `b${id}`, glow = `w${id}`;
  return (
    <svg viewBox="0 0 160 160" className={`art art-${name} ${className}`} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title} focusable="false">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <linearGradient id={f} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} stopOpacity=".38" /><stop offset="1" stopColor={b} stopOpacity=".14" /></linearGradient>
        <linearGradient id={bg} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#192B46" /><stop offset="1" stopColor="#080E1C" /></linearGradient>
        <radialGradient id={glow} cx=".5" cy=".45" r=".55"><stop offset="0" stopColor={a} stopOpacity=".35" /><stop offset="1" stopColor={a} stopOpacity="0" /></radialGradient>
      </defs>
      <rect x="6" y="6" width="148" height="148" rx="34" fill={`url(#${bg})`} />
      <rect x="6" y="6" width="148" height="148" rx="34" fill={`url(#${glow})`} />
      <rect x="6.75" y="6.75" width="146.5" height="146.5" rx="33.25" fill="none" stroke={`url(#${g})`} strokeOpacity=".55" strokeWidth="1.5" />
      <path d="M20 40 C20 26 28 18 42 18 H118" stroke="#FFFFFF" strokeOpacity=".08" strokeWidth="2" fill="none" strokeLinecap="round" />
      {symbol(name, g, f)}
    </svg>
  );
}
