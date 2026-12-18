import type { SignalData } from '@remora/shared';
import { withTimeout } from './timeout.js';

/**
 * Largest picture sent: common screens (up to 1920×1080) keep their text sharp, larger ones
 * (2K, 4K) are scaled down so that the encoder isn't overloaded. The aspect ratio is kept.
 */
const MAX_CAPTURE = { width: 1920, height: 1080, frameRate: 30 };
/** Time left to the user to answer the system's screen sharing dialog. */
const CAPTURE_TIMEOUT_MS = 60_000;
/**
 * Number of the files channel, agreed in advance by both apps ("negotiated"): each one opens
 * it on its own side. An older app without it simply never receives files. Far above the
 * numbers WebRTC gives the other channels (0, 1...), and below its limit (1023).
 */
const FILES_CHANNEL_ID = 100;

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
  /** A part of a file arrived on the files channel. Untrusted: it must be validated. */
  onFileChunk?(data: unknown): void;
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
  /** Binary channel for files only, so that a big file never delays the mouse and keyboard. */
  readonly files: RTCDataChannel;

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
      if (event.channel.label === 'input') this.setUpChannel(event.channel);
    });

    this.files = this.connection.createDataChannel('files', {
      negotiated: true,
      id: FILES_CHANNEL_ID,
      ordered: true,
    });
    this.files.binaryType = 'arraybuffer';
    this.files.addEventListener('message', (event: MessageEvent<unknown>) => {
      callbacks.onFileChunk?.(event.data);
    });

    this.connection.addEventListener('connectionstatechange', () => {
      if (this.connection.connectionState === 'failed') callbacks.onFailed();
    });
  }

  /**
   * Host side: captures the screen (and the computer's sound where available) and sends the
   * offer. Resolves to whether the sound is shared. Throws if the capture is refused.
   */
  async startAsHost(): Promise<{ audio: boolean }> {
    const stream = await captureScreen();
    // The session may have ended while the user was choosing the screen.
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      return { audio: false };
    }
    this.localStream = stream;
    for (const track of stream.getAudioTracks()) this.connection.addTrack(track, stream);
    for (const track of stream.getVideoTracks()) {
      // Remote support shows text: keep it sharp...
      track.contentHint = 'detail';
      const sender = this.connection.addTrack(track, stream);
      // ...but when the computer can't keep up, lower the resolution a little rather than
      // only the frame rate: a jerky picture feels much slower than a slightly blurry one.
      // The default codec (VP8) is kept: forcing H.264 made the video much slower on the
      // Windows test computer (5 fps instead of 11), its encoder being slower there.
      await setDegradationPreference(sender, 'balanced');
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
    return { audio: stream.getAudioTracks().length > 0 };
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

  /**
   * Sends a message to the other peer on the data channel. Returns `false` if it was not
   * sent: channel not open yet, or message bigger than the connection accepts.
   */
  send(message: unknown): boolean {
    if (this.channel?.readyState !== 'open') return false;
    const json = JSON.stringify(message);
    const maxSize = this.connection.sctp?.maxMessageSize ?? 65_536;
    if (new TextEncoder().encode(json).length > maxSize) return false;
    this.channel.send(json);
    return true;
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

/**
 * Asks for the screen, and for the computer's sound on Windows (the only system where
 * Electron can capture it). If the sound can't be captured, the screen alone is shared.
 */
async function captureScreen(): Promise<MediaStream> {
  const video = {
    width: { max: MAX_CAPTURE.width },
    height: { max: MAX_CAPTURE.height },
    frameRate: { ideal: MAX_CAPTURE.frameRate, max: MAX_CAPTURE.frameRate },
  };
  const capture = (audio: MediaTrackConstraints | false) =>
    withTimeout(
      navigator.mediaDevices.getDisplayMedia({ video, audio }),
      CAPTURE_TIMEOUT_MS,
      'Screen capture timed out',
    );

  if (!navigator.userAgent.includes('Windows')) return capture(false);
  try {
    // System sound, not a voice: the processing made for microphones would only damage it.
    return await capture({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    });
  } catch (error) {
    // A refusal or a timeout is final: only a technical failure is retried without sound.
    if (!(error instanceof DOMException) || error.name === 'NotAllowedError') throw error;
    console.warn('Screen capture with sound failed, trying without sound', error);
    return capture(false);
  }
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
