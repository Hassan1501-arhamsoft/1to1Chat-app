import {
  deleteImageFromCloudinary,
  isCloudinaryConfigured,
  uploadImageToCloudinary,
} from "../config/cloudinary.js";
import {
  removeTempFile,
  validateImageFileSignature,
} from "../middlewares/upload.middleware.js";
import User from "../models/user.model.js";
import {
  createMessage,
  deleteMessageForEveryone,
  deleteMessageForMe,
  getConversation,
} from "../services/message.service.js";
import {
  emitMessageDeletedForEveryone,
  emitMessageDeletedForMe,
  emitNewMessageToParticipants,
  getMessageStatusForReceiver,
} from "../sockets/socket.js";
import { errorResponse } from "../utils/response.js";

// Send Message
export const sendMessage = async (req, res, next) => {
  try {
    const sender = req.user._id;
    const { receiver, message } = req.body;

    const newMessage = await createMessage(sender, receiver, message);

    res.status(201).json({
      success: true,
      data: newMessage,
    });
  } catch (error) {
    next(error);
  }
};

// Upload & Send Image Message
export const uploadImageMessage = async (req, res, next) => {
  const tempFilePath = req.file?.path;
  let uploadedPublicId = null;

  try {
    const senderId = Number(req.user.id || req.user._id);
    const receiverId = Number(req.body.receiverId || req.body.receiver);
    const caption =
      typeof req.body.message === "string" && req.body.message.trim()
        ? req.body.message.trim()
        : null;

    if (!Number.isInteger(receiverId) || receiverId <= 0) {
      return errorResponse(res, "Valid receiverId is required.", 400);
    }

    if (receiverId === senderId) {
      return errorResponse(res, "Cannot send an image to yourself.", 400);
    }

    if (!req.file || !tempFilePath) {
      return errorResponse(res, "Image file is required.", 400);
    }

    const isValidSignature = await validateImageFileSignature(tempFilePath);
    if (!isValidSignature) {
      return errorResponse(
        res,
        "Invalid image file content. Allowed formats: JPEG, JPG, PNG, WebP.",
        400
      );
    }

    const receiver = await User.findByPk(receiverId, { attributes: ["id"] });
    if (!receiver) {
      return errorResponse(res, "Recipient user not found.", 404);
    }

    if (!isCloudinaryConfigured()) {
      return errorResponse(
        res,
        "Image storage is not configured on the server.",
        503
      );
    }

    const uploadResult = await uploadImageToCloudinary(tempFilePath);
    uploadedPublicId = uploadResult.public_id;

    const messageStatus = getMessageStatusForReceiver(senderId, receiverId);

    const newMessage = await createMessage(
      senderId,
      receiverId,
      caption,
      messageStatus,
      {
        type: "image",
        imageUrl: uploadResult.secure_url,
        imagePublicId: uploadResult.public_id,
      }
    );

    emitNewMessageToParticipants(newMessage);

    return res.status(201).json({
      success: true,
      data: newMessage,
    });
  } catch (error) {
    if (uploadedPublicId) {
      await deleteImageFromCloudinary(uploadedPublicId);
    }
    next(error);
  } finally {
    await removeTempFile(tempFilePath);
  }
};

// Get Conversation
export const getMessages = async (req, res, next) => {
  try {
    const user1 = req.user._id;
    const { userId } = req.params;

    const parsedUserId = Number(userId);
    if (!Number.isInteger(parsedUserId) || parsedUserId <= 0) {
      return errorResponse(res, "Invalid user ID.", 400);
    }

    const page = parseInt(req.query.page, 10) || 1;
    const limit = 20;

    const messages = await getConversation(user1, parsedUserId, page, limit);

    res.status(200).json({
      success: true,
      data: messages,
      hasMore: messages.length === limit,
    });
  } catch (error) {
    next(error);
  }
};

// Delete Message for Current User Only
export const deleteForMe = async (req, res, next) => {
  try {
    const userId = Number(req.user.id || req.user._id);
    const messageId = Number(req.params.messageId);

    if (!Number.isInteger(messageId) || messageId <= 0) {
      return errorResponse(res, "Invalid message ID.", 400);
    }

    const result = await deleteMessageForMe(messageId, userId);

    emitMessageDeletedForMe({
      messageId: result.messageId,
      userId,
    });

    return res.status(200).json({
      success: true,
      message: "Message deleted for you.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// Delete Message for Everyone (Sender Only)
export const deleteForEveryone = async (req, res, next) => {
  try {
    const userId = Number(req.user.id || req.user._id);
    const messageId = Number(req.params.messageId);

    if (!Number.isInteger(messageId) || messageId <= 0) {
      return errorResponse(res, "Invalid message ID.", 400);
    }

    const result = await deleteMessageForEveryone(messageId, userId);

    emitMessageDeletedForEveryone(result);

    return res.status(200).json({
      success: true,
      message: "Message deleted for everyone.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
