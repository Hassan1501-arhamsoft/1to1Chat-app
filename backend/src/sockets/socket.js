import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import User from "../models/user.model.js";
import {
  createMessage,
  markMessagesAsRead,
} from "../services/message.service.js";

let ioInstance = null;
let onlineUsers = [];
let activeChats = [];
// Maps senderId -> receiverId for currently active typing indicator
const activeTypers = new Map();

const findOnlineUser = (userId) =>
  onlineUsers.find((user) => Number(user.userId) === Number(userId));

const clearTypingForUser = (senderId, specificReceiverId = null) => {
  const normalizedSenderId = Number(senderId);
  const currentTargetId = activeTypers.get(normalizedSenderId);

  if (!currentTargetId) return;

  if (
    specificReceiverId !== null &&
    Number(currentTargetId) !== Number(specificReceiverId)
  ) {
    return;
  }

  activeTypers.delete(normalizedSenderId);

  const targetUser = findOnlineUser(currentTargetId);
  if (targetUser && ioInstance) {
    ioInstance.to(targetUser.socketId).emit("typing:stop", {
      senderId: normalizedSenderId,
      receiverId: currentTargetId,
    });
  }
};

export const getMessageStatusForReceiver = (senderId, receiverId) => {
  const receiverUser = findOnlineUser(receiverId);
  if (!receiverUser) return "sent";

  const receiverActiveChat = activeChats.find(
    (chat) =>
      Number(chat.userId) === Number(receiverId) &&
      Number(chat.chatWith) === Number(senderId)
  );

  return receiverActiveChat ? "read" : "delivered";
};

export const emitNewMessageToParticipants = (newMessage) => {
  if (!ioInstance || !newMessage) return;

  const senderId = Number(newMessage.senderId);
  const receiverId = Number(newMessage.receiverId);

  clearTypingForUser(senderId, receiverId);

  const receiverUser = findOnlineUser(receiverId);
  if (receiverUser) {
    ioInstance.to(receiverUser.socketId).emit("receiveMessage", {
      success: true,
      data: newMessage,
    });
  }
};

export const emitMessageDeletedForEveryone = ({
  messageId,
  senderId,
  receiverId,
  deletedAt,
}) => {
  if (!ioInstance) return;

  const payload = {
    messageId,
    senderId,
    receiverId,
    deletedAt,
  };

  const senderUser = findOnlineUser(senderId);
  if (senderUser) {
    ioInstance.to(senderUser.socketId).emit("message:deletedForEveryone", payload);
  }

  const receiverUser = findOnlineUser(receiverId);
  if (receiverUser) {
    ioInstance
      .to(receiverUser.socketId)
      .emit("message:deletedForEveryone", payload);
  }
};

export const emitMessageDeletedForMe = ({ messageId, userId }) => {
  if (!ioInstance) return;

  const targetUser = findOnlineUser(userId);
  if (targetUser) {
    ioInstance.to(targetUser.socketId).emit("message:deletedForMe", {
      messageId,
      userId,
    });
  }
};

