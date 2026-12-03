import { useEffect, useState } from "react";
import {
  LogOut,
  Moon,
  Shield,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import UsersPage from "../../users/pages/UsersPage";
import ChatWindow from "../../chat/components/ChatWindow";
import Avatar from "../../../components/Avatar/Avatar";
import api from "../../../api/axios";
import useAuth from "../../auth/hooks/useAuth";
import "../styles/DashboardPage.css";
import { useChatContext } from "../../../context/ChatContext";

function DashboardPage() {
  const { selectedUser } = useChatContext();
  const { logout, user, login } = useAuth();

  // 2FA States
  const [is2FAEnabled, setIs2FAEnabled] = useState(
    user?.isTwoFactorEnabled || false
  );
  const [setupMode, setSetupMode] = useState(false);
  const [qrCodeData, setQrCodeData] = useState(null);
  const [setupToken, setSetupToken] = useState("");
  const [loading, setLoading] = useState(false);

  // UI-only States (Security modal & Theme preference)
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [theme, setTheme] = useState(
    () => localStorage.getItem("theme") || "light"
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleStartSetup = async () => {
    try {
      setLoading(true);
      const response = await api.post("/auth/2fa/generate", {
        email: user.email,
      });
      setQrCodeData(response.data.data);
      setSetupMode(true);
      // eslint-disable-next-line no-unused-vars
    } catch (error) {
      alert("Failed to start 2FA setup.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSetup = async () => {
    try {
      setLoading(true);
      const response = await api.post("/auth/2fa/verify-setup", {
        email: user.email,
        token: setupToken,
        secret: qrCodeData.secret,
      });

      setIs2FAEnabled(true);
      setSetupMode(false);
      setSetupToken("");
      alert(response.message);

      login(
        { ...user, isTwoFactorEnabled: true },
        localStorage.getItem("token")
      );
    } catch (error) {
      alert(error.response?.data?.message || "Invalid code. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDisable2FA = async () => {
    if (
      !window.confirm(
        "Are you sure you want to disable Two-Factor Authentication?"
      )
    )
      return;

    try {
      setLoading(true);
      await api.put("/auth/2fa/disable", { email: user.email });
      setIs2FAEnabled(false);
      alert("Authenticator disabled.");

      login(
        { ...user, isTwoFactorEnabled: false },
        localStorage.getItem("token")
      );
      // eslint-disable-next-line no-unused-vars
    } catch (error) {
      alert("Failed to disable 2FA.");
    } finally {
      setLoading(false);
    }
  };

  const isChatActive = !!selectedUser;

  return (
    <div className={`dashboard ${isChatActive ? "show-chat" : ""}`}>
      <aside className="users-section">
        <div className="users-header">
          <div className="users-header-top">
            <div className="current-user-profile">
              <Avatar
                name={user?.name}
                seed={user?._id || user?.id}
                size="md"
                showStatus
                isOnline
              />
              <div className="current-user-meta">
                <h2>{user?.name}</h2>
                <span className="current-user-status">
                  {user?.email || "Active now"}
                </span>
              </div>
            </div>

            <div className="sidebar-header-actions">
              <button
                type="button"
                className={`icon-action-btn ${
                  is2FAEnabled ? "security-active" : ""
                }`}
                onClick={() => setShowSecurityModal(true)}
                title={
                  is2FAEnabled
                    ? "Two-Factor Auth Enabled"
                    : "Security & 2FA Settings"
                }
                aria-label="Security & 2FA Settings"
              >
                {is2FAEnabled ? (
                  <ShieldCheck size={18} />
                ) : (
                  <Shield size={18} />
                )}
              </button>

              <button
                type="button"
                className="icon-action-btn"
                onClick={toggleTheme}
                title={
                  theme === "dark"
                    ? "Switch to Light Mode"
                    : "Switch to Dark Mode"
                }
                aria-label="Toggle color theme"
              >
                {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
              </button>

              <button
                type="button"
                className="logout-button"
                onClick={logout}
                title="Logout"
                aria-label="Logout"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </div>

        <UsersPage />
      </aside>

      <main className="chat-section">
        <ChatWindow key={selectedUser?._id || selectedUser?.id || "no-chat"} />
      </main>

      {showSecurityModal && (
        <div
          className="security-modal-backdrop"
          onClick={() => !loading && setShowSecurityModal(false)}
        >
          <div
            className="security-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="security-modal-title"
          >
            <div className="security-modal-header">
              <div className="security-modal-title-group">
                <div
                  className={`security-badge-icon ${
                    is2FAEnabled ? "enabled" : ""
                  }`}
                >
                  {is2FAEnabled ? (
                    <ShieldCheck size={20} />
                  ) : (
                    <Shield size={20} />
                  )}
                </div>
                <div>
                  <h3 id="security-modal-title">Two-Factor Authentication</h3>
                  <p>
                    {is2FAEnabled
                      ? "Your account is protected with an authenticator app."
                      : "Add an extra layer of security to your account."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowSecurityModal(false)}
                disabled={loading}
                aria-label="Close security settings"
              >
                <X size={18} />
              </button>
            </div>

            <div className="two-factor-manage">
              <div className="two-factor-status-row">
                <span className="two-factor-status-label">Status</span>
                <span
                  className={`two-factor-pill ${
                    is2FAEnabled ? "enabled" : "disabled"
                  }`}
                >
                  {is2FAEnabled ? "Enabled" : "Disabled"}
                </span>
              </div>

              {!is2FAEnabled && !setupMode && (
                <button
                  type="button"
                  className="btn-enable-2fa"
                  onClick={handleStartSetup}
                  disabled={loading}
                >
                  {loading ? "Generating QR Code..." : "Enable Authenticator App"}
                </button>
              )}

              {is2FAEnabled && (
                <button
                  type="button"
                  className="btn-disable-2fa"
                  onClick={handleDisable2FA}
                  disabled={loading}
                >
                  {loading ? "Disabling..." : "Disable Authenticator App"}
                </button>
              )}

              {setupMode && qrCodeData && (
                <div className="qr-setup-container">
                  <h4>Setup Authenticator</h4>
                  <p className="qr-instruction-text">
                    1. Scan this QR code with Google Authenticator or Authy.
                  </p>
                  <div className="qr-image-frame">
                    <img
                      src={qrCodeData.qrCodeUrl}
                      alt="QR Code"
                      className="qr-image"
                    />
                  </div>
                  <p className="qr-instruction-text qr-manual-secret">
                    Or enter manually: <code>{qrCodeData.secret}</code>
                  </p>

                  <p className="qr-instruction-text">
                    2. Enter the 6-digit code from the app:
                  </p>
                  <div className="qr-action-row">
                    <input
                      type="text"
                      maxLength="6"
                      value={setupToken}
                      onChange={(e) => setSetupToken(e.target.value)}
                      placeholder="000000"
                      className="qr-input"
                    />
                    <button
                      type="button"
                      className="btn-confirm"
                      onClick={handleConfirmSetup}
                      disabled={loading || setupToken.length < 6}
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      className="btn-cancel"
                      onClick={() => setSetupMode(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default DashboardPage;
