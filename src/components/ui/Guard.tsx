"use client";

import { Component, type ReactNode } from "react";
import { downloadBackup } from "@/lib/backup";
import { reportFault } from "@/lib/fault";

/** What a reader sees when a part of the site breaks: what happened, that their entries are safe, and what to do. */
export function Broken({ title = "This section could not open", retry }: { title?: string; retry: () => void }) {
  return (
    <section role="alert" className="py-10">
      <h2 className="max-w-[14em] font-headline text-[40px] font-normal leading-[0.98] md:text-[56px]">{title}</h2>
      <p className="mt-4 max-w-[34em] text-[19px] leading-snug text-parchment-dim">Your entries are still saved on this device. Try again first. If it keeps happening, download a backup and reload the page.</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" className="btn-gold min-h-[50px] px-5" onClick={retry}>
          Try again
        </button>
        <button type="button" className="link py-2" onClick={() => downloadBackup()}>
          Download a backup
        </button>
        <button type="button" className="link py-2" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    </section>
  );
}

/** Keeps a fault inside its own section, so the rest of the site goes on working. */
export class Guard extends Component<{ children: ReactNode; title?: string; fallback?: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(error: unknown) {
    reportFault(error);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return <Broken title={this.props.title} retry={() => this.setState({ broken: false })} />;
  }
}
