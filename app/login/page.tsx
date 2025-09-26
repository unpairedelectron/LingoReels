"use client";
import { signIn } from "next-auth/react";
import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [passcode, setPasscode] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'signin'|'signup'>('signin');
  const [err, setErr] = useState<string|null>(null);

  const doSignIn = async () => {
    setErr(null);
    setLoading(true);
    const res = await signIn('credentials', { email, password: passcode, redirect: false });
    setLoading(false);
    if (res?.error) { setErr('Invalid credentials'); return; }
    window.location.href = '/reels';
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-fuchsia-700/20 via-blue-800/20 to-emerald-700/20">
      <div className="backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-8 w-full max-w-sm shadow-2xl">
        <h1 className="text-2xl font-semibold mb-2">{mode==='signin'? 'Sign in' : 'Create account'}</h1>
        <p className="text-xs text-white/60 mb-6">{mode==='signin'? 'Enter your credentials.' : 'Demo signup just stores values client-side.'}</p>
        <label className="block text-sm mb-2">Email</label>
        <input className="w-full mb-4 px-3 py-2 rounded-lg bg-white/10 border border-white/10 focus:outline-none focus:ring-2 focus:ring-fuchsia-400" value={email} onChange={e=>setEmail(e.target.value)} />
        <label className="block text-sm mb-2">Password</label>
        <input type="password" className="w-full mb-6 px-3 py-2 rounded-lg bg-white/10 border border-white/10 focus:outline-none focus:ring-2 focus:ring-fuchsia-400" value={passcode} onChange={e=>setPasscode(e.target.value)} />
        {err && <div className="mb-3 text-xs text-rose-300">{err}</div>}
        <button disabled={loading} onClick={async ()=>{ if(mode==='signup'){ try { localStorage.setItem('demo:signup', JSON.stringify({ email, passcode })); } catch{}; setMode('signin'); return;} await doSignIn(); }} className="w-full py-2 rounded-lg bg-gradient-to-r from-fuchsia-500 to-cyan-500 hover:from-fuchsia-400 hover:to-cyan-400 transition disabled:opacity-60">
          {mode==='signup' ? 'Create & Continue' : loading ? 'Signing in...' : 'Continue'}
        </button>
        <div className="mt-4 text-center text-xs text-white/60">
          {mode==='signin' ? (<button className="underline" onClick={()=> setMode('signup')}>Need an account? Sign up</button>) : (<button className="underline" onClick={()=> setMode('signin')}>Have an account? Sign in</button>)}
        </div>
      </div>
    </div>
  );
}
