import { DataTypes } from "sequelize";
import sequelize from "../config/db.js";
import Message from "./message.model.js";
import User from "./user.model.js";

const MessageDeletion = sequelize.define(
  "MessageDeletion",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    messageId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "message_id",
      references: {
        model: Message,
        key: "id",
      },
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "user_id",
      references: {
        model: User,
        key: "id",
      },
    },
    deletedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
      field: "deleted_at",
    },
  },
  {
    timestamps: false,
    underscored: true,
    tableName: "message_deletions",
    indexes: [
      {
        name: "uniq_message_user_deletion",
        unique: true,
        fields: ["message_id", "user_id"],
      },
      {
        name: "idx_message_deletions_user_id",
        fields: ["user_id"],
      },
    ],
  }
);

Message.hasMany(MessageDeletion, {
  foreignKey: "messageId",
  as: "deletions",
  onDelete: "CASCADE",
});
MessageDeletion.belongsTo(Message, {
  foreignKey: "messageId",
  as: "message",
});

User.hasMany(MessageDeletion, {
  foreignKey: "userId",
  as: "deletedMessages",
  onDelete: "CASCADE",
});
MessageDeletion.belongsTo(User, {
  foreignKey: "userId",
  as: "user",
});

export default MessageDeletion;