import type { SignalData } from '@remora/shared';
import { withTimeout } from './timeout.js';

/**
 * Video codecs by order of preference. H.264 is usually encoded by the graphics chip
 * (hardware), which spares the processor of slow computers. VP8 stays available as fallback.
 */
const PREFERRED_CODECS = ['video/H264', 'video/VP8'];
/** Time left to the user to answer the system's screen sharing dialog. */
const CAPTURE_TIMEOUT_MS = 60_000;

export interface PeerCallbacks {
  /** Sends WebRTC data to the other peer through the signaling server. */
  sendSignal(data: SignalData): void;
  /** Viewer side: the remote screen is available. */
  onRemoteStream?(stream: MediaStream): void;
  /** The direct connection could not be established or was lost. */
  onFailed(): void;
  /** The data channel (mouse, keyboard, session state) is ready. */
  onChannelOpen?(): void;
  /** A message arrived on the data channel. Untrusted: it must be validated. */
  onChannelMessage?(data: unknown): void;
}

/**
 * Direct WebRTC connection between the host and the viewer.
 * The host captures its screen and makes the offer; the viewer answers and displays it.
 */
export class PeerConnection {
  private readonly connection: RTCPeerConnection;
  /** ICE candidates that arrived before the remote description: applied once it is set. */
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private localStream: MediaStream | null = null;
  private closed = false;
  private channel: RTCDataChannel | null = null;

  /**
   * @param iceServers STUN/TURN servers given by the signaling server for this session.
   *   Empty: direct connections only (enough on a local network).
   */
  constructor(
    iceServers: RTCIceServer[],
    private readonly callbacks: PeerCallbacks,
  ) {
    this.connection = new RTCPeerConnection({ iceServers });
    this.connection.addEventListener('icecandidate', (event) => {
      const candidate = event.candidate?.toJSON();
      if (candidate?.candidate) {
        callbacks.sendSignal({
          candidate: {
            candidate: candidate.candidate,
            sdpMid: candidate.sdpMid,
            sdpMLineIndex: candidate.sdpMLineIndex,
            usernameFragment: candidate.usernameFragment,
          },
        });
      }
    });

    this.connection.addEventListener('track', (event) => {
      const stream = event.streams[0];
      if (stream) callbacks.onRemoteStream?.(stream);
    });

    // Viewer side: the data channel is created by the host.
    this.connection.addEventListener('datachannel', (event) => {
      this.setUpChannel(event.channel);
    });

    this.connection.addEventListener('connectionstatechange', () => {
      if (this.connection.connectionState === 'failed') callbacks.onFailed();
    });
  }

  /** Host side: captures the screen and sends the offer. Throws if the capture is refused. */
  async startAsHost(): Promise<void> {
    const stream = await withTimeout(
      navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: false,
      }),
      CAPTURE_TIMEOUT_MS,
      'Screen capture timed out',
    );
    // The session may have ended while the user was choosing the screen.
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.localStream = stream;
    for (const track of stream.getTracks()) {
      // Remote support shows text: keep it sharp...
      track.contentHint = 'detail';
      const sender = this.connection.addTrack(track, stream);
      // ...but when the computer can't keep up, lower the resolution a little rather than
      // only the frame rate: a jerky picture feels much slower than a slightly blurry one.
      await setDegradationPreference(sender, 'balanced');
      preferCodecs(this.connection, sender);
      // The user stopped the sharing from the system (e.g. Wayland's indicator).
      track.addEventListener('ended', () => {
        this.callbacks.onFailed();
      });
    }

    // Host side: create the data channel before the offer, so that it is part of it.
    this.setUpChannel(this.connection.createDataChannel('input', { ordered: true }));

    const offer = await this.connection.createOffer();
    await this.connection.setLocalDescription(offer);
    this.sendLocalDescription();
  }

  /** Handles WebRTC data received from the other peer. */
  async handleSignal(data: SignalData): Promise<void> {
    if ('sdp' in data) {
      await this.connection.setRemoteDescription(data.sdp);
      for (const candidate of this.pendingCandidates) {
        await this.connection.addIceCandidate(candidate);
      }
      this.pendingCandidates = [];

      if (data.sdp.type === 'offer') {
        // Viewer side: answer the host's offer.
        const answer = await this.connection.createAnswer();
        await this.connection.setLocalDescription(answer);
        this.sendLocalDescription();
      }
    } else if (this.connection.remoteDescription) {
      await this.connection.addIceCandidate(data.candidate);
    } else {
      this.pendingCandidates.push(data.candidate);
    }
  }

  /** Raw WebRTC statistics (video quality, network delay...). */
  getStats(): Promise<RTCStatsReport> {
    return this.connection.getStats();
  }

  /** Sends a message to the other peer on the data channel (ignored until it is open). */
  send(message: unknown): void {
    if (this.channel?.readyState === 'open') this.channel.send(JSON.stringify(message));
  }

  /** Stops the screen capture and closes the connection. */
  close(): void {
    this.closed = true;
    for (const track of this.localStream?.getTracks() ?? []) track.stop();
    this.connection.close();
  }

  private setUpChannel(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.addEventListener('open', () => {
      this.callbacks.onChannelOpen?.();
    });
    channel.addEventListener('message', (event: MessageEvent<unknown>) => {
      this.callbacks.onChannelMessage?.(event.data);
    });
  }

  private sendLocalDescription(): void {
    const description = this.connection.localDescription;
    if (description?.type === 'offer' || description?.type === 'answer') {
      this.callbacks.sendSignal({ sdp: { type: description.type, sdp: description.sdp } });
    }
  }
}

/** Puts the preferred video codecs first for this sender (if the platform supports it). */
function preferCodecs(connection: RTCPeerConnection, sender: RTCRtpSender): void {
  const transceiver = connection.getTransceivers().find((t) => t.sender === sender);
  const codecs = RTCRtpSender.getCapabilities('video')?.codecs;
  if (!transceiver || !codecs) return;
  const rank = (codec: RTCRtpCodec) => {
    const index = PREFERRED_CODECS.indexOf(codec.mimeType);
    return index === -1 ? PREFERRED_CODECS.length : index;
  };
  // sort() keeps the original order between codecs of equal rank (e.g. H.264 profiles).
  transceiver.setCodecPreferences([...codecs].sort((a, b) => rank(a) - rank(b)));
}

/** What the encoder sacrifices first when the computer or the network can't keep up. */
async function setDegradationPreference(
  sender: RTCRtpSender,
  preference: RTCDegradationPreference,
): Promise<void> {
  try {
    const parameters = sender.getParameters();
    parameters.degradationPreference = preference;
    await sender.setParameters(parameters);
  } catch (error) {
    // Not supported everywhere: the default behaviour is kept.
    console.warn('Could not set the degradation preference', error);
  }
}
