import { DataTypes } from "sequelize";
import sequelize from "../config/db.js";
import User from "./user.model.js";

const Message = sequelize.define(
  "Message",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    senderId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: User,
        key: "id",
      },
    },
    receiverId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: User,
        key: "id",
      },
    },
    type: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "text",
      validate: {
        isIn: [["text", "image"]],
      },
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    imageUrl: {
      type: DataTypes.STRING(512),
      allowNull: true,
      defaultValue: null,
    },
    imagePublicId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: null,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: "sent",
      validate: {
        isIn: [["sent", "delivered", "read"]],
      },
    },
    deletedForEveryone: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    deletedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      defaultValue: null,
    },
  },
  {
    timestamps: true,
    underscored: true,
    tableName: "messages",
    indexes: [
      {
        name: "idx_messages_sender_receiver_created",
        fields: ["sender_id", "receiver_id", "created_at"],
      },
      {
        name: "idx_messages_receiver_sender_created",
        fields: ["receiver_id", "sender_id", "created_at"],
      },
      {
        name: "idx_messages_image_public_id",
        fields: ["image_public_id"],
      },
      {
        name: "idx_messages_deleted_for_everyone",
        fields: ["deleted_for_everyone"],
      },
    ],
  }
);

User.hasMany(Message, {
  foreignKey: "senderId",
  as: "sentMessages",
  onDelete: "CASCADE",
});
User.hasMany(Message, {
  foreignKey: "receiverId",
  as: "receivedMessages",
  onDelete: "CASCADE",
});
Message.belongsTo(User, {
  foreignKey: "senderId",
  as: "sender",
});
Message.belongsTo(User, {
  foreignKey: "receiverId",
  as: "receiver",
});

export default Message;