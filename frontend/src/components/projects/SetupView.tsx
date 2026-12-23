"use client";

import { useState } from "react";
import { useCreateKey, useProject } from "@/hooks/useAccount";
import { useProjectId } from "@/hooks/useProjectId";

const EXAMPLE_FILE = "https://github.com/Dev-Saroor-Anwar/blackbox/blob/main/shoplite/app/blackbox.py";

export function SetupView() {
  const id = useProjectId();
  const { data: project } = useProject(id);
  const createKey = useCreateKey(id);
  const key = createKey.data?.key;
  return (
    <>
      <div className="pt-6 pb-4 sm:pt-10">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Setup</h1>
      </div>

      <section className="mt-6 max-w-2xl">
        <h2 className="text-xl font-bold">Commits, tests and deploys</h2>
        <p className="mt-2 leading-relaxed">
          These arrive from GitHub by themselves. Deploys appear if your host reports them to GitHub, as Vercel and
          Render do.
        </p>
      </section>

      <section className="mt-10 max-w-2xl">
        <h2 className="text-xl font-bold">Errors</h2>
        <p className="mt-2 leading-relaxed">
          GitHub doesn’t know when your running app fails, so the app has to say so. It needs a key to do that.
        </p>
        {/* Hidden while a new key is on screen, so a stray click can't cancel it. */}
        <div className={`mt-4 flex-wrap items-center gap-x-4 gap-y-2 ${key ? "hidden" : "flex"}`}>
          <button
            type="button"
            onClick={() => createKey.mutate()}
            disabled={createKey.isPending}
            className="min-h-11 cursor-pointer bg-ink px-4 text-sm font-bold text-sheet hover:bg-ink/85 disabled:bg-faded"
          >
            {project?.has_key ? "Replace the key" : "Create a key"}
          </button>
          {project?.has_key && (
            <p className="text-sm text-faded">A key exists. Replacing it stops the old one straight away.</p>
          )}
        </div>
        {createKey.isError && (
          <p role="alert" className="mt-3 text-sm font-bold text-alarm-ink">
            The key couldn’t be created. Try again.
          </p>
        )}
        {key && (
          <div role="status" className="mt-4 bg-sheet px-4 py-4">
            <p className="text-sm font-bold">Copy it now. It is shown only once.</p>
            <CopyLine text={key} />
            <p className="mt-2 text-sm text-faded">
              Give it to your app as a setting named BLACKBOX_API_KEY. Never put it in your code.
            </p>
          </div>
        )}
        <h3 className="mt-8 font-bold">Send an error</h3>
        <p className="mt-1 leading-relaxed">
          For a Python app, copy{" "}
          <a href={EXAMPLE_FILE} className="underline underline-offset-4">
            this ready-made file
          </a>
          . For anything else, send this when an error happens:
        </p>
        <pre className="mt-3 overflow-x-auto bg-ink px-4 py-4 text-sm leading-relaxed text-sheet">{EXAMPLE}</pre>
        <p className="mt-3 text-sm leading-relaxed text-faded">
          The first file must be the one that raised the error, with the same path as in the repository. That’s how
          Blackbox connects an error to the commit that caused it.
        </p>
      </section>
    </>
  );
}

function CopyLine({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex flex-wrap items-center gap-3">
      <code className="min-w-0 font-sans text-sm break-all select-all">{text}</code>
      <button
        type="button"
        onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
        className="min-h-9 cursor-pointer border-2 border-ink px-3 text-sm"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

const EXAMPLE = `POST https://blackbox-api-pqtw.onrender.com/events
X-API-Key: your key
Content-Type: application/json

{
  "source": "error",
  "type": "PaymentTimeout",
  "occurred_at": "2026-12-23T10:30:00Z",
  "external_id": "any id that is different every time",
  "payload": {
    "message": "No answer from the payment provider",
    "files": ["app/payment.py", "app/main.py"],
    "endpoint": "POST /checkout"
  }
}`;
