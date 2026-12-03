import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ImagePlus,
  Loader2,
  MessageSquare,
  MoreVertical,
  Phone,
  SendHorizontal,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useChatContext } from "../../../context/ChatContext";
import { useSocket } from "../../../context/SocketContext";
import useAuth from "../../auth/hooks/useAuth";
import useChat from "../hooks/useChat";
import {
  deleteMessageForEveryone,
  deleteMessageForMe,
  uploadImageMessage,
} from "../services/chat.service";
import "../styles/ChatWindow.css";
import useCall from "../../call/hooks/useCall";
import Avatar from "../../../components/Avatar/Avatar";
import formatTime, {
  formatDateSeparator,
  isDifferentCalendarDay,
} from "../../../utils/dateFormat";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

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
    isOtherTyping,
    typingUserName,
    emitTypingStart,
    emitTypingStop,
    appendMessageUnique,
    removeMessageLocally,
  } = useChat();

  const [message, setMessage] = useState("");

  // Image sharing states
  const [selectedImageFile, setSelectedImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [actionError, setActionError] = useState("");
  const [lightboxImage, setLightboxImage] = useState(null);

  // Message deletion states
  const [openMenuMessageId, setOpenMenuMessageId] = useState(null);
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState(null);
  const [deletingMessageId, setDeletingMessageId] = useState(null);

  const containerRef = useRef(null);
  const previousScrollHeightRef = useRef(0);
  const lastMessageIdRef = useRef(null);
  const isInitialLoadRef = useRef(true);
  const fileInputRef = useRef(null);

  // Revoke object URL when preview changes or unmounts
  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  // Close dropdown menu or modals on Escape / outside click
  useEffect(() => {
    const handleDocClick = (e) => {
      if (!e.target.closest(".message-menu-wrapper")) {
        setOpenMenuMessageId(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setOpenMenuMessageId(null);
        setLightboxImage(null);
        if (!deletingMessageId) {
          setConfirmDeleteMsg(null);
        }
      }
    };

    document.addEventListener("mousedown", handleDocClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleDocClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [deletingMessageId]);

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
      const heightDifference =
        newScrollHeight - previousScrollHeightRef.current;
      container.scrollTop = heightDifference;
    });
  };

  // Scroll to bottom on initial load, new incoming/sent messages, or typing indicator
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const latestMsg = messages[messages.length - 1];
    const latestId = latestMsg ? latestMsg.id || latestMsg._id : null;

    if (isInitialLoadRef.current && messages.length > 0) {
      container.scrollTop = container.scrollHeight;
      isInitialLoadRef.current = false;
      lastMessageIdRef.current = latestId;
      return;
    }

    if (latestId && latestId !== lastMessageIdRef.current) {
      container.scrollTop = container.scrollHeight;
      lastMessageIdRef.current = latestId;
    } else if (isOtherTyping) {
      const distanceFromBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight;
      if (distanceFromBottom < 140) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [messages, isOtherTyping]);

  // ==============================
  // Image selection handlers
  // ==============================
  const clearSelectedImage = () => {
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setSelectedImageFile(null);
    setImagePreviewUrl("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setActionError("");

    if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setActionError(
        "Unsupported image format. Please choose a JPEG, JPG, PNG, or WebP image."
      );
      e.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setActionError("Image size must be 5 MB or less.");
      e.target.value = "";
      return;
    }

    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }

    setSelectedImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
  };

  // ==============================
  // Input change & typing events
  // ==============================
  const handleInputChange = (e) => {
    const value = e.target.value;
    setMessage(value);
    if (actionError) setActionError("");

    if (value.trim()) {
      emitTypingStart();
    } else {
      emitTypingStop();
    }
  };

  // ==============================
  // Send message (text or image)
  // ==============================
  const handleSendMessage = async () => {
    if (uploadingImage) return;

    const senderId = user?.id || user?._id;
    const receiverId = selectedUser?.id || selectedUser?._id;

    if (!senderId || !receiverId) {
      console.error("Sender or receiver ID is missing");
      return;
    }

    if (selectedImageFile) {
      try {
        setUploadingImage(true);
        setActionError("");
        emitTypingStop(receiverId);

        const response = await uploadImageMessage({
          receiverId,
          file: selectedImageFile,
          message: message.trim(),
        });

        if (response?.data) {
          appendMessageUnique(response.data);
        }

        clearSelectedImage();
        setMessage("");
      } catch (err) {
        setActionError(
          err.response?.data?.message ||
            "Failed to upload image. Please try again."
        );
      } finally {
        setUploadingImage(false);
      }
      return;
    }

    if (!message.trim()) return;

    emitTypingStop(receiverId);

    sendSocketMessage({
      sender: senderId,
      receiver: receiverId,
      message: message.trim(),
    });

    setMessage("");
  };

  // ==============================
  // Deletion handlers
  // ==============================
  const handleDeleteForMe = async (msg) => {
    const msgId = msg.id || msg._id;
    if (!msgId) return;

    try {
      setDeletingMessageId(msgId);
      setOpenMenuMessageId(null);
      setActionError("");
      await deleteMessageForMe(msgId);
      removeMessageLocally(msgId);
    } catch (err) {
      setActionError(
        err.response?.data?.message || "Failed to delete message."
      );
    } finally {
      setDeletingMessageId(null);
    }
  };

  const handleConfirmDeleteForEveryone = async () => {
    if (!confirmDeleteMsg) return;
    const msgId = confirmDeleteMsg.id || confirmDeleteMsg._id;

    try {
      setDeletingMessageId(msgId);
      setActionError("");
      await deleteMessageForEveryone(msgId);
      removeMessageLocally(msgId);
      setConfirmDeleteMsg(null);
    } catch (err) {
      setActionError(
        err.response?.data?.message ||
          "Failed to delete message for everyone."
      );
    } finally {
      setDeletingMessageId(null);
    }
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
    (u) => Number(u.userId) === Number(selectedUserId)
  );
  const canSend = Boolean(message.trim() || selectedImageFile) && !uploadingImage;

  return (
    <div className="chat-window">
      {/* Chat Header */}
      <header className="chat-header">
        <div className="chat-header-user">
          <button
            type="button"
            className="mobile-back-btn"
            onClick={() => {
              emitTypingStop(selectedUserId);
              setSelectedUser(null);
            }}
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
              {isOtherTyping ? (
                <span className="header-typing-text">typing...</span>
              ) : (
                <span
                  className={`header-presence-text ${
                    isSelectedOnline ? "online" : "offline"
                  }`}
                >
                  {isSelectedOnline ? "Online" : "Offline"}
                </span>
              )}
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
          const msgId = msg.id || msg._id || index;
          const senderId =
            typeof msg.sender === "object"
              ? msg.sender?.id || msg.sender?._id
              : msg.senderId || msg.sender;

          const currentUserId = user?.id || user?._id;
          const isMyMessage = Number(senderId) === Number(currentUserId);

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
            showDateSeparator || Number(prevSenderId) !== Number(senderId);

          const isImageMessage = msg.type === "image" && msg.imageUrl;
          const isMenuOpen = openMenuMessageId === msgId;

          return (
            <Fragment key={msgId}>
              {showDateSeparator && (
                <div className="date-separator">
                  <span>{formatDateSeparator(msg.createdAt)}</span>
                </div>
              )}

              <div
                className={`message-row ${
                  isMyMessage ? "mine" : "theirs"
                } ${isClusterStart ? "cluster-start" : "cluster-cont"}`}
              >
                <div
                  className={`message ${
                    isMyMessage ? "my-message" : "received-message"
                  } ${isImageMessage ? "has-image" : ""}`}
                >
                  {!isMyMessage && isClusterStart && (
                    <strong className="message-sender-name">
                      {msg.sender?.name || selectedUser.name}
                    </strong>
                  )}

                  {isImageMessage && (
                    <button
                      type="button"
                      className="message-image-btn"
                      onClick={() =>
                        setLightboxImage({
                          url: msg.imageUrl,
                          caption: msg.message,
                        })
                      }
                      aria-label="Open image preview"
                    >
                      <img
                        src={msg.imageUrl}
                        alt={msg.message || "Shared image"}
                        className="message-image"
                        loading="lazy"
                      />
                    </button>
                  )}

                  <div className="message-content">
                    {msg.message && <p>{msg.message}</p>}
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

                {/* Three-dot Delete Menu */}
                {Boolean(msg.id || msg._id) && (
                  <div className="message-menu-wrapper">
                    <button
                      type="button"
                      className={`message-menu-trigger ${
                        isMenuOpen ? "open" : ""
                      }`}
                      onClick={() =>
                        setOpenMenuMessageId(isMenuOpen ? null : msgId)
                      }
                      disabled={deletingMessageId === msgId}
                      aria-label="Message options"
                      aria-expanded={isMenuOpen}
                    >
                      <MoreVertical size={15} />
                    </button>

                    {isMenuOpen && (
                      <div
                        className={`message-dropdown ${
                          isMyMessage ? "align-right" : "align-left"
                        }`}
                        role="menu"
                      >
                        <button
                          type="button"
                          className="message-dropdown-item"
                          role="menuitem"
                          onClick={() => handleDeleteForMe(msg)}
                        >
                          <Trash2 size={14} />
                          <span>Delete for me</span>
                        </button>

                        {isMyMessage && (
                          <button
                            type="button"
                            className="message-dropdown-item danger"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuMessageId(null);
                              setConfirmDeleteMsg(msg);
                            }}
                          >
                            <Trash2 size={14} />
                            <span>Delete for everyone</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}

        {/* Real-time Typing Indicator */}
        {isOtherTyping && (
          <div className="typing-indicator-row" aria-live="polite">
            <div className="typing-bubble">
              <div className="typing-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <span className="typing-label">
                {typingUserName || selectedUser.name} is typing...
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Message Input */}
      <div className="chat-input-wrapper">
        {actionError && (
          <div className="composer-error-banner" role="alert">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError("")}
              aria-label="Dismiss error"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {imagePreviewUrl && selectedImageFile && (
          <div className="image-preview-bar">
            <div className="image-preview-thumb-wrap">
              <img
                src={imagePreviewUrl}
                alt="Selected preview"
                className="image-preview-thumb"
              />
            </div>
            <div className="image-preview-info">
              <span className="image-preview-name">
                {selectedImageFile.name}
              </span>
              <span className="image-preview-size">
                {(selectedImageFile.size / (1024 * 1024)).toFixed(2)} MB
              </span>
            </div>
            <button
              type="button"
              className="image-preview-cancel"
              onClick={clearSelectedImage}
              disabled={uploadingImage}
              aria-label="Remove selected image"
              title="Remove image"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="chat-input">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp"
            className="hidden-file-input"
            onChange={handleImageSelect}
            aria-label="Choose image to attach"
          />

          <button
            type="button"
            className="attach-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingImage}
            aria-label="Attach image"
            title="Share image (JPEG, PNG, WebP up to 5 MB)"
          >
            <ImagePlus size={19} />
          </button>

          <input
            type="text"
            placeholder={
              selectedImageFile
                ? "Add a caption (optional)..."
                : `Message ${selectedUser.name}...`
            }
            value={message}
            onChange={handleInputChange}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleSendMessage();
              }
            }}
            disabled={uploadingImage}
            aria-label="Message input"
          />

          <button
            type="button"
            className="send-btn"
            onClick={handleSendMessage}
            disabled={!canSend}
            aria-label="Send message"
            title={uploadingImage ? "Uploading..." : "Send message"}
          >
            {uploadingImage ? (
              <Loader2 size={18} className="spin-icon" />
            ) : (
              <SendHorizontal size={18} />
            )}
          </button>
        </div>
      </div>

      {/* Image Lightbox Modal */}
      {lightboxImage && (
        <div
          className="lightbox-overlay"
          onClick={() => setLightboxImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
        >
          <button
            type="button"
            className="lightbox-close-btn"
            onClick={() => setLightboxImage(null)}
            aria-label="Close image preview"
          >
            <X size={22} />
          </button>
          <div
            className="lightbox-content"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxImage.url}
              alt={lightboxImage.caption || "Full size preview"}
              className="lightbox-image"
            />
            {lightboxImage.caption && (
              <p className="lightbox-caption">{lightboxImage.caption}</p>
            )}
          </div>
        </div>
      )}

      {/* Delete for Everyone Confirmation Dialog */}
      {confirmDeleteMsg && (
        <div
          className="confirm-modal-backdrop"
          onClick={() => !deletingMessageId && setConfirmDeleteMsg(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div
            className="confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="delete-confirm-title">Delete message for everyone?</h3>
            <p>
              This message will be permanently removed for both you and{" "}
              {selectedUser.name}.
            </p>
            <div className="confirm-modal-actions">
              <button
                type="button"
                className="confirm-cancel-btn"
                onClick={() => setConfirmDeleteMsg(null)}
                disabled={Boolean(deletingMessageId)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="confirm-delete-btn"
                onClick={handleConfirmDeleteForEveryone}
                disabled={Boolean(deletingMessageId)}
              >
                {deletingMessageId ? "Deleting..." : "Delete for everyone"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ChatWindow;
