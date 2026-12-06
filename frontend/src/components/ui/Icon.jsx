// Material Symbols Outlined, as used throughout the designs
export default function Icon({ name, className = '', filled = false, size = 20, ...rest }) {
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-outlined ${filled ? 'icon-filled' : ''} ${className}`}
      style={{ fontSize: size }}
      {...rest}
    >
      {name}
    </span>
  );
}
