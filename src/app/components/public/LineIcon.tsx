// Line icons for the public pages.
//
// The public pages' content lists name their icons with an emoji (content.ts
// files and the arrays at the top of each page). Emoji draw in full colour and
// differ from one system to the next, so they are never drawn: <IconTile>
// turns each one into its lucide line icon on a tinted rounded square, navy
// for eSignature and purple for eNotary, the landing page's icon treatment.
// An icon with no entry falls back to a plain dot, never to the emoji.

import {
  AlarmClock, Archive, Bell, Bot, BookOpen, BookUser, Building2, Calendar, Camera, ChartColumn,
  Circle, CircleCheck, CircleHelp, CircleX, ClipboardList, Clock, Eraser, Eye, FilePen,
  Files, FileText, Folder, FolderOpen, Globe, Handshake, HardDrive, Hourglass, House, IdCard, Inbox,
  KeyRound, Landmark, Laptop, Link2, Lock, LockKeyhole, Mail, Map, Package, Palette,
  Paperclip, Pen, PenLine, Phone, Pin, Plug, Radio, RefreshCw, Ruler, Scale, Search, Send,
  ShieldCheck, Shuffle, Signature, CircleStop, Timer, Upload, Smartphone, Sparkles, SquareCheck, Tag, Target, Trash2,
  TriangleAlert, User, Users, Zap,
  type LucideIcon,
} from "lucide-react";

const EMOJI: Record<string, LucideIcon> = {
  "📋": ClipboardList, "📑": Files, "🔍": Search, "🔑": KeyRound, "🏢": Building2,
  "🗂": Archive, "📄": FileText, "✍": PenLine, "✅": CircleCheck, "🔄": RefreshCw,
  "📇": BookUser, "👥": Users, "❓": CircleHelp, "🔔": Bell, "🔐": LockKeyhole,
  "📤": Send, "📞": Phone, "📊": ChartColumn, "📂": FolderOpen, "🔗": Link2, "🔒": Lock,
  "📧": Mail, "✉": Mail, "🎨": Palette, "🌐": Globe, "⚡": Zap, "⚖": Scale, "🗑": Trash2,
  "📱": Smartphone, "💾": HardDrive, "👁": Eye, "⚠": TriangleAlert, "🖊": Pen,
  "🖋": Signature, "🔌": Plug, "📬": Inbox, "📦": Package, "📖": BookOpen, "📎": Paperclip,
  "📅": Calendar, "👤": User, "👩": User, "👨": User, "👧": User, "❌": CircleX,
  "🪪": IdCard, "🧹": Eraser, "🤝": Handshake, "🤖": Bot, "🛡": ShieldCheck, "🗺": Map,
  "🕑": Clock, "🔀": Shuffle, "📷": Camera, "📡": Radio, "📝": FilePen, "📏": Ruler,
  "📌": Pin, "📁": Folder, "💻": Laptop, "🏷": Tag, "🏛": Landmark, "🏘": House,
  "🎯": Target, "✨": Sparkles, "☑": SquareCheck,
  "⏳": Hourglass, "⏰": AlarmClock, "⏱": Timer, "⏹": CircleStop, "⬆": Upload,
};

/** The line icon for an emoji name (variation selectors and joiners ignored). */
function lineIconFor(icon: string): LucideIcon {
  const first = Array.from(icon.replace(/[︎️‍]/g, ""))[0] ?? "";
  return EMOJI[first] ?? Circle;
}

export type IconTone = "navy" | "purple" | "light";

const TONES: Record<IconTone, { bg: string; fg: string; border: string }> = {
  navy: { bg: "rgba(11,57,129,0.08)", fg: "#0B3981", border: "rgba(11,57,129,0.14)" },
  purple: { bg: "rgba(91,42,134,0.08)", fg: "#5B2A86", border: "rgba(91,42,134,0.16)" },
  // On a coloured (navy) surface.
  light: { bg: "rgba(255,255,255,0.18)", fg: "#ffffff", border: "rgba(255,255,255,0.28)" },
};

/**
 * A decorative icon in a tinted rounded square. `icon` is an emoji name from
 * the page's content (see lineIconFor) or a lucide icon.
 */
export function IconTile({
  icon, size = 36, tone = "navy", style,
}: {
  icon: string | LucideIcon;
  size?: number;
  tone?: IconTone;
  style?: React.CSSProperties;
}) {
  const Icon = typeof icon === "string" ? lineIconFor(icon) : icon;
  const t = TONES[tone];
  return (
    <span
      aria-hidden="true"
      className="pub-icon-tile"
      style={{
        width: size, height: size, borderRadius: Math.round(size * 0.28),
        background: t.bg, color: t.fg, border: `1px solid ${t.border}`,
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        flexShrink: 0,
        ...style,
      }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.9} aria-hidden focusable={false} />
    </span>
  );
}

/** The bare line icon, inline with text (no square). */
export function InlineLineIcon({ icon, size = 14, color = "#0B3981" }: { icon: string; size?: number; color?: string }) {
  const Icon = lineIconFor(icon);
  return <Icon size={size} strokeWidth={2} color={color} aria-hidden focusable={false} style={{ flexShrink: 0, verticalAlign: "-2px" }} />;
}
