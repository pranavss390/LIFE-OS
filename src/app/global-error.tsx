"use client";

/** The last resort, when even the page around the site breaks: no styles or scripts of ours are assumed. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: "12vh 24px", background: "#ECE7DB", color: "#151311", font: "19px/1.45 Georgia, serif" }}>
        <h1 style={{ fontSize: 48, lineHeight: 1, margin: 0 }}>Sepra could not open</h1>
        <p style={{ maxWidth: "34em" }}>Your entries are still saved on this device. Try again, or reload the page.</p>
        <button onClick={reset} style={{ font: "600 16px Arial, sans-serif", padding: "16px 22px", border: 0, background: "#151311", color: "#ECE7DB" }}>
          Try again
        </button>
      </body>
    </html>
  );
}
