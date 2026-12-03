import { useState, useEffect } from "react";
import { Phone, PhoneIncoming, PhoneOff, Video } from "lucide-react";
import useCall from "../hooks/useCall";
import Avatar from "../../../components/Avatar/Avatar";
import "../styles/Call.css";

// Helper function to format seconds into MM:SS
const formatTime = (totalSeconds) => {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
};

function CallUI() {
  const {
    callStatus,
    incomingCall,
    callUserName,
    acceptCall,
    rejectCall,
    endCall,
    remoteAudioRef,
    remoteVideoRef,
    localVideoRef,
    callType,
  } = useCall();

  // State to track call duration
  const [callDuration, setCallDuration] = useState(0);

  // Timer logic
  useEffect(() => {
    let timerInterval;

    if (callStatus === "connected") {
      timerInterval = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      // Reset timer if the call is not connected
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCallDuration(0);
    }

    // Cleanup interval on unmount or status change
    return () => clearInterval(timerInterval);
  }, [callStatus]);

  // No call
  if (callStatus === "idle") {
    return null;
  }

  // Incoming call
  if (callStatus === "incoming" && incomingCall) {
    const isIncomingVideo = incomingCall.callType === "video";
    return (
      <div className="call-overlay" role="dialog" aria-modal="true">
        <div className="call-box">
          <div className="call-type-pill">
            {isIncomingVideo ? <Video size={14} /> : <PhoneIncoming size={14} />}
            <span>{isIncomingVideo ? "Incoming Video Call" : "Incoming Audio Call"}</span>
          </div>

          <div className="call-avatar-ring pulsing">
            <Avatar name={incomingCall.callerName} size="lg" />
          </div>

          <h2 className="call-username">{incomingCall.callerName}</h2>
          <p className="call-status-text">is calling you...</p>

          <div className="call-buttons">
            <button
              type="button"
              className="reject-button"
              onClick={rejectCall}
              aria-label="Reject call"
            >
              <PhoneOff size={18} />
              <span>Decline</span>
            </button>
            <button
              type="button"
              className="accept-button"
              onClick={acceptCall}
              aria-label="Accept call"
            >
              {isIncomingVideo ? <Video size={18} /> : <Phone size={18} />}
              <span>Accept</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const statusLabel =
    callStatus === "calling"
      ? "Calling..."
      : callStatus === "connecting"
      ? "Connecting..."
      : callStatus === "call failed"
      ? "Call Unavailable"
      : callType === "video"
      ? "Video Call"
      : "Audio Call";

  // Calling / connecting / connected
  return (
    <div className="call-overlay" role="dialog" aria-modal="true">
      <div className={`call-box ${callType === "video" ? "video-mode" : ""}`}>
        <div className="call-type-pill">
          {callType === "video" ? <Video size={14} /> : <Phone size={14} />}
          <span>{statusLabel}</span>
        </div>

        {callType !== "video" && (
          <div
            className={`call-avatar-ring ${
              callStatus === "calling" || callStatus === "connecting"
                ? "pulsing"
                : ""
            }`}
          >
            <Avatar name={callUserName} size="lg" />
          </div>
        )}

        <h2 className="call-username">{callUserName || "Active Call"}</h2>

        {callStatus === "connected" && (
          <div className="call-timer">{formatTime(callDuration)}</div>
        )}

        {/* Render Video or Audio based on callType */}
        {callType === "video" ? (
          <div className="video-container">
            <video ref={remoteVideoRef} autoPlay className="remote-video" />
            <video ref={localVideoRef} autoPlay muted className="local-video" />
          </div>
        ) : (
          <audio ref={remoteAudioRef} autoPlay />
        )}

        <div className="call-buttons">
          <button
            type="button"
            className="end-button"
            onClick={endCall}
            aria-label="End call"
          >
            <PhoneOff size={18} />
            <span>End Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default CallUI;
