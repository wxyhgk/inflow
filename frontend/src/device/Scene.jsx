// 挂在胸前的圆形设备：挂绳、金属表壳、外环灯，和一块映着同一片天光的圆屏。
export default function Scene({ ring, shielded, children }) {
  return (
    <div className="sw-scene" data-ring={ring}>
      <svg className="sw-cord" viewBox="0 0 300 84" preserveAspectRatio="none" aria-hidden="true">
        <path d="M44 0C78 34 118 58 144 76M256 0C222 34 182 58 156 76" />
      </svg>
      <span className="sw-loop" aria-hidden="true" />
      <div className="sw-case">
        <div className="sw-glass" data-sky="night" data-shielded={shielded}>
          <svg className="sw-ridge" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 26C22 14 40 22 62 27C88 33 104 20 128 24C152 28 172 14 200 22V60H0Z" />
            <path d="M0 42C30 30 58 44 90 38C124 32 150 46 200 36V60H0Z" />
          </svg>
          {children}
        </div>
      </div>
    </div>
  );
}
