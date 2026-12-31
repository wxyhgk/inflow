// 两环相遇。closeness 0..3：环靠得越近，重叠的「光」越大。
export function Rings({ closeness = 1, className = "", children }) {
  const half = [52, 40, 31, 22][closeness];
  const reach = Math.sqrt(56 * 56 - half * half);
  return (
    <div className={`ui-rings ${className}`}>
      <svg viewBox="0 0 224 120" aria-hidden="true">
        <path d={`M112 ${60 - reach}A56 56 0 0 1 112 ${60 + reach}A56 56 0 0 1 112 ${60 - reach}z`} />
        <circle cx={112 - half} cy="60" r="56" />
        <circle cx={112 + half} cy="60" r="56" />
      </svg>
      {children}
    </div>
  );
}