export const initializeSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || "http://localhost:5173",
      methods: ["GET", "POST"],
    },
  });

  ioInstance = io;

  // Authenticate socket connections via JWT
  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const bearerToken =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.split(" ")[1]
          : null;
      const token = socket.handshake.auth?.token || bearerToken;

      if (!token) {
        return next(new Error("Authentication token missing."));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findByPk(decoded.userId || decoded.id, {
        attributes: ["id", "name"],
      });

      if (!user) {
        return next(new Error("Authenticated user not found."));
      }

      socket.userId = Number(user.id);
      socket.userName = user.name;
      next();
    } catch (error) {
      next(new Error("Invalid or expired socket token."));
    }
  });

  io.on("connection", (socket) => {
    const authenticatedUserId = Number(socket.userId);
    console.log("🟢 New Socket Connection:", socket.id, "User:", authenticatedUserId);

    // =================================
    //* User comes online
    // =================================
    socket.on("addNewUser", (userId) => {
      const resolvedUserId = authenticatedUserId || Number(userId);

      onlineUsers = onlineUsers.filter(
        (user) => Number(user.userId) !== resolvedUserId
      );

      onlineUsers.push({
        userId: resolvedUserId,
        socketId: socket.id,
      });

      io.emit("getOnlineUsers", onlineUsers);
    });

    // =================================
    //* User opens a chat
    // =================================
    socket.on("openChat", async ({ userId, chatWith }) => {
      try {
        const resolvedUserId = authenticatedUserId || Number(userId);
        const targetChatWith = Number(chatWith);

        if (!Number.isInteger(targetChatWith) || targetChatWith <= 0) {
          return;
        }

        const previousChat = activeChats.find(
          (chat) => Number(chat.userId) === resolvedUserId
        );
        if (previousChat && Number(previousChat.chatWith) !== targetChatWith) {
          clearTypingForUser(resolvedUserId, previousChat.chatWith);
        }

        activeChats = activeChats.filter(
          (chat) => Number(chat.userId) !== resolvedUserId
        );

        activeChats.push({
          userId: resolvedUserId,
          chatWith: targetChatWith,
        });

        await markMessagesAsRead(targetChatWith, resolvedUserId);

        const senderUser = findOnlineUser(targetChatWith);

        if (senderUser) {
          io.to(senderUser.socketId).emit("messagesRead", {
            readerId: resolvedUserId,
          });
        }
      } catch (error) {
        console.error("Open Chat Error:", error);
      }
    });

    // =================================
    //* User closes chat
    // =================================
    socket.on("closeChat", (userId) => {
      const resolvedUserId = authenticatedUserId || Number(userId);
      clearTypingForUser(resolvedUserId);

      activeChats = activeChats.filter(
        (chat) => Number(chat.userId) !== resolvedUserId
      );
    });

    // =================================
    //* Typing Indicator Events
    // =================================
    socket.on("typing:start", async ({ receiverId }) => {
      try {
        const senderId = authenticatedUserId;
        const targetReceiverId = Number(receiverId);

        if (
          !senderId ||
          !Number.isInteger(targetReceiverId) ||
          targetReceiverId <= 0 ||
          senderId === targetReceiverId
        ) {
          return;
        }

        // Validate the sender actually has this conversation open
        const hasOpenConversation = activeChats.some(
          (chat) =>
            Number(chat.userId) === senderId &&
            Number(chat.chatWith) === targetReceiverId
        );
        if (!hasOpenConversation) {
          return;
        }

        // Verify recipient exists
        const recipientExists = await User.findByPk(targetReceiverId, {
          attributes: ["id"],
        });
        if (!recipientExists) {
          return;
        }

        // Prevent duplicate typing:start events for same conversation
        const previousTarget = activeTypers.get(senderId);
        if (previousTarget === targetReceiverId) {
          return;
        }

        if (previousTarget && previousTarget !== targetReceiverId) {
          clearTypingForUser(senderId, previousTarget);
        }

        activeTypers.set(senderId, targetReceiverId);

        const receiverUser = findOnlineUser(targetReceiverId);
        if (receiverUser) {
          io.to(receiverUser.socketId).emit("typing:start", {
            senderId,
            senderName: socket.userName,
            receiverId: targetReceiverId,
          });
        }
      } catch (error) {
        console.error("Typing Start Error:", error);
      }
    });

    socket.on("typing:stop", ({ receiverId }) => {
      const senderId = authenticatedUserId;
      const targetReceiverId = Number(receiverId);

      if (!senderId || !Number.isInteger(targetReceiverId) || targetReceiverId <= 0) {
        return;
      }

      clearTypingForUser(senderId, targetReceiverId);
    });

    // =================================
    //* Send 1-on-1 Message
    // =================================
    socket.on("sendMessage", async (data) => {
      try {
        const sender = authenticatedUserId || Number(data?.sender);
        const receiver = Number(data?.receiver);
        const message = typeof data?.message === "string" ? data.message.trim() : "";

        if (!sender || !Number.isInteger(receiver) || receiver <= 0 || !message) {
          return;
        }

        clearTypingForUser(sender, receiver);

        const messageStatus = getMessageStatusForReceiver(sender, receiver);

        const newMessage = await createMessage(
          sender,
          receiver,
          message,
          messageStatus
        );

        const receiverUser = findOnlineUser(receiver);
        if (receiverUser) {
          io.to(receiverUser.socketId).emit("receiveMessage", {
            success: true,
            data: newMessage,
          });
        }

        socket.emit("messageSent", {
          success: true,
          data: newMessage,
        });
      } catch (error) {
        console.error("Socket Send Message Error:", error);
      }
    });

    // ==================================================
    //!                 AUDIO / VIDEO CALLING
    // ==================================================
    socket.on(
      "callUser",
      ({ callerId, receiverId, callerName, offer, callType }) => {
        const resolvedCallerId = authenticatedUserId || Number(callerId);
        const receiverUser = findOnlineUser(receiverId);

        if (!receiverUser) {
          socket.emit("callFailed", {
            message: "User is offline",
          });
          return;
        }

        io.to(receiverUser.socketId).emit("incomingCall", {
          callerId: resolvedCallerId,
          callerName: socket.userName || callerName,
          offer,
          callType,
        });
      }
    );

    socket.on("acceptCall", ({ callerId, answer }) => {
      const callerUser = findOnlineUser(callerId);
      if (!callerUser) return;

      io.to(callerUser.socketId).emit("callAccepted", { answer });
    });

    socket.on("rejectCall", ({ callerId }) => {
      const callerUser = findOnlineUser(callerId);
      if (!callerUser) return;

      io.to(callerUser.socketId).emit("callRejected");
    });

    socket.on("endCall", ({ targetUserId }) => {
      const targetUser = findOnlineUser(targetUserId);
      if (!targetUser) return;

      io.to(targetUser.socketId).emit("callEnded");
    });

    // =================================
    //* Disconnect
    // =================================
    socket.on("disconnect", () => {
      const disconnectedUser = onlineUsers.find(
        (user) => user.socketId === socket.id
      );

      if (disconnectedUser) {
        clearTypingForUser(disconnectedUser.userId);

        onlineUsers = onlineUsers.filter(
          (user) => user.socketId !== socket.id
        );

        activeChats = activeChats.filter(
          (chat) => Number(chat.userId) !== Number(disconnectedUser.userId)
        );
      } else {
        clearTypingForUser(authenticatedUserId);
      }

      console.log("🔴 User disconnected:", disconnectedUser?.userId);

      io.emit("getOnlineUsers", onlineUsers);
    });
  });

  return io;
};
