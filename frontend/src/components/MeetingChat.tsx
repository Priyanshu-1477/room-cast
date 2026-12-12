import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useChat, useLocalParticipant } from '@livekit/components-react';
import { ConnectionState } from 'livekit-client';

interface MeetingChatProps {
  open: boolean;
  onClose: () => void;
  onUnreadChange: (count: number) => void;
  connectionState: ConnectionState;
}

export function MeetingChat({ open, onClose, onUnreadChange, connectionState }: MeetingChatProps) {
  const { chatMessages, send, isSending } = useChat();
  const { localParticipant } = useLocalParticipant();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const readCount = useRef(0);
  const messagesEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      readCount.current = chatMessages.length;
      onUnreadChange(0);
      messagesEnd.current?.scrollIntoView({ block: 'end' });
    } else {
      const unread = chatMessages.slice(readCount.current).filter(
        item => item.from?.identity !== localParticipant.identity,
      ).length;
      onUnreadChange(unread);
    }
  }, [chatMessages, open, localParticipant.identity, onUnreadChange]);

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text || isSending || connectionState !== ConnectionState.Connected) return;
    setError('');
    try {
      await send(text);
      setMessage('');
    } catch {
      setError('Message could not be sent. Please try again.');
    }
  }

  return (
    <aside id="meeting-chat" className="meeting-chat" hidden={!open} aria-label="Meeting chat">
      <div className="chat-heading">
        <div><h2>Meeting chat</h2><p>Messages are available during this call.</p></div>
        <button type="button" className="chat-close" onClick={onClose} aria-label="Close chat">×</button>
      </div>
      <div className="chat-messages" aria-live="polite" aria-relevant="additions text">
        {chatMessages.length === 0 && <p className="chat-empty">No messages yet. Say hello!</p>}
        {chatMessages.map(item => (
          <div className="chat-message" key={item.id}>
            <div className="chat-message-meta">
              <strong>{item.from?.identity === localParticipant.identity ? 'You' : item.from?.name || 'Participant'}</strong>
              <time dateTime={new Date(item.timestamp).toISOString()}>{new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
            </div>
            <p>{item.message}</p>
          </div>
        ))}
        <div ref={messagesEnd} />
      </div>
      <form className="chat-form" onSubmit={event => void handleSend(event)}>
        {error && <p className="chat-error" role="alert">{error}</p>}
        {connectionState !== ConnectionState.Connected && <p className="chat-error" role="status">Reconnect to send messages.</p>}
        <div className="chat-compose">
          <label className="visually-hidden" htmlFor="chat-message">Message</label>
          <input id="chat-message" value={message} onChange={event => setMessage(event.target.value)} placeholder="Write a message" maxLength={2000} autoComplete="off" />
          <button type="submit" disabled={!message.trim() || isSending || connectionState !== ConnectionState.Connected}>Send</button>
        </div>
      </form>
    </aside>
  );
}
