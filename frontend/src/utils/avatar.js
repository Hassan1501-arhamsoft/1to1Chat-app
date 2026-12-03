const AVATAR_COLORS = [
  "#4f46e5", // Indigo
  "#7c3aed", // Violet
  "#2563eb", // Blue
  "#0891b2", // Cyan
  "#059669", // Emerald
  "#d97706", // Amber
  "#db2777", // Pink
  "#9333ea", // Purple
];

export const getInitials = (name = "") => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const getAvatarColor = (seed = "") => {
  const str = String(seed || "");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};
