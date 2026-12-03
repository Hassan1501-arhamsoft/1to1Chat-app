import { Fragment, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Loader2,
  MessageSquare,
  Phone,
  SendHorizontal,
  Video,
} from "lucide-react";
import { useChatContext } from "../../../context/ChatContext";
import { useSocket } from "../../../context/SocketContext";
import useAuth from "../../auth/hooks/useAuth";
import useChat from "../hooks/useChat";
import "../styles/ChatWindow.css";
import useCall from "../../call/hooks/useCall";
import Avatar from "../../../components/Avatar/Avatar";
import formatTime, {
  formatDateSeparator,
  isDifferentCalendarDay,
} from "../../../utils/dateFormat";

function ChatWindow() {
  const { user } = useAuth();
  const { onlineUsers } = useSocket();
  const { startCall, callStatus } = useCall();
  const { selectedUser, setSelectedUser, sendSocketMessage } = useChatContext();

  const {
    messages,
    loading,
    error,
    fetchMoreMessages,
    loadingMore,
    hasMore,
  } = useChat();

  const [message, setMessage] = useState("");

  const containerRef = useRef(null);
  const previousScrollHeightRef = useRef(0);

  // ==============================
  // Load older messages
  // ==============================
  const handleScroll = async () => {
    const container = containerRef.current;

    if (!container) return;

    const reachedTop = container.scrollTop === 0;

    if (!reachedTop || !hasMore || loadingMore) {
      return;
    }

    previousScrollHeightRef.current = container.scrollHeight;

    await fetchMoreMessages();

    requestAnimationFrame(() => {
      const newScrollHeight = container.scrollHeight;
      const heightDifference = newScrollHeight - previousScrollHeightRef.current;
      container.scrollTop = heightDifference;
    });
  };

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages]);

  // ==============================
  // Send message
  // ==============================
  const handleSendMessage = () => {
    if (!message.trim()) return;

    const senderId = user?.id || user?._id;
    const receiverId = selectedUser?.id || selectedUser?._id;

    if (!senderId || !receiverId) {
      console.error("Sender or receiver ID is missing");
      return;
    }

    sendSocketMessage({
      sender: senderId,
      receiver: receiverId,
      message: message.trim(),
    });

    setMessage("");
  };

  // ==============================
  // No user selected
  // ==============================
  if (!selectedUser) {
    return (
      <div className="chat-window empty-chat">
        <div className="empty-chat-card">
          <div className="empty-chat-icon">
            <MessageSquare size={32} />
          </div>
          <h2>Select a conversation</h2>
          <p>
            Choose someone from your contacts list to start messaging or place a
            call.
          </p>
        </div>
      </div>
    );
  }

  const selectedUserId = selectedUser.id || selectedUser._id;
  const isSelectedOnline = onlineUsers?.some(
    (u) => u.userId === selectedUserId
  );

  return (
    <div className="chat-window">
      {/* Chat Header */}
      <header className="chat-header">
        <div className="chat-header-user">
          <button
            type="button"
            className="mobile-back-btn"
            onClick={() => setSelectedUser(null)}
            aria-label="Back to conversations"
          >
            <ArrowLeft size={18} />
          </button>

          <Avatar
            name={selectedUser.name}
            seed={selectedUserId}
            size="md"
            showStatus
            isOnline={isSelectedOnline}
          />

          <div className="chat-header-meta">
            <h2>{selectedUser.name}</h2>
            <p className="chat-header-subtitle">
              <span
                className={`header-presence-text ${
                  isSelectedOnline ? "online" : "offline"
                }`}
              >
                {isSelectedOnline ? "Online" : "Offline"}
              </span>
              {selectedUser.email && (
                <>
                  <span className="header-dot" aria-hidden="true">
                    •
                  </span>
                  <span className="header-email">{selectedUser.email}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="chat-calling-btn">
          <button
            type="button"
            onClick={() => startCall(selectedUserId, selectedUser.name)}
            disabled={callStatus !== "idle"}
            title="Voice Call"
            aria-label="Start voice call"
          >
            <Phone size={18} />
          </button>
          <button
            type="button"
            onClick={() =>
              startCall(selectedUserId, selectedUser.name, "video")
            }
            disabled={callStatus !== "idle"}
            title="Video Call"
            aria-label="Start video call"
          >
            <Video size={18} />
          </button>
        </div>
      </header>

      {/* Messages */}
      <div
        className="chat-messages"
        ref={containerRef}
        onScroll={handleScroll}
      >
        {loading && (
          <div className="chat-loading-skeletons" aria-busy="true">
            <div className="msg-skeleton left" />
            <div className="msg-skeleton right" />
            <div className="msg-skeleton left short" />
            <div className="msg-skeleton right" />
          </div>
        )}

        {loadingMore && (
          <div className="loading-more-pill">
            <Loader2 size={14} className="spin-icon" />
            <span>Loading older messages...</span>
          </div>
        )}

        {error && <div className="chat-error-banner">{error}</div>}

        {!loading && !loadingMore && !error && messages.length === 0 && (
          <div className="empty-conversation-state">
            <Avatar
              name={selectedUser.name}
              seed={selectedUserId}
              size="lg"
              showStatus
              isOnline={isSelectedOnline}
            />
            <h3>Say hello to {selectedUser.name}</h3>
            <p>No messages yet. Start the conversation below!</p>
          </div>
        )}

        {messages.map((msg, index) => {
          const senderId =
            typeof msg.sender === "object"
              ? msg.sender?.id || msg.sender?._id
              : msg.senderId || msg.sender;

          const currentUserId = user?.id || user?._id;
          const isMyMessage = senderId === currentUserId;

          const prevMsg = index > 0 ? messages[index - 1] : null;
          const prevSenderId = prevMsg
            ? typeof prevMsg.sender === "object"
              ? prevMsg.sender?.id || prevMsg.sender?._id
              : prevMsg.senderId || prevMsg.sender
            : null;

          const showDateSeparator =
            msg.createdAt &&
            (index === 0 ||
              isDifferentCalendarDay(prevMsg?.createdAt, msg.createdAt));

          const isClusterStart =
            showDateSeparator || prevSenderId !== senderId;

          return (
            <Fragment key={msg.id || msg._id || index}>
              {showDateSeparator && (
                <div className="date-separator">
                  <span>{formatDateSeparator(msg.createdAt)}</span>
                </div>
              )}

              <div
                className={`message ${
                  isMyMessage ? "my-message" : "received-message"
                } ${isClusterStart ? "cluster-start" : "cluster-cont"}`}
              >
                {!isMyMessage && isClusterStart && (
                  <strong className="message-sender-name">
                    {msg.sender?.name || selectedUser.name}
                  </strong>
                )}

                <div className="message-content">
                  <p>{msg.message}</p>
                  <div className="message-meta">
                    <span className="date-format">
                      {formatTime(msg.createdAt)}
                    </span>

                    {isMyMessage && (
                      <span
                        className={`message-status ${msg.status || "sent"}`}
                        title={msg.status || "sent"}
                        aria-label={`Message ${msg.status || "sent"}`}
                      >
                        {msg.status === "sent" && <Check size={14} />}
                        {(msg.status === "delivered" ||
                          msg.status === "read") && <CheckCheck size={14} />}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </Fragment>
          );
        })}
      </div>

      {/* Message Input */}
      <div className="chat-input-wrapper">
        <div className="chat-input">
          <input
            type="text"
            placeholder={`Message ${selectedUser.name}...`}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleSendMessage();
              }
            }}
            aria-label="Message input"
          />

          <button
            type="button"
            className="send-btn"
            onClick={handleSendMessage}
            disabled={!message.trim()}
            aria-label="Send message"
            title="Send message"
          >
            <SendHorizontal size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default ChatWindow;
