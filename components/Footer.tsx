export function Footer() {
  return (
    <footer className="mt-24 border-t border-white/10/5 py-10 text-sm text-white/60">
      <div className="max-w-6xl mx-auto px-6 grid gap-10 md:grid-cols-4">
        <div>
          <h3 className="font-semibold text-white mb-3">Lingo<span className='text-fuchsia-400'>Reels</span></h3>
          <p className="text-xs leading-relaxed">AI powered cosmic bilingual reels studio. Turn long-form into viral multilingual short video.</p>
        </div>
        <div>
          <h4 className="font-semibold text-white/90 mb-2 text-xs uppercase tracking-wider">Product</h4>
          <ul className="space-y-1">
            <li><a className="hover:text-white" href="/reels">Reels</a></li>
            <li><a className="hover:text-white" href="/upload">Upload</a></li>
            <li><a className="hover:text-white" href="/explore">Explore</a></li>
            <li><a className="hover:text-white" href="/profile">Profile</a></li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold text-white/90 mb-2 text-xs uppercase tracking-wider">Company</h4>
          <ul className="space-y-1">
            <li><a className="hover:text-white" href="/status">Status</a></li>
            <li><a className="hover:text-white" href="https://twitter.com" target="_blank" rel="noreferrer">Twitter</a></li>
            <li><a className="hover:text-white" href="mailto:hello@lingoreels.app">Contact</a></li>
          </ul>
        </div>
        <div>
          <h4 className="font-semibold text-white/90 mb-2 text-xs uppercase tracking-wider">Legal</h4>
          <ul className="space-y-1">
            <li><a className="hover:text-white" href="/terms">Terms</a></li>
            <li><a className="hover:text-white" href="/privacy">Privacy</a></li>
          </ul>
        </div>
      </div>
      <div className="mt-10 text-center text-xs text-white/50">© {new Date().getFullYear()} LingoReels. All rights reserved.</div>
    </footer>
  );
}
