import api from "../../../api/axios";

export const getMessages = async (userId, page = 1) => {
  const response = await api.get(`/messages/${userId}`, {
    params: { page },
  });

  return response.data;
};

export const uploadImageMessage = async ({ receiverId, file, message }) => {
  const formData = new FormData();
  formData.append("image", file);
  formData.append("receiverId", receiverId);
  if (message && message.trim()) {
    formData.append("message", message.trim());
  }

  const response = await api.post("/messages/upload-image", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return response.data;
};

export const deleteMessageForMe = async (messageId) => {
  const response = await api.delete(`/messages/${messageId}/for-me`);
  return response.data;
};

export const deleteMessageForEveryone = async (messageId) => {
  const response = await api.delete(`/messages/${messageId}/for-everyone`);
  return response.data;
};
