import { Op, Transaction } from "sequelize";
import sequelize from "../config/db.js";
import { deleteImageFromCloudinary } from "../config/cloudinary.js";
import Message from "../models/message.model.js";
import MessageDeletion from "../models/messageDeletion.model.js";
import User from "../models/user.model.js";

export const createMessage = async (
  senderId,
  receiverId,
  message,
  status = "sent",
  options = {}
) => {
  const {
    type = "text",
    imageUrl = null,
    imagePublicId = null,
  } = options;

  const newMessage = await Message.create({
    senderId,
    receiverId,
    type,
    message: message ?? null,
    imageUrl,
    imagePublicId,
    status,
  });

  return await Message.findByPk(newMessage.id, {
    include: [
      { model: User, as: "sender", attributes: ["id", "name"] },
      { model: User, as: "receiver", attributes: ["id", "name"] },
    ],
  });
};

export const markMessagesAsRead = async (senderId, receiverId) => {
  await Message.update(
    { status: "read" },
    {
      where: {
        senderId,
        receiverId,
        deletedForEveryone: false,
        status: { [Op.ne]: "read" },
      },
    }
  );
};

export const getConversation = async (user1, user2, page = 1, limit = 20) => {
  const offset = (page - 1) * limit;

  const deletions = await MessageDeletion.findAll({
    where: { userId: user1 },
    attributes: ["messageId"],
    raw: true,
  });

  const excludedMessageIds = deletions.map((item) => item.messageId);

  const whereClause = {
    deletedForEveryone: false,
    [Op.or]: [
      { senderId: user1, receiverId: user2 },
      { senderId: user2, receiverId: user1 },
    ],
  };

  if (excludedMessageIds.length > 0) {
    whereClause.id = { [Op.notIn]: excludedMessageIds };
  }

  const messages = await Message.findAll({
    where: whereClause,
    order: [["createdAt", "DESC"]],
    limit,
    offset,
    include: [
      { model: User, as: "sender", attributes: ["id", "name"] },
      { model: User, as: "receiver", attributes: ["id", "name"] },
    ],
  });

  return messages.reverse();
};

export const deleteMessageForMe = async (messageId, userId) => {
  return sequelize.transaction(async (transaction) => {
    const msg = await Message.findByPk(messageId, { transaction });

    if (!msg || msg.deletedForEveryone) {
      const error = new Error("Message not found.");
      error.statusCode = 404;
      throw error;
    }

    const isParticipant =
      Number(msg.senderId) === Number(userId) ||
      Number(msg.receiverId) === Number(userId);

    if (!isParticipant) {
      const error = new Error("You are not authorized to delete this message.");
      error.statusCode = 403;
      throw error;
    }

    await MessageDeletion.findOrCreate({
      where: {
        messageId: msg.id,
        userId,
      },
      defaults: {
        messageId: msg.id,
        userId,
        deletedAt: new Date(),
      },
      transaction,
    });

    return {
      messageId: msg.id,
      senderId: msg.senderId,
      receiverId: msg.receiverId,
    };
  });
};

export const deleteMessageForEveryone = async (messageId, userId) => {
  const result = await sequelize.transaction(async (transaction) => {
    const msg = await Message.findByPk(messageId, {
      lock: Transaction.LOCK.UPDATE,
      transaction,
    });

    if (!msg) {
      const error = new Error("Message not found.");
      error.statusCode = 404;
      throw error;
    }

    const isParticipant =
      Number(msg.senderId) === Number(userId) ||
      Number(msg.receiverId) === Number(userId);

    if (!isParticipant || Number(msg.senderId) !== Number(userId)) {
      const error = new Error(
        "Only the sender can delete this message for everyone."
      );
      error.statusCode = 403;
      throw error;
    }

    if (msg.deletedForEveryone) {
      return {
        messageId: msg.id,
        senderId: msg.senderId,
        receiverId: msg.receiverId,
        deletedAt: msg.deletedAt,
        shouldDeleteAsset: false,
        imagePublicId: null,
      };
    }

    const now = new Date();
    const publicIdToCheck =
      msg.type === "image" && msg.imagePublicId ? msg.imagePublicId : null;

    let remainingRefs = 0;
    if (publicIdToCheck) {
      remainingRefs = await Message.count({
        where: {
          imagePublicId: publicIdToCheck,
          deletedForEveryone: false,
          id: { [Op.ne]: msg.id },
        },
        transaction,
      });
    }

    msg.deletedForEveryone = true;
    msg.deletedAt = now;
    await msg.save({ transaction });

    return {
      messageId: msg.id,
      senderId: msg.senderId,
      receiverId: msg.receiverId,
      deletedAt: now,
      shouldDeleteAsset: Boolean(publicIdToCheck && remainingRefs === 0),
      imagePublicId: publicIdToCheck,
    };
  });

  if (result.shouldDeleteAsset && result.imagePublicId) {
    await deleteImageFromCloudinary(result.imagePublicId);
  }

  return {
    messageId: result.messageId,
    senderId: result.senderId,
    receiverId: result.receiverId,
    deletedAt: result.deletedAt,
  };
};
