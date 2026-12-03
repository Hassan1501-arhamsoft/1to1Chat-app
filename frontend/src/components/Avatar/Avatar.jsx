import { getAvatarColor, getInitials } from "../../utils/avatar";

function Avatar({
  name = "",
  seed = "",
  size = "md",
  showStatus = false,
  isOnline = false,
}) {
  const initials = getInitials(name);
  const backgroundColor = getAvatarColor(seed || name);

  return (
    <div className="avatar-wrapper">
      <div
        className={`avatar-circle avatar-${size}`}
        style={{ backgroundColor }}
        aria-hidden="true"
      >
        {initials}
      </div>
      {showStatus && (
        <span
          className={`presence-dot ${isOnline ? "online" : "offline"}`}
          title={isOnline ? "Online" : "Offline"}
        />
      )}
    </div>
  );
}

export default Avatar;
