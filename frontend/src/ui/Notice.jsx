export function Notice({ tone = "info", title, children }) {
  return (
    <div className={`ui-notice ui-notice-${tone}`} role="note">
      {title && <p className="ui-notice-title">{title}</p>}
      <div>{children}</div>
    </div>
  );
}
