import { useCallback, useEffect, useRef, useState } from "react";

import { getMessages } from "../services/chat.service";
import { useChatContext } from "../../../context/ChatContext";
import { useSocket } from "../../../context/SocketContext";
import useAuth from "../../auth/hooks/useAuth";

const TYPING_DEBOUNCE_MS = 200;
const TYPING_INACTIVITY_MS = 2000;

const extractId = (entity) =>
  typeof entity === "object" && entity !== null
    ? entity.id || entity._id
    : entity;

function useChat() {
  const { selectedUser } = useChatContext();
  const { socket } = useSocket();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Typing indicator state scoped by senderId
  const [typingInfo, setTypingInfo] = useState(null);

  const selectedUserId = selectedUser?._id || selectedUser?.id;
  const isOtherTyping = Boolean(
    typingInfo &&
      selectedUserId &&
      Number(typingInfo.senderId) === Number(selectedUserId)
  );
  const typingUserName = isOtherTyping ? typingInfo.senderName : "";

  const isTypingRef = useRef(false);
  const typingDebounceRef = useRef(null);
  const typingInactivityRef = useRef(null);

  const clearTypingTimers = useCallback(() => {
    if (typingDebounceRef.current) {
      clearTimeout(typingDebounceRef.current);
      typingDebounceRef.current = null;
    }
    if (typingInactivityRef.current) {
      clearTimeout(typingInactivityRef.current);
      typingInactivityRef.current = null;
    }
  }, []);

  const emitTypingStop = useCallback(
    (targetUserId = null) => {
      clearTypingTimers();

      const receiverId =
        targetUserId ?? (selectedUser?._id || selectedUser?.id);

      if (isTypingRef.current && socket && receiverId) {
        socket.emit("typing:stop", { receiverId });
      }
      isTypingRef.current = false;
    },
    [clearTypingTimers, selectedUser, socket]
  );

  const emitTypingStart = useCallback(() => {
    const receiverId = selectedUser?._id || selectedUser?.id;
    if (!socket || !receiverId) return;

    // Reset inactivity timer on every keystroke
    if (typingInactivityRef.current) {
      clearTimeout(typingInactivityRef.current);
    }
    typingInactivityRef.current = setTimeout(() => {
      if (isTypingRef.current && socket && receiverId) {
        socket.emit("typing:stop", { receiverId });
        isTypingRef.current = false;
      }
      typingInactivityRef.current = null;
    }, TYPING_INACTIVITY_MS);

    // Avoid emitting duplicate typing:start events if already marked typing
    if (isTypingRef.current) {
      return;
    }

    if (typingDebounceRef.current) {
      clearTimeout(typingDebounceRef.current);
    }

    typingDebounceRef.current = setTimeout(() => {
      if (!isTypingRef.current && socket && receiverId) {
        socket.emit("typing:start", { receiverId });
        isTypingRef.current = true;
      }
      typingDebounceRef.current = null;
    }, TYPING_DEBOUNCE_MS);
  }, [selectedUser, socket]);

  const appendMessageUnique = useCallback((newMsg) => {
    if (!newMsg) return;
    const newId = newMsg.id || newMsg._id;
    setMessages((oldMessages) => {
      if (
        newId &&
        oldMessages.some((m) => Number(m.id || m._id) === Number(newId))
      ) {
        return oldMessages;
      }
      return [...oldMessages, newMsg];
    });
  }, []);

  const removeMessageLocally = useCallback((messageId) => {
    setMessages((oldMessages) =>
      oldMessages.filter((m) => Number(m.id || m._id) !== Number(messageId))
    );
  }, []);

  // Load messages when a user is selected
  useEffect(() => {
    if (!selectedUser) {
      return;
    }

    const loadMessages = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await getMessages(selectedUser._id || selectedUser.id, 1);

        setMessages(response.data);
        setHasMore(response.hasMore);
        setPage(1);
      } catch (err) {
        console.error(err);
        setError("Failed to load messages");
      } finally {
        setLoading(false);
      }
    };

    loadMessages();
  }, [selectedUser]);

  // Handle Socket.IO messages, typing, and deletions
  useEffect(() => {
    if (!socket || !selectedUser || !user) {
      return;
    }

    const currentUserId = Number(user._id || user.id);
    const selectedUserId = Number(selectedUser._id || selectedUser.id);

    const notifyOpenChat = () => {
      socket.emit("openChat", {
        userId: currentUserId,
        chatWith: selectedUserId,
      });
    };

    notifyOpenChat();

    const isForActiveConversation = (msg) => {
      const sId = Number(msg.senderId ?? extractId(msg.sender));
      const rId = Number(msg.receiverId ?? extractId(msg.receiver));
      return (
        (sId === currentUserId && rId === selectedUserId) ||
        (sId === selectedUserId && rId === currentUserId)
      );
    };

    // Receive a new message
    const receiveMessage = (response) => {
      const newMessage = response?.data;
      if (!newMessage || !isForActiveConversation(newMessage)) {
        return;
      }

      const sId = Number(newMessage.senderId ?? extractId(newMessage.sender));
      if (sId === selectedUserId) {
        setTypingInfo(null);
      }

      appendMessageUnique(newMessage);
    };

    // Message sent successfully
    const messageSent = (response) => {
      const newMessage = response?.data;
      if (!newMessage || !isForActiveConversation(newMessage)) {
        return;
      }

      appendMessageUnique(newMessage);
    };

    // Someone read my messages
    const messagesRead = ({ readerId }) => {
      if (Number(readerId) !== selectedUserId) {
        return;
      }

      setMessages((oldMessages) =>
        oldMessages.map((message) => {
          const senderId = Number(message.senderId ?? extractId(message.sender));
          const receiverId = Number(
            message.receiverId ?? extractId(message.receiver)
          );

          if (senderId === currentUserId && receiverId === selectedUserId) {
            return {
              ...message,
              status: "read",
            };
          }

          return message;
        })
      );
    };

    // Typing indicators
    const handleTypingStart = ({ senderId, senderName, receiverId }) => {
      if (
        Number(senderId) === selectedUserId &&
        Number(receiverId) === currentUserId
      ) {
        setTypingInfo({
          senderId: Number(senderId),
          senderName: senderName || selectedUser.name,
        });
      }
    };

    const handleTypingStop = ({ senderId, receiverId }) => {
      if (
        Number(senderId) === selectedUserId &&
        Number(receiverId) === currentUserId
      ) {
        setTypingInfo(null);
      }
    };

    // Real-time deletion events
    const handleDeletedForEveryone = ({ messageId }) => {
      removeMessageLocally(messageId);
    };

    const handleDeletedForMe = ({ messageId, userId }) => {
      if (Number(userId) === currentUserId) {
        removeMessageLocally(messageId);
      }
    };

    const handleDisconnect = () => {
      setTypingInfo(null);
      clearTypingTimers();
      isTypingRef.current = false;
    };

    socket.on("connect", notifyOpenChat);
    socket.on("disconnect", handleDisconnect);
    socket.on("receiveMessage", receiveMessage);
    socket.on("messageSent", messageSent);
    socket.on("messagesRead", messagesRead);
    socket.on("typing:start", handleTypingStart);
    socket.on("typing:stop", handleTypingStop);
    socket.on("message:deletedForEveryone", handleDeletedForEveryone);
    socket.on("message:deletedForMe", handleDeletedForMe);

    // Cleanup on conversation switch or unmount
    return () => {
      clearTypingTimers();
      if (isTypingRef.current) {
        socket.emit("typing:stop", { receiverId: selectedUserId });
        isTypingRef.current = false;
      }

      socket.emit("closeChat", currentUserId);

      socket.off("connect", notifyOpenChat);
      socket.off("disconnect", handleDisconnect);
      socket.off("receiveMessage", receiveMessage);
      socket.off("messageSent", messageSent);
      socket.off("messagesRead", messagesRead);
      socket.off("typing:start", handleTypingStart);
      socket.off("typing:stop", handleTypingStop);
      socket.off("message:deletedForEveryone", handleDeletedForEveryone);
      socket.off("message:deletedForMe", handleDeletedForMe);
    };
  }, [
    socket,
    selectedUser,
    user,
    appendMessageUnique,
    removeMessageLocally,
    clearTypingTimers,
  ]);

  const fetchMoreMessages = async () => {
    if (!selectedUser || !hasMore || loadingMore) {
      return;
    }

    try {
      setLoadingMore(true);

      const nextPage = page + 1;

      const response = await getMessages(
        selectedUser._id || selectedUser.id,
        nextPage
      );

      setMessages((oldMessages) => {
        const existingIds = new Set(
          oldMessages.map((m) => Number(m.id || m._id))
        );
        const olderUnique = (response.data || []).filter(
          (m) => !existingIds.has(Number(m.id || m._id))
        );
        return [...olderUnique, ...oldMessages];
      });

      setPage(nextPage);
      setHasMore(response.hasMore);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMore(false);
    }
  };

  return {
    messages: selectedUser ? messages : [],
    loading,
    error,
    setMessages,
    fetchMoreMessages,
    loadingMore,
    hasMore,
    isOtherTyping,
    typingUserName,
    emitTypingStart,
    emitTypingStop,
    appendMessageUnique,
    removeMessageLocally,
  };
}

export default useChat;
