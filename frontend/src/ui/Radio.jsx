import { Radio as Base } from "@base-ui/react/radio";
import { RadioGroup as Group } from "@base-ui/react/radio-group";

// <RadioGroup value onChange={(value) => …}> 里放 <label><Radio value="…" /> 文字</label>
export const RadioGroup = ({ onChange, ...rest }) => <Group {...rest} onValueChange={(value) => onChange(value)} />;

export const Radio = ({ value }) => (
  <Base.Root value={value} className="ui-radio">
    <Base.Indicator className="ui-radio-dot" />
  </Base.Root>
);
