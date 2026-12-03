import Link from "next/link";
import { AGENT_NAME } from "@/lib/agent-name";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <div className={styles.mark}>
          <span className={styles.rule} aria-hidden />
          Scribo
        </div>
        <h1 className={styles.tagline}>Write. Explore. Understand.</h1>
        <p className={styles.line}>
          Write, upload, ask — {AGENT_NAME} solves it with you, right on the canvas.
        </p>
        <Link className={styles.cta} href="/canvas">
          Open Canvas →
        </Link>
        <ol className={styles.steps}>
          <li>
            <UploadIcon />
            <h2>Upload or write</h2>
            <p>Drop a PDF or just write with your mouse/stylus.</p>
          </li>
          <li>
            <MarkIcon />
            <h2>Mark the question</h2>
            <p>Select it on the canvas.</p>
          </li>
          <li>
            <AskIcon />
            <h2>Say “{AGENT_NAME}, help me solve this”</h2>
            <p>The solution appears on the board.</p>
          </li>
        </ol>
      </main>
      <p className={styles.footer}>
        {AGENT_NAME} listens only while the canvas is open. Press the mic button to mute.
      </p>
    </div>
  );
}

function UploadIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 28 28" aria-hidden>
      <path d="M8 4.5h7.2L21 10.2V23.5H8v-19z" fill="none" stroke="#111" strokeWidth="1.4" />
      <path d="M15 4.8v6h5.6" fill="none" stroke="#111" strokeWidth="1.4" />
      <path d="M14.5 13.5v6M12 16.2l2.5-2.7 2.5 2.7" fill="none" stroke="#111" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MarkIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 28 28" aria-hidden>
      <rect x="5" y="6" width="18" height="14" fill="none" stroke="#111" strokeWidth="1.4" />
      <path d="M5 6h4M19 6h4M5 20h4M19 20h4M5 6v4M5 16v4M23 6v4M23 16v4" stroke="#111" strokeWidth="1.4" />
    </svg>
  );
}

function AskIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 28 28" aria-hidden>
      <rect x="9" y="4" width="6" height="11" rx="3" fill="none" stroke="#111" strokeWidth="1.4" />
      <path d="M7 12.5a5 5 0 0 0 10 0M12 17.5V22M9.5 22h5" fill="none" stroke="#111" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
