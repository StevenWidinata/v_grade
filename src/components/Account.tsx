import { type FormEvent, useRef, useState } from 'react'
import { accountsEnabled } from '../lib/account'
import type { useScores } from '../lib/store'

type Props = Pick<ReturnType<typeof useScores>, 'user' | 'save' | 'status' | 'signIn' | 'signOut'> & {
  /** A friend's scores are on screen, which are never saved. */
  friend: boolean
}

export function Account({ user, save, status, signIn, signOut, friend }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stuck, setStuck] = useState(false)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email')).trim()
    const password = String(data.get('password'))
    if (!email || !password) {
      setError('Enter your email and password.')
      form.querySelector<HTMLInputElement>(email ? '#password' : '#email')?.focus()
      return
    }
    setBusy(true)
    setError(null)
    const problem = await signIn(email, password)
    setBusy(false)
    if (problem) {
      setError(problem)
      form.querySelector<HTMLInputElement>('#password')?.focus()
      return
    }
    form.reset()
    dialog.current?.close()
  }

  const note =
    friend && save === 'saved'
      ? 'Nothing here is saved'
      : status !== 'ready'
        ? ''
        : save === 'saving'
          ? 'Saving…'
          : save === 'failed'
            ? user
              ? 'Not saved yet. Trying again'
              : 'Not saved. Allow site data in your browser settings'
            : user
              ? 'Saved to your account'
              : 'Saved in this browser'

  return (
    <div className="account">
      <p role="status" data-failed={save === 'failed' || stuck ? '' : undefined}>
        {stuck ? 'Still saving. Check your connection, then sign out' : note}
      </p>
      {accountsEnabled && user === null && (
        <button type="button" className="quiet" onClick={() => dialog.current?.showModal()}>
          Sign in
        </button>
      )}
      {user && (
        <button
          type="button"
          className="quiet"
          title={user.email}
          onClick={async () => {
            const done = await signOut().catch(() => false)
            setStuck(!done)
            if (!done) setTimeout(() => setStuck(false), 5000)
          }}
        >
          Sign out
        </button>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="sign-in-title"
        onClose={() => setError(null)}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <form onSubmit={submit} noValidate>
          <h2 id="sign-in-title">Sign in to Vgrade</h2>
          <p>Your scores and courses follow you to every device you sign in on.</p>
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="username" spellCheck={false} />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" />
          <p className="form-error" role="alert">{error}</p>
          <div className="form-actions">
            <button type="submit" className="solid" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            <button type="button" className="quiet" onClick={() => dialog.current?.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
