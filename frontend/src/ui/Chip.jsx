// tone: 'plain' | 'lake' | 'dawn' | 'sim'
export function Chip({ tone = "plain", children }) {
  return <span className={`ui-chip ui-chip-${tone}`}>{children}</span>;
}
