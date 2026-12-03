import { createContext, useState, useEffect, useContext } from "react";
import { io } from "socket.io-client";
import useAuth from "../features/auth/hooks/useAuth";

// eslint-disable-next-line react-refresh/only-export-components
export const SocketContext = createContext();

export const SocketContextProvider = ({ children }) => {
  const { user, token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);

  useEffect(() => {
    const authToken = token || localStorage.getItem("token");

    if (!user || !authToken) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSocket(null);
      setOnlineUsers([]);
      return;
    }

    const socketUrl =
      import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

    const newSocket = io(socketUrl, {
      auth: { token: authToken },
    });

    setSocket(newSocket);

    const userId = user._id || user.id;

    const handleConnect = () => {
      newSocket.emit("addNewUser", userId);
    };

    const handleOnlineUsers = (users) => {
      setOnlineUsers(users);
    };

    newSocket.on("connect", handleConnect);
    newSocket.on("getOnlineUsers", handleOnlineUsers);

    // Emit immediately in case socket connects synchronously
    if (newSocket.connected) {
      handleConnect();
    }

    return () => {
      newSocket.off("connect", handleConnect);
      newSocket.off("getOnlineUsers", handleOnlineUsers);
      newSocket.disconnect();
      setSocket(null);
      setOnlineUsers([]);
    };
  }, [user, token]);

  return (
    <SocketContext.Provider value={{ socket, onlineUsers }}>
      {children}
    </SocketContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useSocket = () => useContext(SocketContext);
