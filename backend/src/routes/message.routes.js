import express from "express";

import { protect } from "../middlewares/auth.middleware.js";
import { uploadSingleImage } from "../middlewares/upload.middleware.js";

import {
  deleteForEveryone,
  deleteForMe,
  getMessages,
  sendMessage,
  uploadImageMessage,
} from "../controllers/message.controller.js";

const router = express.Router();

// Send Message
router.post("/", protect, sendMessage);

// Upload & Send Image Message
router.post("/upload-image", protect, uploadSingleImage, uploadImageMessage);

// Delete Message for Me
router.delete("/:messageId/for-me", protect, deleteForMe);

// Delete Message for Everyone
router.delete("/:messageId/for-everyone", protect, deleteForEveryone);

// Get Conversation
router.get("/:userId", protect, getMessages);

export default router;
