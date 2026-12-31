/**
 * Quản lý kết nối WebSocket STOMP (qua SockJS) cho chat real-time và nhận cập nhật kết quả kiểm duyệt AI.
 */
import { Client, type IMessage, type StompSubscription } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { apiStorage } from "./apiClient";

export type StompEventHandler = (payload: Record<string, unknown>) => void;

class AegisStompService {
  private client: Client | null = null;
  private subs = new Map<string, StompSubscription>();
  private pendingCallbacks: Array<() => void> = [];

  connect(onConnected?: () => void): void {
    const token = apiStorage.getAccessToken();
    if (!token) return;
    if (this.client?.connected) {
      onConnected?.();
      return;
    }
    if (onConnected) {
      this.pendingCallbacks.push(onConnected);
    }
    if (this.client?.active) {
      return;
    }

    const client = new Client({
      webSocketFactory: () => new SockJS("/ws"),
      reconnectDelay: 3000,
      beforeConnect: () => {
        const latest = apiStorage.getAccessToken();
        client.connectHeaders = latest ? { Authorization: `Bearer ${latest}` } : {};
      },
      onConnect: () => {
        const cbs = this.pendingCallbacks.splice(0, this.pendingCallbacks.length);
        cbs.forEach((cb) => cb());
      }
    });
    this.client = client;
    client.activate();
  }

  disconnect(): void {
    this.pendingCallbacks = [];
    this.subs.forEach((s) => s.unsubscribe());
    this.subs.clear();
    if (this.client) {
      void this.client.deactivate();
      this.client = null;
    }
  }

  subscribe(destination: string, handler: StompEventHandler): () => void {
    if (!this.client || !this.client.connected) {
      return () => undefined;
    }
    const existing = this.subs.get(destination);
    if (existing) {
      existing.unsubscribe();
    }
    const sub = this.client.subscribe(destination, (msg: IMessage) => {
      try {
        handler(JSON.parse(msg.body) as Record<string, unknown>);
      } catch {
        // ignore malformed frame
      }
    });
    this.subs.set(destination, sub);
    return () => {
      sub.unsubscribe();
      this.subs.delete(destination);
    };
  }

  sendText(roomId: string, textContent: string): void {
    if (!this.client?.connected) return;
    this.client.publish({
      destination: "/app/chat.sendText",
      body: JSON.stringify({ roomId, textContent })
    });
  }

  sendTyping(roomId: string, isTyping: boolean): void {
    if (!this.client?.connected) return;
    this.client.publish({
      destination: "/app/chat.typing",
      body: JSON.stringify({ roomId, typing: isTyping })
    });
  }

  sendDelivered(roomId: string): void {
    if (!this.client?.connected) return;
    this.client.publish({
      destination: "/app/chat.delivered",
      body: JSON.stringify({ roomId })
    });
  }

  sendRead(roomId: string): void {
    if (!this.client?.connected) return;
    this.client.publish({
      destination: "/app/chat.read",
      body: JSON.stringify({ roomId })
    });
  }
}

export const stompService = new AegisStompService();
