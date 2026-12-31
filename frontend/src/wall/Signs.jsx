// 每种玩法各一枚小图，颜色在 wall.css 里
const DRAWN = {
  walk: (
    <>
      <circle className="sign-gold" cx="33" cy="15" r="6" />
      <path className="sign-lake" d="M2 40V31q11-12 22-4t22-5v18z" />
      <path className="sign-flare" d="M13 26l3-9 3 9z" />
      <circle className="sign-ink" cx="16" cy="15" r="2.6" />
    </>
  ),
  heart: (
    <>
      <path className="sign-flare" d="M23 41C8 31 5 24 5 18a9.500 9.500 0 0 1 18-4z" />
      <path className="sign-lake" d="M25 41c15-10 18-17 18-23a9.500 9.500 0 0 0-18-4z" />
    </>
  ),
  train: (
    <>
      <path className="sign-flare" d="M27 33V21h3v-6h4v6h3a6 6 0 0 1 6 6v6z" />
      <path className="sign-flare" d="M25 12h-1v21h9V12z" />
      <rect className="sign-gold" x="4" y="22" width="16" height="11" rx="2.500" />
      <circle className="sign-ink" cx="9" cy="35" r="3.500" />
      <circle className="sign-ink" cx="17" cy="35" r="3.500" />
      <circle className="sign-ink" cx="29" cy="35" r="3.500" />
      <circle className="sign-ink" cx="38" cy="35" r="3.500" />
    </>
  ),
  table: (
    <>
      <ellipse className="sign-ink" cx="24" cy="28" rx="21" ry="12" />
      <ellipse className="sign-gold" cx="24" cy="25" rx="21" ry="12" />
      <circle className="sign-flare" cx="13" cy="24" r="4.500" />
      <circle className="sign-lake" cx="24" cy="31" r="4.500" />
      <circle className="sign-paper" cx="35" cy="23" r="4.500" />
    </>
  ),
  ring: (
    <>
      <path className="sign-gold" fillRule="evenodd" d="M24 11a19 14 0 1 0 0 28 19 14 0 1 0 0-28zm0 5a14 9 0 1 1 0 18 14 9 0 1 1 0-18z" />
      <circle className="sign-lake" cx="24" cy="12" r="5.500" />
      <circle className="sign-flare" cx="7.500" cy="27" r="5.500" />
      <circle className="sign-ink" cx="40.500" cy="27" r="5.500" />
      <circle className="sign-gold" cx="24" cy="38" r="5.500" />
    </>
  ),
  five: (
    <>
      <rect className="sign-gold" x="5" y="5" width="38" height="38" rx="8" />
      <path className="sign-line" d="M14 8v32M24 8v32M34 8v32M8 14h32M8 24h32M8 34h32" />
      <circle className="sign-flare" cx="14" cy="34" r="5" />
      <circle className="sign-flare" cx="24" cy="24" r="5" />
      <circle className="sign-flare" cx="34" cy="14" r="5" />
      <circle className="sign-lake" cx="34" cy="34" r="5" />
      <circle className="sign-lake" cx="14" cy="14" r="5" />
    </>
  ),
  rogue: (
    <>
      <path className="sign-flare" d="M24 4a14 14 0 0 1 14 14c0 8-8 13-10 17h-8c-2-4-10-9-10-17A14 14 0 0 1 24 4z" />
      <path className="sign-gold" d="M24 4c4 3 6 8 6 14 0 8-3 13-4 17h-4c-1-4-4-9-4-17 0-6 2-11 6-14z" />
      <rect className="sign-ink" x="19" y="37" width="10" height="8" rx="2.500" />
    </>
  ),
};

export const Sign = ({ id }) => (
  <svg className="wall-sign" viewBox="0 0 48 48" aria-hidden="true">
    {DRAWN[id]}
  </svg>
);
