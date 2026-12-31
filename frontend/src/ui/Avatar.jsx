// 紫色只表示「模拟」，头像色相落在紫色一带时换到暖色。
export const avatarHue = (hue) => (hue >= 240 && hue < 330 ? hue - 220 : hue);

export function Avatar({ user, size = 40 }) {
  return (
    <span
      className="ui-avatar"
      aria-hidden="true"
      style={{ "--hue": avatarHue(user.avatar_hue), width: size, height: size, fontSize: size * 0.42 }}
    >
      {user.display_name.slice(-1)}
    </span>
  );
}
