import { Checkbox as Base } from "@base-ui/react/checkbox";

export const Checkbox = ({ checked, onChange }) => (
  <Base.Root checked={checked} onCheckedChange={(next) => onChange(next)} className="ui-checkbox">
    <Base.Indicator className="ui-checkbox-tick">
      <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
        <path d="M1 5 4.5 8.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
    </Base.Indicator>
  </Base.Root>
);
