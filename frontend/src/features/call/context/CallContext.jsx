import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { useSocket } from "../../../context/SocketContext";
import useAuth from "../../auth/hooks/useAuth";

const CallContext = createContext();

const ICE_SERVERS = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
  ],
};

export const CallProvider = ({ children }) => {
  const { socket } = useSocket();
  const { user } = useAuth();

  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);

  const [callStatus, setCallStatus] = useState("idle");
  const [incomingCall, setIncomingCall] = useState(null);
  const [callUserId, setCallUserId] = useState(null);
  const [callUserName, setCallUserName] = useState("");
  const [callType, setCallType] = useState("audio");

  // Attach both local and remote streams whenever the call UI mounts/updates
  useEffect(() => {
    if (
      callStatus === "calling" ||
      callStatus === "connecting" ||
      callStatus === "connected"
    ) {
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }

      if (remoteVideoRef.current && remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }

      if (remoteAudioRef.current && remoteStreamRef.current) {
        remoteAudioRef.current.srcObject = remoteStreamRef.current;
      }
    }
  }, [callStatus]);

  // ==========================================
  // Create WebRTC connection
  // ==========================================

  const createPeerConnection = () => {
    const peerConnection = new RTCPeerConnection(ICE_SERVERS);

    peerConnection.ontrack = (event) => {
      const incomingStream =
        event.streams && event.streams[0]
          ? event.streams[0]
          : remoteStreamRef.current || new MediaStream();

      if (!event.streams || !event.streams[0]) {
        incomingStream.addTrack(event.track);
      }

      // Persist stream even if <video> hasn't mounted in the DOM yet
      remoteStreamRef.current = incomingStream;

      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = incomingStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = incomingStream;
      }
    };

    peerConnection.onconnectionstatechange = () => {
      console.log("WebRTC state:", peerConnection.connectionState);

      if (peerConnection.connectionState === "connected") {
        setCallStatus("connected");
      }

      if (
        peerConnection.connectionState === "failed" ||
        peerConnection.connectionState === "disconnected"
      ) {
        endLocalCall();
      }
    };

    peerConnectionRef.current = peerConnection;
    return peerConnection;
  };

  // ==========================================
  // Get camera / microphone
  // ==========================================

  const getLocalStream = async (isVideo) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: isVideo,
    });

    localStreamRef.current = stream;
    return stream;
  };

  // ==========================================
  // Wait for ICE gathering (with 2s safety timeout)
  // ==========================================

  const waitForIceGathering = (peerConnection) => {
    return new Promise((resolve) => {
      if (peerConnection.iceGatheringState === "complete") {
        resolve();
        return;
      }

      const timeout = setTimeout(() => {
        peerConnection.removeEventListener(
          "icegatheringstatechange",
          checkState
        );
        resolve();
      }, 2000);

      const checkState = () => {
        if (peerConnection.iceGatheringState === "complete") {
          clearTimeout(timeout);
          peerConnection.removeEventListener(
            "icegatheringstatechange",
            checkState
          );
          resolve();
        }
      };

      peerConnection.addEventListener("icegatheringstatechange", checkState);
    });
  };

  // ==========================================
  // Start Call (Caller)
  // ==========================================

  const startCall = async (receiverId, receiverName, type = "audio") => {
    if (!socket || !user) {
      return;
    }

    try {
      const currentUserId = user._id || user.id;

      setCallType(type);
      const stream = await getLocalStream(type === "video");
      const peerConnection = createPeerConnection();

      stream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, stream);
      });

      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      await waitForIceGathering(peerConnection);

      socket.emit("callUser", {
        callerId: currentUserId,
        receiverId,
        callerName: user.name,
        offer: peerConnection.localDescription,
        callType: type,
      });

      setCallUserId(receiverId);
      setCallUserName(receiverName);
      setCallStatus("calling");
    } catch (error) {
      console.error("Start Call Error:", error);
      cleanupCall();
    }
  };

  // ==========================================
  // Accept Call (Receiver)
  // ==========================================

  const acceptCall = async () => {
    if (!socket || !incomingCall) {
      return;
    }

    try {
      setCallType(incomingCall.callType);
      const stream = await getLocalStream(incomingCall.callType === "video");
      const peerConnection = createPeerConnection();

      stream.getTracks().forEach((track) => {
        peerConnection.addTrack(track, stream);
      });

      await peerConnection.setRemoteDescription(
        new RTCSessionDescription(incomingCall.offer)
      );

      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);
      await waitForIceGathering(peerConnection);

      socket.emit("acceptCall", {
        callerId: incomingCall.callerId,
        answer: peerConnection.localDescription,
      });

      setCallUserId(incomingCall.callerId);
      setCallUserName(incomingCall.callerName);
      setIncomingCall(null);
      setCallStatus("connecting");
    } catch (error) {
      console.error("Accept Call Error:", error);
      cleanupCall();
    }
  };

  // ==========================================
  // Reject Call
  // ==========================================

  const rejectCall = () => {
    if (!socket || !incomingCall) {
      return;
    }

    socket.emit("rejectCall", {
      callerId: incomingCall.callerId,
    });

    setIncomingCall(null);
    setCallStatus("idle");
  };

  // ==========================================
  // End local call
  // ==========================================

  const endLocalCall = () => {
    cleanupCall();

    setCallStatus("idle");
    setCallUserId(null);
    setCallUserName("");
    setIncomingCall(null);
  };

  // ==========================================
  // End Call
  // ==========================================

  const endCall = () => {
    if (socket && callUserId) {
      socket.emit("endCall", {
        targetUserId: callUserId,
      });
    }
    endLocalCall();
  };

  // ==========================================
  // Cleanup WebRTC
  // ==========================================

  const cleanupCall = () => {
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
      localStreamRef.current = null;
    }

    remoteStreamRef.current = null;

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
  };

  // ==========================================
  // Socket events
  // ==========================================

  useEffect(() => {
    if (!socket) {
      return;
    }

    const handleIncomingCall = ({
      callerId,
      callerName,
      offer,
      callType,
    }) => {
      setIncomingCall({
        callerId,
        callerName,
        offer,
        callType,
      });
      setCallStatus("incoming");
    };

    const handleCallAccepted = async ({ answer }) => {
      if (!peerConnectionRef.current) {
        return;
      }

      await peerConnectionRef.current.setRemoteDescription(
        new RTCSessionDescription(answer)
      );

      setCallStatus("connecting");
    };

    const handleCallRejected = () => {
      cleanupCall();
      setCallStatus("idle");
      setCallUserId(null);
      setCallUserName("");
    };

    const handleCallEnded = () => {
      cleanupCall();
      setCallStatus("idle");
      setCallUserId(null);
      setCallUserName("");
      setIncomingCall(null);
    };

    const handleCallFailed = ({ message }) => {
      console.log("Call failed:", message);
      cleanupCall();
      setCallStatus("call failed");
      setCallUserId(null);
      setCallUserName("");
    };

    socket.on("incomingCall", handleIncomingCall);
    socket.on("callAccepted", handleCallAccepted);
    socket.on("callRejected", handleCallRejected);
    socket.on("callEnded", handleCallEnded);
    socket.on("callFailed", handleCallFailed);

    return () => {
      socket.off("incomingCall", handleIncomingCall);
      socket.off("callAccepted", handleCallAccepted);
      socket.off("callRejected", handleCallRejected);
      socket.off("callEnded", handleCallEnded);
      socket.off("callFailed", handleCallFailed);
    };
  }, [socket]);

  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, []);

  return (
    <CallContext.Provider
      value={{
        callStatus,
        incomingCall,
        callUserName,
        remoteAudioRef,
        remoteVideoRef,
        startCall,
        acceptCall,
        rejectCall,
        endCall,
        callType,
        localVideoRef,
      }}
    >
      {children}
    </CallContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useCallContext = () => {
  return useContext(CallContext);
};