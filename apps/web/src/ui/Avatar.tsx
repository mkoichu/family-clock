export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');

export function Avatar({
  src,
  name,
  size = 64,
  color,
}: {
  src?: string | undefined;
  name: string;
  size?: number;
  /** The member's color: ring around a photo, background behind initials. */
  color?: string;
}) {
  const style = {
    width: size,
    height: size,
    fontSize: size * 0.4,
    ...(color && { borderColor: color, ...(!src && { background: color }) }),
  };
  return src ? (
    <img className="avatar" src={src} alt="" style={style} />
  ) : (
    <span className="avatar initials" style={style} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
