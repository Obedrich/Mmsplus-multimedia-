import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ImageUploadButton } from '../components/ImageUpload.tsx';
import { Alert, Button, Card, errorMessage, Field, Input, Page, PageHeader, Spinner, Textarea } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.tsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';

export function AccountPage() {
  useDocumentTitle('Account');
  const { user, setUser, applySession, signOut } = useSession();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [profileMsg, setProfileMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  if (!user) return null;

  const saveProfile = async () => {
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const r = await api.updateProfile({ name, bio, avatarUrl: avatarUrl || null });
      setUser(r.user);
      setProfileMsg({ tone: 'success', text: 'Profile saved.' });
    } catch (err) {
      setProfileMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async () => {
    setSavingPw(true);
    setPwMsg(null);
    try {
      applySession(await api.changePassword(currentPassword, newPassword));
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg({ tone: 'success', text: 'Password changed. Other devices have been signed out.' });
    } catch (err) {
      setPwMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setSavingPw(false);
    }
  };

  const logoutEverywhere = async () => {
    await api.logoutAll().catch(() => undefined);
    await signOut();
    navigate('/');
  };

  return (
    <Page narrow>
      <PageHeader title="Account settings" eyebrow={user.email} />
      <div className="space-y-6">
        <Card className="p-5 space-y-4">
          <h2 className="text-lg font-bold">Profile</h2>
          <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Bio" hint="Shown on your author page.">
            {(id) => <Textarea id={id} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={600} />}
          </Field>
          <Field label="Photo URL">
            {(id) => (
              <div className="flex flex-wrap items-center gap-3">
                {avatarUrl && <img src={avatarUrl} alt="" className="w-12 h-12 rounded-full object-cover border border-[#E5E0D5]" />}
                <Input id={id} value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://…" className="flex-1 min-w-[200px]" />
                <ImageUploadButton kind="avatar" label="Upload photo" onUploaded={(url) => setAvatarUrl(url)} />
              </div>
            )}
          </Field>
          {profileMsg && <Alert tone={profileMsg.tone}>{profileMsg.text}</Alert>}
          <Button onClick={saveProfile} loading={savingProfile}>Save profile</Button>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="text-lg font-bold">Password</h2>
          <Field label="Current password">
            {(id) => <Input id={id} type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />}
          </Field>
          <Field label="New password" hint="At least 8 characters.">
            {(id) => <Input id={id} type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />}
          </Field>
          {pwMsg && <Alert tone={pwMsg.tone}>{pwMsg.text}</Alert>}
          <Button onClick={changePassword} loading={savingPw} disabled={!currentPassword || newPassword.length < 8}>
            Change password
          </Button>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-lg font-bold">Sessions</h2>
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">Lost a phone or used a shared computer? Sign out of MMS PLUS on every device.</p>
          <Button variant="secondary" onClick={logoutEverywhere}>Sign out everywhere</Button>
        </Card>
      </div>
    </Page>
  );
}

export function VerifyEmailPage() {
  useDocumentTitle('Confirm email');
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { refresh } = useSession();
  const [state, setState] = useState<'working' | 'done' | 'error'>('working');
  const [error, setError] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (!token) {
      setState('error');
      setError('This link is missing its token.');
      return;
    }
    api
      .verifyEmail(token)
      .then(async () => {
        setState('done');
        await refresh();
      })
      .catch((err) => {
        setState('error');
        setError(errorMessage(err));
      });
  }, [token, refresh]);

  return (
    <Page narrow>
      <Card className="p-8 text-center">
        {state === 'working' && <Spinner label="Confirming your email…" />}
        {state === 'done' && (
          <>
            <h1 className="text-2xl font-bold">Email confirmed</h1>
            <p className="mt-2 text-sm text-[#4B5563] dark:text-[#94A3B8]">Thanks. Your account is fully set up.</p>
            <Link to="/" className="mt-5 inline-block font-semibold underline">Go to publications</Link>
          </>
        )}
        {state === 'error' && (
          <>
            <h1 className="text-2xl font-bold">We couldn’t confirm that link</h1>
            <Alert tone="error" className="mt-4 text-left">{error}</Alert>
            <p className="mt-3 text-sm text-[#4B5563] dark:text-[#94A3B8]">Sign in and use “Resend email” on the banner to get a fresh link.</p>
          </>
        )}
      </Card>
    </Page>
  );
}

export function ForgotPasswordPage() {
  useDocumentTitle('Forgot password');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.forgotPassword(email);
      setMsg({ tone: 'success', text: r.message });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page narrow>
      <Card className="p-6 sm:p-8 max-w-md mx-auto">
        <h1 className="text-2xl font-bold">Reset your password</h1>
        <p className="mt-1 text-sm text-[#4B5563] dark:text-[#94A3B8]">Enter your email and we’ll send you a link to choose a new password.</p>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <Field label="Email">{(id) => <Input id={id} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />}</Field>
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
          <Button type="submit" loading={busy} className="w-full">Send reset link</Button>
        </form>
      </Card>
    </Page>
  );
}

export function ResetPasswordPage() {
  useDocumentTitle('Choose a new password');
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { openAuth, applySession } = useSession();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.resetPassword(token, password);
      applySession({ user: null, wallet: null });
      setMsg({ tone: 'success', text: r.message });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page narrow>
      <Card className="p-6 sm:p-8 max-w-md mx-auto">
        <h1 className="text-2xl font-bold">Choose a new password</h1>
        {msg?.tone === 'success' ? (
          <div className="mt-4 space-y-4">
            <Alert tone="success">{msg.text}</Alert>
            <Button onClick={() => openAuth('login')}>Sign in</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4">
            <Field label="New password" hint="At least 8 characters. You’ll be signed out of other devices.">
              {(id) => <Input id={id} type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />}
            </Field>
            {msg && <Alert tone="error">{msg.text}</Alert>}
            <Button type="submit" loading={busy} className="w-full" disabled={!token}>Save new password</Button>
            {!token && <p className="text-xs text-[#B91C1C]">This link is missing its token. Request a new one.</p>}
          </form>
        )}
      </Card>
    </Page>
  );
}
