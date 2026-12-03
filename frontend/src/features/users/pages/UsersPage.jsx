import SearchBar from "../components/SearchBar";
import UserList from "../components/UserList";
import useUsers from "../hooks/useUsers";
import "../styles/UsersPage.css";

function UsersPage() {
  const { users, loading, error, handleSearch } = useUsers();

  return (
    <div className="users-page">
      <div className="users-container">
        <div className="users-section-header">
          <h3 className="users-title">Messages</h3>
          <span className="users-count-badge">{users.length}</span>
        </div>

        <div className="users-search">
          <SearchBar onSearch={handleSearch} />
        </div>

        <div className="users-list">
          <UserList users={users} loading={loading} error={error} />
        </div>
      </div>
    </div>
  );
}

export default UsersPage;
