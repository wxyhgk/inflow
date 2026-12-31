import { Field as Base } from "@base-ui/react/field";

// 里面放 Input、TextArea 或 Select，标签、说明和错误会自动接上。
export function Field({ label, hint, error, children }) {
  return (
    <Base.Root className="ui-field" invalid={Boolean(error)}>
      <Base.Label>{label}</Base.Label>
      {hint && <Base.Description className="ui-field-hint">{hint}</Base.Description>}
      {children}
      <Base.Error className="ui-field-error" match={Boolean(error)} role="alert">
        {error}
      </Base.Error>
    </Base.Root>
  );
}
