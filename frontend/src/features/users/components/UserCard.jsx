import "../styles/UserCard.css";
import Avatar from "../../../components/Avatar/Avatar";
import { useSocket } from "../../../context/SocketContext";
import { useChatContext } from "../../../context/ChatContext";

function UserCard({ user }) {
  const { onlineUsers } = useSocket();
  const { selectedUser, setSelectedUser } = useChatContext();

  const userId = user._id || user.id;
  const selectedId = selectedUser?._id || selectedUser?.id;
  const isSelected = Boolean(
    selectedUser && Number(selectedId) === Number(userId)
  );

  // Check if this specific user is online
  const isOnline = onlineUsers?.some(
    (u) => Number(u.userId) === Number(userId)
  );

  return (
    <button
      type="button"
      className={`user-card ${isSelected ? "active" : ""}`}
      onClick={() => setSelectedUser(user)}
    >
      <Avatar
        name={user.name}
        seed={userId}
        size="md"
        showStatus
        isOnline={isOnline}
      />

      <div className="user-info">
        <div className="user-info-top">
          <h3>{user.name}</h3>
          <span className={`status-pill ${isOnline ? "online" : "offline"}`}>
            {isOnline ? "Online" : "Offline"}
          </span>
        </div>

        <p className="user-email">{user.email}</p>
      </div>
    </button>
  );
}

export default UserCard;
