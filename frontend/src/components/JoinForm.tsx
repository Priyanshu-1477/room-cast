import { FormEvent, useState } from 'react';

interface JoinFormProps {
  invite: string;
  copied: boolean;
  busy: boolean;
  onCopy: () => void;
  onJoin: (name: string) => void;
}

export function JoinForm({ invite, copied, busy, onCopy, onJoin }: JoinFormProps) {
  const [name, setName] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName && !busy) onJoin(trimmedName);
  }

  return (
    <>
      <h2>Ready to join?</h2>
      <p>Anyone with this link can join. Share it only with people you trust.</p>
      <label htmlFor="invite">Invite link</label>
      <div className="invite">
        <input id="invite" readOnly value={invite} onFocus={(event) => event.target.select()} />
        <button type="button" className="secondary" onClick={onCopy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        <label htmlFor="name">Your name</label>
        <input
          id="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={60}
          placeholder="Enter your name"
          required
        />
        <button disabled={busy || !name.trim()}>
          {busy ? 'Joining…' : 'Join meeting'}
        </button>
      </form>
    </>
  );
}
