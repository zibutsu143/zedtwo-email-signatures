const makeIcon = (bg: string, label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="11" fill="${bg}"/><text x="11" y="15" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="bold" fill="#ffffff">${label}</text></svg>`
  )}`;

export const SOCIAL_ICONS = {
  facebook: makeIcon('#1877f2', 'f'),
  linkedin: makeIcon('#0a66c2', 'in'),
  x: makeIcon('#111827', 'X'),
  youtube: makeIcon('#dc2626', '▶'),
  instagram: makeIcon('#db2777', 'IG'),
};
