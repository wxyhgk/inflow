// onChange 直接给数字。
export function Slider({ label, onChange, ...rest }) {
  return (
    <label className="ui-slider">
      <span>{label}</span>
      <input type="range" {...rest} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}
