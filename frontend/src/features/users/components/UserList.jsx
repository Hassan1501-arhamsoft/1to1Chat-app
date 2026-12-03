import { Users } from "lucide-react";
import UserCard from "./UserCard";
import "../styles/UserList.css";

function UserList({ users, loading = false, error = "" }) {
  if (loading && (!users || users.length === 0)) {
    return (
      <div className="user-list" aria-busy="true" aria-label="Loading users">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="user-card-skeleton">
            <div className="skeleton-block skeleton-avatar" />
            <div className="skeleton-lines">
              <div className="skeleton-block skeleton-name" />
              <div className="skeleton-block skeleton-email" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="user-list-state error">
        <p>{error}</p>
      </div>
    );
  }

  if (!users || users.length === 0) {
    return (
      <div className="user-list-state empty">
        <div className="user-list-empty-icon">
          <Users size={22} />
        </div>
        <p className="user-list-empty-title">No users found</p>
        <span className="user-list-empty-subtitle">
          Try searching with a different name.
        </span>
      </div>
    );
  }

  return (
    <div className="user-list">
      {users.map((user) => (
        <UserCard key={user._id || user.id} user={user} />
      ))}
    </div>
  );
}

export default UserList;
