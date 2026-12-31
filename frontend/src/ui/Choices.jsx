import { useId } from "react";
import { Radio, RadioGroup } from "./Radio.jsx";

// 几选一，选中立即生效。options: [{value, label, swatch?: [颜色]}]
export function Choices({ label, options, value, onChange }) {
  const id = useId();
  return (
    <div className="ui-choices">
      <h3 id={id}>{label}</h3>
      <RadioGroup value={value} onChange={onChange} aria-labelledby={id}>
        {options.map((option) => (
          <label key={option.value}>
            <Radio value={option.value} />
            {option.label}
            {option.swatch && (
              <span className="ui-choices-swatch" aria-hidden="true">
                {option.swatch.map((color) => (
                  <i key={color} style={{ background: color }} />
                ))}
              </span>
            )}
          </label>
        ))}
      </RadioGroup>
    </div>
  );
}
