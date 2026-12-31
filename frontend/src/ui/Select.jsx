import { Select as Base } from "@base-ui/react/select";

// options: [{value, label}]
export function Select({ options, value, onChange }) {
  return (
    <Base.Root items={options} value={value} onValueChange={(next) => onChange(next)}>
      <Base.Trigger className="ui-input ui-select">
        <Base.Value />
        <Base.Icon className="ui-select-icon">
          <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
            <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </Base.Icon>
      </Base.Trigger>
      <Base.Portal>
        <Base.Positioner className="ui-select-place" alignItemWithTrigger={false} sideOffset={6}>
          <Base.Popup className="ui-select-list ui-pop">
            {options.map((option) => (
              <Base.Item key={option.value} value={option.value} className="ui-select-item">
                <Base.ItemText>{option.label}</Base.ItemText>
              </Base.Item>
            ))}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  );
}
