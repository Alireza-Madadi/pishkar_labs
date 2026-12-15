import { useState } from "react";

type Props = { snapshot?: string; restore?: (s: string) => void };
type Account = { name: string; balance: number; worlds: { title: string; updated: number }[] };
type Status = Account | { telegram: boolean };
const base = "/labs/api/v1";
const world = (title: string) => `/profile/world?title=${encodeURIComponent(title)}`;

async function request(path: string, init?: RequestInit) {
  const response = await fetch(base + path, init);
  if (!response.ok) throw response.status;
  return response.json();
}

export default function Profile({ snapshot, restore }: Props) {
  const [status, setStatus] = useState<Status>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [register, setRegister] = useState(false);
  const [title, setTitle] = useState("");
  const [replace, setReplace] = useState("");
  const user = status && "name" in status ? status : undefined;

  async function run(action?: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setReplace("");
    setMessage("");
    try {
      const notice = await action?.();
      setStatus(await request("/profile"));
      setMessage(notice ?? "");
    } catch (error) {
      if (error === 401 || !action) setStatus(undefined);
      if (error === 401) {
        setStatus(await request("/profile").catch(() => undefined));
        setMessage(user ? "Your session ended; sign in again." : "The username or password was not accepted.");
      } else if (error === 409) setMessage("That name is taken or the 32-world limit is full; choose another name or replace a save.");
      else if (error === 413) setMessage("This world is larger than 512 KB.");
      else if (error === 429) setMessage("Too many requests. Try again in a minute.");
      else if (error === 400) setMessage("Check the length and characters of the input.");
      else setMessage("The request failed. Check the server connection and your saved world data.");
    } finally { setBusy(false); }
  }

  function save(name: string, overwrite = false) {
    if (!snapshot) return;
    void run(async () => {
      await request(world(name) + (overwrite ? "&overwrite=yes" : ""), {
        method: "PUT", headers: { "content-type": "text/plain;charset=UTF-8" }, body: snapshot
      });
      setTitle("");
      return `Saved world “${name}”.`;
    });
  }

  return <details onToggle={event => {
    if (event.currentTarget.open) void run();
    else { setStatus(undefined); setTitle(""); setReplace(""); }
  }} onKeyDown={event => event.stopPropagation()}>
    <summary>Account, trial credits and my worlds</summary>
    <p>Guest play needs no account. Each successful model turn on an account costs one trial credit.</p>
    {status && "telegram" in status && <>
      <form method="post" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const body = JSON.stringify({ name: form.get("name"), password: form.get("password") });
        void run(async () => {
          await request(register ? "/auth/register" : "/auth/login", {
            method: "POST", headers: { "content-type": "application/json" }, body
          });
          return register ? "Account created and signed in." : "Signed in.";
        });
      }}>
        <p>Username: 3 to 40 letters, digits, hyphens or underscores. Password: 12 to 128 characters.</p>
        <label>Username<input name="name" autoComplete="username" required minLength={3} maxLength={40} /></label>
        <label>Password<input name="password" type="password" required minLength={12} maxLength={128}
          autoComplete={register ? "new-password" : "current-password"} /></label>
        <div className="actions">
          <button disabled={busy} type="submit">{register ? "Create account" : "Sign in"}</button>
          <button className="secondary" disabled={busy} type="button" onClick={() => { setRegister(!register); setMessage(""); }}>
            {register ? "I have an account" : "Create local account"}
          </button>
        </div>
      </form>
      {status.telegram ? <a href={`${base}/auth/telegram`}>Sign in with Telegram</a> :
        <p>Telegram sign-in is not enabled in this preview.</p>}
    </>}
    {user && <>
      <p>Account <bdi>{user.name}</bdi>, balance: {user.balance} trial credits</p>
      <div className="actions">
        <button type="button" disabled={busy} onClick={() => void run()}>Refresh balance and worlds</button>
        <button className="secondary" type="button" disabled={busy} onClick={() => void run(async () => {
          await request("/auth/logout", { method: "POST" });
          setStatus(undefined);
          setTitle("");
          setRegister(false);
          return "Signed out.";
        })}>Sign out</button>
      </div>
      {snapshot && <>
        <label>New save name<input maxLength={80} value={title} onChange={event => setTitle(event.target.value)} /></label>
        <button type="button" disabled={busy || !title.trim()} onClick={() => save(title.trim())}>Save world</button>
      </>}
      {!user.worlds.length && <p>You have not saved a world yet.</p>}
      <ul>{user.worlds.map(item => <li key={item.title}>
        <bdi>{item.title}</bdi>, {new Date(item.updated).toLocaleString("en-US")}
        <div className="actions">
          {restore && <button type="button" disabled={busy} onClick={() => void run(async () => {
            const data = await request(world(item.title));
            restore(data.snapshot);
            return `Loaded “${item.title}” from your account.`;
          })}>Restore {item.title}</button>}
          {snapshot && (replace === item.title ? <>
            <button type="button" disabled={busy} onClick={() => save(item.title, true)}>Confirm replace {item.title}</button>
            <button type="button" onClick={() => setReplace("")}>Cancel</button>
          </> : <button className="secondary" type="button" disabled={busy} onClick={() => setReplace(item.title)}>Replace {item.title}</button>)}
        </div>
      </li>)}</ul>
    </>}
    <p role="status">{busy ? "Checking account…" : message}</p>
  </details>;
}
